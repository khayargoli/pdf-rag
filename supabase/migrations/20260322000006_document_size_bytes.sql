-- Phase 9: track uploaded file size for per-user storage quotas.

alter table public.documents
  add column if not exists size_bytes bigint;

alter table public.documents
  drop constraint if exists documents_size_bytes_nonnegative;

alter table public.documents
  add constraint documents_size_bytes_nonnegative
  check (size_bytes is null or size_bytes >= 0);

comment on column public.documents.size_bytes is
  'Declared upload size in bytes; used for per-user storage quotas.';
