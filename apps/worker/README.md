# PDF RAG Worker

FastAPI ingestion worker. Heavy PDF work (parse, OCR, chunk, embed) runs here — never on Vercel.

## Phase 3–4 (job queue + parse)

On startup the worker:

1. Recovers stale `processing` jobs (`STALE_JOB_SECONDS`)
2. Claims one `queued` job with `FOR UPDATE SKIP LOCKED`
3. Downloads the PDF from private Storage to a temp file
4. Parses with PyMuPDF (per-page blocks, tables→markdown, header/footer strip). **OCR is skipped** — low-text pages are flagged in logs/metadata
5. Chunks (LangChain structure-aware splitter), embeds with LangChain Voyage (`voyage-4`), replaces `chunks` rows
6. Marks the job `succeeded`, sets `page_count`, document `ready` (or retries / fails)

`POST /jobs/wake` (Bearer `WORKER_SHARED_SECRET`) interrupts the poll sleep so work starts immediately after upload.

### Inspect parse quality

```bash
cd apps/worker
.\.venv\Scripts\activate
python -m app.debug_parse ..\..\pdfs\*.pdf
# or one file:
python -m app.debug_parse ..\..\pdfs\invoicesample.pdf
```

## Local (Python venv)

```bash
cd apps/worker
# ensure .env has DATABASE_URL, SUPABASE_*, WORKER_SHARED_SECRET
.\.venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --port 8000
```

Health: `GET http://localhost:8000/health`

### Acceptance checks

1. With web + worker running, upload a PDF → status `queued → processing → ready`
2. Kill the worker while a job is `processing`, wait past `STALE_JOB_SECONDS` (or lower it for a test), restart worker → job is reclaimed and finishes
3. Wake without the secret → `401`; with secret → `{"status":"woken"}`

## Local (Docker)

Image includes **Tesseract** (English) for OCR-ready production deploys. Healthcheck hits `/health`.

```bash
cd apps/worker
docker build -t pdf-rag-worker .
docker run --rm -p 8000:8000 --env-file .env pdf-rag-worker
curl http://localhost:8000/health
```

## Production

See [docs/deployment.md](../../docs/deployment.md) (Render Docker / Railway / Fly). `POST /jobs/wake` requires `WORKER_SHARED_SECRET`. Leave `CORS_ALLOW_ORIGINS` empty unless a browser must call the worker.
