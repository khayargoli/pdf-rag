-- Re-run report only is not available after temp drop; re-execute lightweight verify.

with users as (
  select
    (select id from auth.users where email = 'khayargoli.biswas@gmail.com') as user_a,
    (select id from auth.users where email = 'biswas.khayargoli@gmail.com') as user_b
),
seed as (
  select d.id as doc_id
  from public.documents d
  join users u on d.user_id = u.user_a
  where d.filename = 'secret-a-rls-test.pdf'
  order by d.created_at desc
  limit 1
),
b_view as (
  select count(*)::int as cnt
  from (
    select set_config('request.jwt.claim.sub', (select user_b::text from users), true),
           set_config('request.jwt.claim.role', 'authenticated', true),
           set_config(
             'request.jwt.claims',
             json_build_object(
               'sub', (select user_b::text from users),
               'role', 'authenticated'
             )::text,
             true
           )
  ) cfg
  cross join lateral (
    select 1
    from public.documents d
    join seed s on d.id = s.doc_id
    where d.user_id = (select auth.uid())
  ) visible
)
select
  (select user_a from users) as user_a,
  (select user_b from users) as user_b,
  (select doc_id from seed) as seeded_doc_id,
  exists(select 1 from seed) as seed_present;
