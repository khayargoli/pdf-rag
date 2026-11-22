# Security review checklist (Phase 9)

Use this before calling the deployment production-ready.

## Auth and RLS

- [ ] Every app table has RLS enabled (`documents`, `chunks`, `ingestion_jobs`, `conversations`, `messages`).
- [ ] Manual test: user A cannot `select` user B’s rows ([supabase/tests/rls_manual_test.md](../supabase/tests/rls_manual_test.md)).
- [ ] `match_chunks` filters by `user_id` inside the function (not only in the caller).
- [ ] Middleware protects `/documents`, `/chat`, and API routes; unauthenticated requests redirect or 401.

## Keys and secrets

- [ ] `SUPABASE_SERVICE_ROLE_KEY` is set only on the server (Vercel server env + worker). Never prefixed with `NEXT_PUBLIC_`.
- [ ] Browser only receives `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- [ ] `WORKER_SHARED_SECRET` is long and random; identical on web and worker; not committed.
- [ ] LLM and embedding API keys exist only in host env panels / `.env.local` (gitignored).

## Uploads and storage

- [ ] Storage bucket is **private**; objects are not publicly listable.
- [ ] Upload uses signed upload URLs (direct browser → Storage), not Vercel request bodies.
- [ ] Signed upload URLs expire (Supabase default short TTL; documented via `SIGNED_UPLOAD_EXPIRES_SEC` for ops awareness).
- [ ] Client checks PDF magic bytes (`%PDF`) before upload; ingest re-validates via Range fetch and deletes bad objects.
- [ ] Filename sanitization blocks path traversal; storage path is `{user_id}/{document_id}/…`.
- [ ] Per-user upload rate limit and document/storage quotas are enforced.

## Worker surface

- [ ] `GET /health` is the only unauthenticated endpoint.
- [ ] `POST /jobs/wake` requires `Authorization: Bearer <WORKER_SHARED_SECRET>` (or `X-Worker-Secret`).
- [ ] CORS: `CORS_ALLOW_ORIGINS` empty by default (server-to-server). Only set if a browser must call the worker.
- [ ] Worker never logs full document text or secrets (structured `log_event` only).

## Chat / LLM

- [ ] System prompt answers only from retrieved context and treats PDF text as data (injection guard).
- [ ] Per-user chat rate limit + daily token cap (`DAILY_TOKEN_CAP`).
- [ ] Conversation history truncated to `MAX_CONVERSATION_MESSAGES`.
- [ ] `ENABLE_DEV_RETRIEVE=false` in production (hides `/dev/retrieve`).

## Observability without leaking data

- [ ] Chat logs include `chunkIds`, latency, token counts — not full prompts or PDF text.
- [ ] Sentry DSN optional; if enabled, scrub or avoid attaching raw document content to events.

## Ops hygiene

- [ ] Production Supabase Auth redirect URLs allow only the real Vercel domain(s).
- [ ] Secrets rotation procedure documented in [runbook.md](./runbook.md).
- [ ] Fresh-account end-to-end smoke test passed ([deployment.md](./deployment.md)).
