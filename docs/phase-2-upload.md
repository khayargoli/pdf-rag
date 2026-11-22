# Phase 2: Upload flow

## What was built

- Signed upload URL API (`POST /api/documents/upload-url`)
- Direct-to-storage client upload with progress bar
- Ingest queueing (`POST /api/documents/:id/ingest`) with SHA-256 dedupe
- Delete (`DELETE /api/documents/:id`) — storage object + DB row (chunks/jobs cascade)
- Documents page: drag-and-drop, status badges, Realtime + polling, delete
- Migration: private `documents` bucket, storage RLS, Realtime publication

## How to run

```bash
# Apply Phase 2 migration
cd supabase
supabase db push

# Web
cp apps/web/.env.example apps/web/.env.local   # if needed; set STORAGE_BUCKET + MAX_PDF_MB
npm run dev

# Tests
npm test
```

1. Sign in → **Documents**
2. Upload a PDF (try ~20 MB)
3. Confirm status becomes `queued` and the object appears under Storage → `documents` → `{user_id}/{document_id}/…`
4. Re-upload the same file → friendly duplicate error; original row kept

## Assumptions

- Supabase project already has Phase 1 schema/RLS applied
- Google OAuth works from Phase 1
- Worker is **not** required yet; jobs sit in `ingestion_jobs` until Phase 3
- Client computes SHA-256; worker can re-verify later if desired
- `STORAGE_BUCKET` defaults to `documents`
