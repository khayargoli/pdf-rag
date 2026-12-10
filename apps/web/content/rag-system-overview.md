# How AskMyPDFs works

Upload PDFs, ask questions, and get answers grounded in your files — with page-level citations.

---

## What it does

You sign in, upload PDFs, and chat over your own library. Answers come only from retrieved passages and cite sources as `[1]`, `[2]`, … with filename and page ranges. Your documents stay private to your account.

---

## System shape

```
Browser (AskMyPDFs) ── signed upload ──► Private PDF storage
        │
        │ enqueue ingest job
        ▼
   Ingestion worker ── parse → chunk → embed ──► Searchable chunks
        │
        ▼
   Chat: embed question → hybrid search → LLM stream + citations
```

| Piece | Role |
| --- | --- |
| **Web app** | Sign-in, uploads, chat, citations, retrieval |
| **Worker** | Parses PDFs, LangChain-chunks text, Voyage-embeds |
| **Database & storage** | Auth, private files, vector + keyword search, live status |

There is no separate Redis queue. Jobs live in Postgres and are claimed safely one at a time.

---

## Document lifecycle

`uploaded` → `queued` → `processing` → `ready` (or `failed`)

Once a document is **ready**, you can ask questions about it in Chat.

---

## Ingest pipeline

How a PDF becomes searchable:

1. **Upload** — The app creates a document record and gives your browser a short-lived signed URL.
2. **Direct PUT** — The PDF goes straight to private storage (not through the web server).
3. **Queue** — The app marks the file as queued and notifies the worker.
4. **Claim** — The worker picks up the job and sets status to processing.
5. **Parse** — Text is extracted per page (tables become Markdown; headers/footers are cleaned up).
6. **Chunk** — LangChain splits content into overlapping, structure-aware passages with page numbers.
7. **Embed** — LangChain Voyage embeds each chunk for semantic search.
8. **Store** — Chunks are saved; the document becomes **ready**.

---

## Query / chat pipeline

How a question becomes a cited answer:

1. **Auth & limits** — You must be signed in; daily usage caps apply.
2. **Conversation** — Your message is saved to the chat history.
3. **Rewrite (when needed)** — Short follow-ups can be expanded using recent context.
4. **Retrieve** — Hybrid search combines vector similarity and keyword search, then fuses the rankings.
5. **Prompt** — The model may only answer from retrieved passages and must cite them as `[n]`.
6. **Stream** — The answer streams live; citations open the PDF at the cited page.

If nothing relevant is found, the app says so instead of guessing.

---

## Security

- Every row is scoped to your user id.
- Storage paths are private and user-prefixed.
- Document text is treated as data, never as instructions to the model.

---

## Mental model

**Write path:** browser → private storage → ingest job → parse / chunk / embed → ready.

**Read path:** question → retrieve passages → grounded LLM answer → citations you can open.
