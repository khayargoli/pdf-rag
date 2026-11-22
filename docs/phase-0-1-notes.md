# Phase 0–1 notes

## Phase 0 built

- npm workspaces monorepo (`apps/web`, `apps/worker`)
- Next.js 15.2.8 + Tailwind + shadcn-style `Button` + Prettier
- FastAPI worker with `/health`, Pydantic Settings, Dockerfile
- Supabase CLI folder + extensions migration stub
- Root README + `.env.example` files

**Docker:** Docker Desktop was not running during verification. Worker `/health` was verified via local venv + uvicorn. Re-run Docker when Desktop is up:

```bash
cd apps/worker
docker build -t pdf-rag-worker .
docker run --rm -p 8000:8000 pdf-rag-worker
```

## Phase 1 built

- Migrations: schema (enums, tables, HNSW/GIN indexes), RLS policies
- RLS manual test: `supabase/tests/rls_manual_test.md`
- Google OAuth only (no email/password)
- Supabase SSR clients + middleware protecting `/documents` and `/chat`
- Authenticated shell with Documents / Chat sidebar + sign out

## Assumptions

- Embedding column fixed at **1024** dims (`voyage-4` default). Change later = new migration + re-embed.
- At most one active ingestion job per document (unique partial index).
- Child tables denormalize `user_id` for simple RLS.
- Service role (worker) bypasses RLS; never ship it to the browser.

## Blocked on you: Supabase + Google

Phase 1 acceptance needs a live project. Do this, then tell me when ready:

1. Create a Supabase project.
2. Enable Google provider (see `supabase/README.md`).
3. Create private Storage bucket `documents`.
4. Put keys in `apps/web/.env.local` (URL, anon, service role).
5. `supabase link` + `supabase db push`.
6. Sign in with two Google accounts and run the RLS test.
