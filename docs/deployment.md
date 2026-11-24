# Deployment guide (Phase 9)

Production layout:

| Surface       | Host                | Notes                                                    |
| ------------- | ------------------- | -------------------------------------------------------- |
| `apps/web`    | **Vercel**          | Next.js App Router, Node runtime for chat                |
| `apps/worker` | **Render** (Docker) | FastAPI + Tesseract image; Railway/Fly work the same way |
| Data          | **Supabase**        | Auth, Postgres + pgvector, private Storage               |

---

## 1. Supabase (before deploys)

1. Create/link the project and apply migrations:
   ```bash
   supabase link --project-ref <ref>
   supabase db push
   ```
2. Confirm migration `20260322000006_document_size_bytes.sql` is applied (storage quotas).
3. Ensure the private `documents` bucket exists.
4. **Auth URLs (fixes “sign-in sends me to localhost”):**
   - Supabase → **Authentication** → **URL Configuration**:
     - **Site URL:** `https://<your-app>.vercel.app` (not `http://localhost:3000`)
     - **Redirect URLs** allow list must include:
       - `https://<your-app>.vercel.app/auth/callback`
       - `http://localhost:3000/auth/callback` (keep for local dev)
   - Google Cloud Console → OAuth client → **Authorized JavaScript origins** also add:
     - `https://<your-app>.vercel.app`
   - Vercel env: set `NEXT_PUBLIC_APP_URL=https://<your-app>.vercel.app` then redeploy
5. Copy URL, anon key, and **service role** key into the host env panels (never into client bundles).

---

## 2. Deploy web → Vercel

### Project settings (monorepo)

| Setting          | Value                                                                                        |
| ---------------- | -------------------------------------------------------------------------------------------- |
| Root Directory   | `apps/web`                                                                                   |
| Framework Preset | Next.js                                                                                      |
| Build Command    | `cd ../.. && npm install && npm run build -w @pdf-rag/web`                                   |
| Install Command  | `npm install` (from repo root via the build command above), or set Root to repo and override |
| Output           | Next.js default                                                                              |
| Node             | 20.x                                                                                         |

If Vercel is linked at the **repo root**, set:

- **Root Directory:** `apps/web`
- **Include source files outside root:** enabled (needed for the npm workspace)
- Or deploy with:
  - Install: `npm install` at monorepo root
  - Build: `npm run build -w @pdf-rag/web`

Recommended: import the Git repo, set Root Directory to `apps/web`, and use a root `vercel.json` (see below) if the workspace install fails.

### Environment variables (Vercel)

Copy from `apps/web/.env.example`. Required for production:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (**server only**)
- `LLM_PROVIDER` + matching provider keys/models
- `EMBEDDING_API_KEY` / `EMBEDDING_MODEL` / `EMBEDDING_DIMENSIONS`
- `WORKER_BASE_URL` (public HTTPS URL of the worker, e.g. `https://pdf-rag-worker.onrender.com`)
- `WORKER_SHARED_SECRET` (same value as worker)
- Quotas / limits (optional overrides): `DAILY_TOKEN_CAP`, `RATE_LIMIT_*`, `MAX_DOCUMENTS_PER_USER`, `MAX_STORAGE_MB_PER_USER`, `MAX_CONVERSATION_MESSAGES`
- Observability (optional): `SENTRY_DSN`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`

Set `ENABLE_DEV_RETRIEVE=false` in production.

### After deploy

1. Open the Vercel URL → sign in with a fresh account.
2. Confirm middleware redirects unauthenticated users to `/login`.
3. Set `WORKER_BASE_URL` to the live worker and redeploy if needed.

---

## 3. Deploy worker → Render (Docker)

### Build

```bash
cd apps/worker
docker build -t pdf-rag-worker .
docker run --rm -p 8000:8000 --env-file .env pdf-rag-worker
curl http://localhost:8000/health
```

Health response should include `"status":"ok"` and `"worker_loop":"running"`.

The image installs **Tesseract** (`tesseract-ocr` + English data) so OCR-capable tooling is available in production even if the current parse path marks low-text pages without OCR.

### Render Web Service

The Dockerfile lives under `apps/worker/`, not the repo root. If Root Directory is
left blank, Render looks for `./Dockerfile` and fails with
`open Dockerfile: no such file or directory`.

**Option A — Web Service settings (recommended if you already created a service):**

1. New → Web Service → connect `khayargoli/pdf-rag`.
2. **Runtime:** Docker
3. Pick **one** of these path setups (do not mix them):

   | Setting                        | Value (repo-root build)    | Value (worker as root) |
   | ------------------------------ | -------------------------- | ---------------------- |
   | Root Directory                 | _(leave empty)_            | `apps/worker`          |
   | Dockerfile Path                | `./apps/worker/Dockerfile` | `./Dockerfile`         |
   | Docker Build Context Directory | `./apps/worker`            | `.`                    |

4. **Health check path:** `/health`
5. **Instance:** at least 1 always-on instance when you can (free/sleeping tiers cold-start for ~30–60s).

On free/sleeping tiers, the web app’s ingest route waits up to ~55s (with one retry) on
`POST /jobs/wake` after queueing, so a cold start can finish. Prefer an always-on plan
if you need near-instant processing.

**Option B — Blueprint:** use the root [`render.yaml`](../render.yaml), which already sets
`dockerfilePath` / `dockerContext` to `./apps/worker`.

### Worker env vars (Render)

Copy from `apps/worker/.env.example`:

- `DATABASE_URL` — **use the Supabase pooler URI (IPv4), not the direct DB host**
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `STORAGE_BUCKET=documents`
- `EMBEDDING_*`
- `WORKER_SHARED_SECRET` (must match Vercel)
- Limits: `MAX_PDF_MB`, `MAX_PDF_PAGES`, chunk/poll settings
- Optional: `SENTRY_DSN`, `CORS_ALLOW_ORIGINS` (usually leave empty — wake is server-to-server from Vercel)

#### `DATABASE_URL` (IPv6 / “Network is unreachable”)

If Render logs show:

```text
worker_loop_error … connection to server at "2406:…" port 5432 failed: Network is unreachable
```

the direct Supabase host (`db.<project>.supabase.co`) resolved to **IPv6**, and Render can’t reach it. Fix:

1. Supabase Dashboard → **Project Settings** → **Database** → **Connect**.
2. Choose **Connection pooling** → mode **Session** (port `5432`).
3. Copy the URI (host looks like `aws-0-<region>.pooler.supabase.com`, user often `postgres.<project-ref>`).
4. Paste it as Render `DATABASE_URL` (replace `[YOUR-PASSWORD]` with the DB password).
5. Save env → **Manual Deploy** / restart the service.

Confirm with `GET /health` still `ok`, then re-upload (or re-queue) a PDF — status should leave `queued`.

Do **not** use Transaction pooler (port `6543`) for this worker; job claiming uses `FOR UPDATE` transactions that need Session mode.

### Railway / Fly.io

Same Docker image:

- **Railway:** Dockerfile in `apps/worker`, healthcheck `/health`, set the env vars above.
- **Fly.io:** `fly launch` from `apps/worker`, set `[http_service] internal_port = 8000` and health check on `/health`.

---

## 4. Wire web ↔ worker

1. Deploy worker first; note its HTTPS base URL.
2. Set Vercel `WORKER_BASE_URL` + matching `WORKER_SHARED_SECRET`.
3. Upload a PDF → document should move `uploaded → queued → processing → ready`.
4. If status sticks on `queued`, check worker logs and that `DATABASE_URL` points at the same Supabase project.

---

## 5. Smoke test (fresh account)

1. Sign up / Google login on production.
2. Upload a small text PDF (< 5 MB).
3. Wait until status is `ready`.
4. Ask a grounded question in Chat; confirm streaming + citation chip opens the PDF page.
5. Ask something absent from the PDF; expect an honest “not found” style answer.
6. Confirm a second account cannot see the first account’s documents (RLS).

See also [security-checklist.md](./security-checklist.md) and [runbook.md](./runbook.md).
