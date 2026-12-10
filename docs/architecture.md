# Architecture notes

See [PDF RAG App Build Prompt for Cursor.md](./PDF%20RAG%20App%20Build%20Prompt%20for%20Cursor.md) for the authoritative spec.

## Split of responsibilities

| Surface | Responsibility |
| --- | --- |
| `apps/web` (Vercel) | UI, auth, chat streaming, signed upload URLs, job enqueue |
| `apps/worker` (Docker) | PDF download, parse/OCR, LangChain chunk + Voyage embed, write chunks |
| Supabase | Auth, Postgres + pgvector + FTS, private Storage |

## Job queue

Postgres `ingestion_jobs` claimed with `FOR UPDATE SKIP LOCKED`. No Redis or Celery.
