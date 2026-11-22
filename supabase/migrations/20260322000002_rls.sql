-- Phase 1: Row Level Security — every row is scoped to auth.uid().

alter table public.documents enable row level security;
alter table public.chunks enable row level security;
alter table public.ingestion_jobs enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- Force RLS even for table owners in the API role path.
alter table public.documents force row level security;
alter table public.chunks force row level security;
alter table public.ingestion_jobs force row level security;
alter table public.conversations force row level security;
alter table public.messages force row level security;

-- documents
create policy documents_select_own
  on public.documents for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy documents_insert_own
  on public.documents for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy documents_update_own
  on public.documents for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy documents_delete_own
  on public.documents for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- chunks
create policy chunks_select_own
  on public.chunks for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy chunks_insert_own
  on public.chunks for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy chunks_update_own
  on public.chunks for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy chunks_delete_own
  on public.chunks for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- ingestion_jobs
create policy ingestion_jobs_select_own
  on public.ingestion_jobs for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy ingestion_jobs_insert_own
  on public.ingestion_jobs for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy ingestion_jobs_update_own
  on public.ingestion_jobs for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy ingestion_jobs_delete_own
  on public.ingestion_jobs for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- conversations
create policy conversations_select_own
  on public.conversations for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy conversations_insert_own
  on public.conversations for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy conversations_update_own
  on public.conversations for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy conversations_delete_own
  on public.conversations for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- messages
create policy messages_select_own
  on public.messages for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy messages_insert_own
  on public.messages for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy messages_update_own
  on public.messages for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy messages_delete_own
  on public.messages for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- No policies for anon: anonymous clients cannot read or write app data.
-- The service role key bypasses RLS and is used only by the worker / trusted server paths.
