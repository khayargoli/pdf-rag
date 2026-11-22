-- Phase 6: hybrid retrieval (vector + full-text) merged with Reciprocal Rank Fusion.

create or replace function public.match_chunks(
  query_embedding extensions.vector(1024),
  query_text text,
  match_user_id uuid,
  document_ids uuid[] default null,
  match_count integer default 10,
  candidate_count integer default 30,
  rrf_k integer default 60
)
returns table (
  id uuid,
  document_id uuid,
  user_id uuid,
  page_start integer,
  page_end integer,
  section_title text,
  content text,
  token_count integer,
  metadata jsonb,
  filename text,
  rrf_score double precision,
  vector_rank integer,
  fts_rank integer
)
language plpgsql
stable
security invoker
set search_path = public, extensions
as $$
declare
  lim integer := greatest(coalesce(candidate_count, 30), coalesce(match_count, 10));
  k integer := greatest(coalesce(rrf_k, 60), 1);
  fts_query tsquery;
begin
  if match_user_id is null then
    raise exception 'match_user_id is required';
  end if;

  -- Defense in depth: when called as an authenticated user, require matching uid.
  if auth.uid() is not null and auth.uid() <> match_user_id then
    raise exception 'match_user_id does not match auth.uid()';
  end if;

  if coalesce(match_count, 0) < 1 then
    raise exception 'match_count must be >= 1';
  end if;

  fts_query := websearch_to_tsquery('english', coalesce(query_text, ''));

  return query
  with filtered as (
    select
      c.id,
      c.document_id,
      c.user_id,
      c.page_start,
      c.page_end,
      c.section_title,
      c.content,
      c.token_count,
      c.metadata,
      c.embedding,
      c.tsv,
      d.filename
    from public.chunks c
    join public.documents d on d.id = c.document_id
    where c.user_id = match_user_id
      and (
        document_ids is null
        or cardinality(document_ids) = 0
        or c.document_id = any (document_ids)
      )
  ),
  vector_hits as (
    select
      f.id,
      row_number() over (order by f.embedding <=> query_embedding) as rank
    from filtered f
    where f.embedding is not null
    order by f.embedding <=> query_embedding
    limit lim
  ),
  fts_hits as (
    select
      f.id,
      row_number() over (
        order by ts_rank_cd(f.tsv, fts_query) desc, f.id
      ) as rank
    from filtered f
    where fts_query is not null
      and f.tsv @@ fts_query
    order by ts_rank_cd(f.tsv, fts_query) desc, f.id
    limit lim
  ),
  combined as (
    select
      coalesce(v.id, t.id) as id,
      coalesce(1.0 / (k + v.rank), 0.0) + coalesce(1.0 / (k + t.rank), 0.0) as score,
      v.rank as vector_rank,
      t.rank as fts_rank
    from vector_hits v
    full outer join fts_hits t on v.id = t.id
  )
  select
    f.id,
    f.document_id,
    f.user_id,
    f.page_start,
    f.page_end,
    f.section_title,
    f.content,
    f.token_count,
    f.metadata,
    f.filename,
    c.score as rrf_score,
    c.vector_rank,
    c.fts_rank
  from combined c
  join filtered f on f.id = c.id
  order by c.score desc, f.page_start asc, f.id asc
  limit match_count;
end;
$$;

revoke all on function public.match_chunks(
  extensions.vector(1024),
  text,
  uuid,
  uuid[],
  integer,
  integer,
  integer
) from public;

grant execute on function public.match_chunks(
  extensions.vector(1024),
  text,
  uuid,
  uuid[],
  integer,
  integer,
  integer
) to authenticated;

comment on function public.match_chunks is
  'Hybrid chunk retrieval: vector + FTS fused with Reciprocal Rank Fusion; always scoped by match_user_id.';
