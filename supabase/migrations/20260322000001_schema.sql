-- Phase 1: core schema (documents, chunks, jobs, chat) + indexes.
-- Embedding dimension is pinned to 1024 (Voyage voyage-4 default).
-- Changing EMBEDDING_DIMENSIONS later requires a new migration + full re-embed.

-- pgvector lives in the extensions schema on Supabase; qualify ops classes.
set search_path to public, extensions;

create type public.document_status as enum (
  'uploaded',
  'queued',
  'processing',
  'ready',
  'failed'
);

create type public.ingestion_job_status as enum (
  'queued',
  'processing',
  'succeeded',
  'failed'
);

create type public.message_role as enum (
  'user',
  'assistant',
  'system'
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  filename text not null,
  storage_path text not null,
  file_hash text,
  page_count integer,
  status public.document_status not null default 'uploaded',
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint documents_filename_not_blank check (char_length(trim(filename)) > 0),
  constraint documents_storage_path_not_blank check (char_length(trim(storage_path)) > 0),
  constraint documents_page_count_nonnegative check (page_count is null or page_count >= 0)
);

create unique index documents_user_file_hash_uidx
  on public.documents (user_id, file_hash)
  where file_hash is not null;

create index documents_user_created_idx
  on public.documents (user_id, created_at desc);

create table public.chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  page_start integer not null,
  page_end integer not null,
  section_title text,
  content text not null,
  token_count integer not null,
  embedding extensions.vector(1024),
  tsv tsvector generated always as (to_tsvector('english', coalesce(content, ''))) stored,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint chunks_page_range_valid check (page_start >= 1 and page_end >= page_start),
  constraint chunks_token_count_positive check (token_count > 0),
  constraint chunks_content_not_blank check (char_length(trim(content)) > 0)
);

create index chunks_user_document_idx
  on public.chunks (user_id, document_id);

create index chunks_document_id_idx
  on public.chunks (document_id);

create index chunks_tsv_gin_idx
  on public.chunks using gin (tsv);

create index chunks_embedding_hnsw_idx
  on public.chunks
  using hnsw (embedding extensions.vector_cosine_ops);

create table public.ingestion_jobs (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status public.ingestion_job_status not null default 'queued',
  attempts integer not null default 0,
  locked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ingestion_jobs_attempts_nonnegative check (attempts >= 0)
);

-- At most one active (queued/processing) job per document.
create unique index ingestion_jobs_one_active_per_document_uidx
  on public.ingestion_jobs (document_id)
  where status in ('queued', 'processing');

create index ingestion_jobs_claim_idx
  on public.ingestion_jobs (status, locked_at, created_at);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index conversations_user_updated_idx
  on public.conversations (user_id, updated_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role public.message_role not null,
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  token_usage jsonb,
  created_at timestamptz not null default now(),
  constraint messages_content_not_blank check (char_length(trim(content)) > 0)
);

create index messages_conversation_created_idx
  on public.messages (conversation_id, created_at);

create index messages_user_id_idx
  on public.messages (user_id);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function public.set_updated_at();

create trigger ingestion_jobs_set_updated_at
  before update on public.ingestion_jobs
  for each row execute function public.set_updated_at();

create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();
