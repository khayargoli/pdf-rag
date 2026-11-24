# Production runbook

Operational procedures for the PDF RAG app after Phase 9 deploy.

---

## Reprocess a failed document

Failed ingest sets `documents.status = failed` and stores `error_message`. Jobs stop after `MAX_JOB_ATTEMPTS`.

### From the UI

1. Open **Documents**.
2. If the row shows `failed`, re-upload is the simplest path for end users (dedupe by hash may block identical re-uploads while the failed row still holds the hash).

### Clear and re-queue (SQL / support)

Run as a privileged role (SQL editor with service role / postgres):

```sql
-- Inspect
select id, filename, status, error_message, file_hash
from public.documents
where id = '<document_uuid>';

select id, status, attempts, last_error, locked_at
from public.ingestion_jobs
where document_id = '<document_uuid>'
order by created_at desc;
```

Re-queue without re-uploading (keeps the same storage object):

```sql
update public.documents
set status = 'uploaded',
    error_message = null,
    -- keep file_hash so ingest can proceed; clear if you need to bypass dedupe edge cases
    updated_at = now()
where id = '<document_uuid>';

insert into public.ingestion_jobs (document_id, user_id, status)
select id, user_id, 'queued'
from public.documents
where id = '<document_uuid>';
```

Then nudge the worker (from a trusted shell):

```bash
curl -X POST "$WORKER_BASE_URL/jobs/wake" \
  -H "Authorization: Bearer $WORKER_SHARED_SECRET"
```

If the object is corrupt, delete the document (cascades chunks/jobs) and ask the user to upload again.

### Stuck `processing`

Jobs with stale `locked_at` are reclaimed by the worker (`STALE_JOB_SECONDS`, default 600). If the worker is down, start it; reclaim happens on the next loop tick.

---

## Rotate keys

| Secret                                                    | Steps                                                                                                                                                                                 |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `WORKER_SHARED_SECRET`                                    | Generate a new random string → set on **worker** and **Vercel** together → redeploy both → old wake calls fail until both are updated.                                                |
| Supabase anon / service role                              | Dashboard → Project Settings → API → reset → update Vercel + worker env → redeploy. Sessions using the old anon JWT secret may need users to sign in again if the JWT secret rotated. |
| `XAI_API_KEY` / `ANTHROPIC_API_KEY` / `EMBEDDING_API_KEY` | Rotate at the provider → update Vercel (and worker for embeddings) → redeploy. No DB migration.                                                                                       |
| Sentry DSN                                                | Create a new project key → update `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` → redeploy.                                                                                                 |

Never commit rotated values. Prefer host secret stores (Vercel / Render env).

---

## Change the embedding model

Embeddings are stored as `vector(1024)` for Voyage `voyage-4`. Changing **model or dimensions** is a breaking change.

1. Pick the new model and dimension; update `EMBEDDING_MODEL` / `EMBEDDING_DIMENSIONS` on **web and worker**.
2. Add a Supabase migration that alters `chunks.embedding` to the new dimension and rebuilds the HNSW index (drop + recreate).
3. **Re-embed all chunks** — status alone is not enough:
   - Option A: set every ready document back to `uploaded`, clear chunks, insert new `ingestion_jobs` rows, let the worker reprocess.
   - Option B: write a one-off script that reads chunk text, calls the new embed API, and updates rows in batches.
4. Deploy worker with the new env **before** or **with** the migration cutover to avoid mixed dimensions.
5. Re-run `npm run eval:retrieval` and spot-check chat citations.

Until re-embedding finishes, retrieval quality will be wrong or queries will fail.

---

## Rate limits and quotas

Configured via web env (defaults in code):

| Variable                       | Default | Effect                                               |
| ------------------------------ | ------- | ---------------------------------------------------- |
| `RATE_LIMIT_CHAT_PER_MINUTE`   | 20      | User messages / rolling 60s                          |
| `RATE_LIMIT_UPLOAD_PER_MINUTE` | 10      | Document creates / rolling 60s                       |
| `MAX_DOCUMENTS_PER_USER`       | 100     | Hard cap on document rows                            |
| `MAX_STORAGE_MB_PER_USER`      | 1024    | Sum of `documents.size_bytes`                        |
| `MAX_CONVERSATION_MESSAGES`    | 20      | History window loaded for chat                       |
| `DAILY_TOKEN_CAP`              | 200000  | Sum of assistant `token_usage.totalTokens` (UTC day) |

429 responses include `Retry-After` when rate-limited.

---

## Logs to watch

**Web (Vercel):** JSON lines with `event` such as `chat_complete`, `upload_url_created`, `document_queued`, `exception`.

**Worker:** JSON lines with `job_started`, `job_succeeded`, `job_failed`, `worker_woken`.

Correlate with `document_id` / `job_id` / `conversationId`. Do not paste full PDF text into tickets.

---

## Documents stuck on `queued`

1. Render logs repeating `Network is unreachable` / IPv6 (`2406:…`) → switch `DATABASE_URL` to Supabase **Session pooler** (see [deployment.md](./deployment.md)).
2. No worker logs / cold starts only → set Vercel `WORKER_BASE_URL` + matching `WORKER_SHARED_SECRET`, or use an always-on Render plan. On free tier, expect up to ~1 minute after upload for the wake call to finish spinning the worker up.
3. Wake test: `POST /jobs/wake` with `Authorization: Bearer <secret>` → `{"status":"woken"}` (may take 30–60s if the service was asleep).

## Health checks

- Web: Vercel deployment status + hitting `/login`.
- Worker: `GET /health` → `status=ok`, `worker_loop=running`.
- Supabase: Auth, DB, Storage dashboards green.
