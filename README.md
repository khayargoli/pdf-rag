# PDF RAG

Production-oriented RAG web app: upload PDFs, ask questions, get answers with page-level citations.

## Monorepo layout

```
/apps/web       Next.js (Vercel) — UI, auth, chat
/apps/worker    FastAPI (Docker) — PDF ingest pipeline
/supabase       Migrations and CLI config
/eval           Evaluation sets (Phase 8)
/docs           Spec, architecture, runbooks
```

## Prerequisites

- Node.js 20+
- npm 10+
- Docker (for the worker)
- Python 3.11+ (optional for non-Docker worker runs)
- A [Supabase](https://supabase.com) project (needed from Phase 1 onward)

## Quick start

```bash
# From repo root
npm install
cp apps/web/.env.example apps/web/.env.local
cp apps/worker/.env.example apps/worker/.env

# Web
npm run dev
# → http://localhost:3000

# Worker (local Python if Docker Desktop is off)
cd apps/worker
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --port 8000
# → GET http://localhost:8000/health

# Worker (Docker — start Docker Desktop first)
cd apps/worker
docker build -t pdf-rag-worker .
docker run --rm -p 8000:8000 pdf-rag-worker
```

### Supabase (required from Phase 1)

You need a live Supabase project before Google login and RLS acceptance work:

1. Create a project at [supabase.com](https://supabase.com/dashboard).
2. Follow [supabase/README.md](./supabase/README.md) (vector, private `documents` bucket, Google OAuth).
3. Fill `apps/web/.env.local` with URL + anon key (+ service role for later phases).
4. `supabase link` + `supabase db push`.
5. Prove isolation with [supabase/tests/rls_manual_test.md](./supabase/tests/rls_manual_test.md).

## Environment variables

### Web (`apps/web`)

| Variable                                                         | Purpose                                             |
| ---------------------------------------------------------------- | --------------------------------------------------- |
| `NEXT_PUBLIC_APP_URL`                                            | Public site origin (OAuth redirects; set on Vercel) |
| `NEXT_PUBLIC_SUPABASE_URL`                                       | Supabase project URL                                |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`                                  | Browser / RLS-scoped key                            |
| `SUPABASE_SERVICE_ROLE_KEY`                                      | Server-only admin key (never expose)                |
| `LLM_PROVIDER`                                                   | `xai` (default) or `anthropic`                      |
| `XAI_API_KEY` / `XAI_MODEL` / `XAI_BASE_URL`                     | Grok via xAI                                        |
| `ANTHROPIC_API_KEY` / `ANTHROPIC_MODEL`                          | Claude                                              |
| `DAILY_TOKEN_CAP`                                                | Per-user daily LLM token budget (default 200k)      |
| `EMBEDDING_API_KEY` / `EMBEDDING_MODEL` / `EMBEDDING_DIMENSIONS` | Voyage embeddings                                   |
| `EMBEDDING_BASE_URL`                                             | Voyage API base URL                                 |
| `RETRIEVAL_MATCH_COUNT` / `RETRIEVAL_CANDIDATE_COUNT`            | Hybrid retrieval sizes                              |
| `RERANK_ENABLED` / `RERANK_TOP_K`                                | Optional larger-candidate top-K trim                |
| `WORKER_BASE_URL`                                                | Worker base URL                                     |
| `WORKER_SHARED_SECRET`                                           | Shared secret for wake / protected worker routes    |
| `STORAGE_BUCKET`                                                 | Private PDF bucket (default `documents`)            |
| `MAX_PDF_MB`                                                     | Upload size limit                                   |
| `RATE_LIMIT_CHAT_PER_MINUTE` / `RATE_LIMIT_UPLOAD_PER_MINUTE`    | Per-user API rate limits                            |
| `MAX_DOCUMENTS_PER_USER` / `MAX_STORAGE_MB_PER_USER`             | Quotas                                              |
| `MAX_CONVERSATION_MESSAGES`                                      | Chat history window                                 |
| `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN`                          | Optional error tracking                             |

### Worker (`apps/worker`)

| Variable                                                         | Purpose                                   |
| ---------------------------------------------------------------- | ----------------------------------------- |
| `DATABASE_URL`                                                   | Postgres connection string                |
| `SUPABASE_URL`                                                   | Supabase project URL                      |
| `SUPABASE_SERVICE_ROLE_KEY`                                      | Service role for storage + DB writes      |
| `STORAGE_BUCKET`                                                 | Private bucket name (default `documents`) |
| `EMBEDDING_API_KEY` / `EMBEDDING_MODEL` / `EMBEDDING_DIMENSIONS` | Voyage embeddings                         |
| `WORKER_SHARED_SECRET`                                           | Must match web                            |
| `MAX_PDF_MB` / `MAX_PDF_PAGES`                                   | Hard limits                               |
| `CHUNK_TARGET_TOKENS` / `CHUNK_OVERLAP_TOKENS`                   | Chunking                                  |
| `POLL_INTERVAL_SECONDS`                                          | Job poll interval                         |
| `MAX_JOB_ATTEMPTS`                                               | Retries before `failed` (default 3)       |
| `STALE_JOB_SECONDS`                                              | Reclaim stuck jobs (default 600)          |
| `RETRY_BACKOFF_BASE_SECONDS`                                     | Backoff base on retry                     |
| `MIN_CHARS_PER_PAGE`                                             | Below this → `low_text` (OCR skipped)     |
| `CORS_ALLOW_ORIGINS`                                             | Optional browser CORS (empty = off)       |
| `SENTRY_DSN`                                                     | Optional worker error tracking            |

## Production

See **[docs/deployment.md](./docs/deployment.md)** (Vercel + Render Docker), **[docs/security-checklist.md](./docs/security-checklist.md)**, and **[docs/runbook.md](./docs/runbook.md)**.

## Build phases

Follow `/docs/PDF RAG App Build Prompt for Cursor.md`. Work **one phase at a time**.

| Phase | Goal                            |
| ----- | ------------------------------- |
| 0     | Scaffold (this README)          |
| 1     | Schema, RLS, Google OAuth       |
| 2     | Upload → storage → queue        |
| 3     | Worker job claim / status       |
| 4     | PDF parse + OCR                 |
| 5     | Chunk + embed                   |
| 6     | Hybrid retrieval                |
| 7     | Chat + citations                |
| 8     | Eval (`npm run eval:retrieval`) |
| 9     | Deploy + harden ✅              |
