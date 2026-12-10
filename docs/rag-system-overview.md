# How the RAG System Works

High-level overview of the PDF RAG stack in this repo: upload PDFs, ingest them into searchable chunks, then answer questions with page-level citations.

For the build-phase checklist and product spec, see [PDF RAG App Build Prompt for Cursor.md](./PDF%20RAG%20App%20Build%20Prompt%20for%20Cursor.md). Short responsibility notes live in [architecture.md](./architecture.md).

---

## What it does

Users sign in, upload PDFs, and chat over their own library. Answers are grounded in retrieved chunks and cite sources as `[1]`, `[2]`, … with filename and page ranges. Isolation is per user (Supabase Auth + RLS); there is no org/workspace layer.

---

## System shape

```
┌─────────────────┐     signed upload      ┌──────────────────┐
│  apps/web       │ ─────────────────────► │ Supabase Storage │
│  Next.js        │                        │  (private PDFs)  │
│                 │     enqueue + wake     └──────────────────┘
│  • Auth / UI    │ ──────────────┐
│  • Chat + SSE   │               │        ┌──────────────────┐
│  • Retrieval    │ ◄── match_chunks RPC ──│ Supabase Postgres│
│  • LLM stream   │               │        │  + pgvector + FTS│
└─────────────────┘               ▼        └────────▲─────────┘
                          ┌───────────────┐         │
                          │ apps/worker   │─────────┘
                          │ FastAPI       │  parse → chunk → embed → write
                          └───────────────┘
```

| Piece             | Role                                                                                                       |
| ----------------- | ---------------------------------------------------------------------------------------------------------- |
| **`apps/web`**    | UI, Google/Supabase auth, signed uploads, job enqueue, hybrid retrieval, LLM streaming chat, conversations |
| **`apps/worker`** | Poll/claim ingest jobs, download PDF, parse, LangChain chunk + Voyage embed, replace chunks                |
| **Supabase**      | Auth, Postgres (documents/chunks/jobs/chat), pgvector + full-text search, private Storage, Realtime status |
| **`eval/`**       | Retrieval hit@k / MRR and optional LLM-as-judge for answer quality                                         |

There is **no Redis or Celery**. The ingest queue is the `ingestion_jobs` table, claimed with `FOR UPDATE SKIP LOCKED`.

---

## Data model (essentials)

```
auth.users
  ├── documents ──┬── chunks          (embeddings + FTS)
  │               └── ingestion_jobs  (queue)
  └── conversations ── messages       (citations + token_usage)
```

**Document lifecycle:** `uploaded` → `queued` → `processing` → `ready` | `failed`

**Job lifecycle:** `queued` → `processing` → `succeeded` | `failed`

Chunks store page range, optional section title, clean text, token count, a `vector(1024)` embedding, and a generated English `tsv` for keyword search. Daily LLM spend is enforced by summing `messages.token_usage` for the user since UTC midnight (no separate usage table).

Storage path: `{user_id}/{document_id}/{filename}`. Duplicate uploads for the same user are blocked via a partial unique index on `(user_id, file_hash)`.

---

## Ingest pipeline

How a PDF becomes searchable:

1. **Upload URL** — Web creates a `documents` row (`uploaded`) and returns a signed Storage upload URL.
2. **Direct PUT** — Browser uploads the PDF to Storage, computes SHA-256, then calls ingest.
3. **Enqueue** — Web sets the document to `queued`, inserts an `ingestion_jobs` row, and best-effort wakes the worker (`POST /jobs/wake` with shared secret).
4. **Claim** — Worker recovers stale jobs, then claims the oldest queued job (`SKIP LOCKED`), bumps attempts, and sets document/job to `processing`.
5. **Parse** — PyMuPDF extracts text (blocks + tables as markdown), strips headers/footers, applies heading heuristics and reading order. Pages below `MIN_CHARS_PER_PAGE` are marked `low_text`. **OCR is not run yet** in the parse path; the production Docker image still ships Tesseract for OCR-ready deploys.
6. **Chunk** — Headings define sections; paragraph runs are split with LangChain `RecursiveCharacterTextSplitter` toward `CHUNK_TARGET_TOKENS` (~500) with `CHUNK_OVERLAP_TOKENS` (~60). Large tables are split by rows with header repetition rather than mid-cell cuts.
7. **Embed** — LangChain `VoyageAIEmbeddings` (`voyage-4`, 1024 dims) embeds each chunk with `input_type=document`. The embedding input may include document/section context; stored `content` stays the clean chunk text.
8. **Store** — Existing chunks for that document are replaced in one transaction; job → `succeeded`, document → `ready` (with `page_count`). Failures retry with backoff until `MAX_JOB_ATTEMPTS`, then both sides go `failed`.

Realtime on `documents` lets the UI show live status badges.

---

## Query / chat pipeline

How a question becomes a cited answer:

1. **Auth + budget** — Chat API requires a logged-in user and enforces `DAILY_TOKEN_CAP`.
2. **Conversation** — Create or load a conversation; persist the user message.
3. **Optional rewrite** — Short follow-ups can be rewritten with history so retrieval gets a clearer query.
4. **Embed query** — Same Voyage model, `input_type=query`.
5. **Hybrid retrieval** — Postgres RPC `match_chunks`:
   - Filter by `user_id` (and optional document IDs).
   - **Vector** branch: cosine distance on embeddings.
   - **FTS** branch: `websearch_to_tsquery` + `ts_rank_cd`.
   - Fuse with **RRF** (`rrf_k = 60`), return top `match_count` (chat default **8**; candidates often ~30).
6. **“Rerank”** — If enabled, currently just trims a larger candidate list to top-K. Not a real cross-encoder yet.
7. **Prompt** — System prompt requires grounding + `[n]` citations; empty retrieval forces “Not found in your documents.” Document text is treated as untrusted.
8. **Stream** — LLM (`xai` / Grok by default, or `anthropic`) streams tokens over SSE (`meta` → `token` → `done`). Citations and token usage are persisted on the assistant message.

Citation payload includes `sourceId`, chunk/document IDs, filename, page range, and a short snippet for the PDF viewer.

---

## Security and tenancy

- Supabase Auth sessions; API routes use `requireUser()` / `auth.getUser()`.
- RLS on documents, chunks, jobs, conversations, and messages: `user_id = auth.uid()`.
- Storage bucket `documents` is private; object paths must start with the user’s id.
- Worker uses the **service role** (bypasses RLS) for Storage download and chunk writes.
- `match_chunks` is `security invoker` and rejects a `match_user_id` that does not match `auth.uid()` when a JWT is present.

---

## Knobs that matter

| Area       | Defaults (approx.)                  | Notes                                                                  |
| ---------- | ----------------------------------- | ---------------------------------------------------------------------- |
| Embeddings | `voyage-4` / 1024                   | Must match `vector(1024)`; dimension changes need migration + re-embed |
| Chunking   | 500 target / 60 overlap tokens      | Worker env                                                             |
| Retrieval  | match 8 / candidates 30 / RRF k 60  | Web env                                                                |
| LLM        | `LLM_PROVIDER=xai`                  | Or `anthropic`                                                         |
| Budget     | `DAILY_TOKEN_CAP=200000`            | Per user, UTC day                                                      |
| Jobs       | poll 2s, max 3 attempts, stale 600s | Worker reliability                                                     |

Web and worker both need matching `WORKER_SHARED_SECRET` (and Voyage keys on both sides for embed-at-ingest vs embed-at-query).

---

## Evaluation

- **`eval/run_retrieval_eval.py`** — `questions.jsonl` with expected filename + pages; metrics hit@k and MRR against `match_chunks`.
- **`eval/run_answer_judge.py`** — Optional faithfulness / correctness / citation grading via an LLM judge.

Only `ready` documents with chunks are searchable. After changing chunk or embed settings, re-ingest before trusting eval numbers.

---

## Where to look in code

| Concern                              | Location                                                       |
| ------------------------------------ | -------------------------------------------------------------- |
| Schema, RLS, Storage, `match_chunks` | `supabase/migrations/`                                         |
| Upload + ingest APIs                 | `apps/web/src/app/api/documents/`                              |
| Retrieval                            | `apps/web/src/lib/retrieval/retrieve.ts`                       |
| Chat + citations + LLM               | `apps/web/src/app/api/chat/`, `lib/chat/`, `lib/llm/`          |
| Worker loop / claim / store          | `apps/worker/app/worker_loop.py`, `jobs.py`, `chunks_store.py` |
| Parse / chunk / embed                | `apps/worker/app/parse/`, `chunking/`, `embeddings/`           |
| Eval                                 | `eval/README.md`                                               |

---

## Mental model

**Write path:** browser → Storage → Postgres job → worker parse/chunk/embed → chunks ready.

**Read path:** question → query embed → hybrid `match_chunks` (vector + FTS + RRF) → LLM with cited context → streamed answer.

Everything is scoped to the signed-in user; the worker is the only trusted bulk writer into that user’s chunk index.
