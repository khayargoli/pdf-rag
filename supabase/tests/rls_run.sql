-- Automated RLS isolation test for Phase 1.
-- Seeds rows as User A, then impersonates User B / User A via JWT claims.

create temporary table if not exists rls_test_report (
  check_name text primary key,
  expected text not null,
  actual text not null,
  passed boolean not null
) on commit drop;

do $$
declare
  user_a uuid;
  user_b uuid;
  doc_id uuid;
  chunk_id uuid;
  conv_id uuid;
  msg_id uuid;
  as_b_docs int;
  as_b_chunks int;
  as_b_convs int;
  as_b_msgs int;
  as_a_docs int;
  as_a_chunks int;
  as_a_convs int;
  as_a_msgs int;
  upd_count int;
  del_count int;
begin
  truncate rls_test_report;

  select id into user_a
  from auth.users
  where email = 'khayargoli.biswas@gmail.com';

  select id into user_b
  from auth.users
  where email = 'biswas.khayargoli@gmail.com';

  if user_a is null or user_b is null then
    raise exception 'Expected both Google test users in auth.users';
  end if;

  delete from public.documents
  where filename = 'secret-a-rls-test.pdf'
    and user_id in (user_a, user_b);

  delete from public.conversations
  where title = 'rls-test-conversation'
    and user_id in (user_a, user_b);

  insert into public.documents (user_id, filename, storage_path, status)
  values (user_a, 'secret-a-rls-test.pdf', 'user-a/secret-a-rls-test.pdf', 'uploaded')
  returning id into doc_id;

  insert into public.chunks (
    document_id, user_id, page_start, page_end, content, token_count
  )
  values (doc_id, user_a, 1, 1, 'secret chunk for RLS test', 5)
  returning id into chunk_id;

  insert into public.conversations (user_id, title)
  values (user_a, 'rls-test-conversation')
  returning id into conv_id;

  insert into public.messages (conversation_id, user_id, role, content)
  values (conv_id, user_a, 'user', 'secret message for RLS test')
  returning id into msg_id;

  -- Impersonate User B
  perform set_config('request.jwt.claim.sub', user_b::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', user_b::text, 'role', 'authenticated')::text,
    true
  );
  execute 'set local role authenticated';

  select count(*) into as_b_docs from public.documents where id = doc_id;
  select count(*) into as_b_chunks from public.chunks where id = chunk_id;
  select count(*) into as_b_convs from public.conversations where id = conv_id;
  select count(*) into as_b_msgs from public.messages where id = msg_id;

  update public.documents
  set filename = 'hacked-by-b.pdf'
  where id = doc_id;
  get diagnostics upd_count = row_count;

  delete from public.documents where id = doc_id;
  get diagnostics del_count = row_count;

  execute 'reset role';

  -- Impersonate User A
  perform set_config('request.jwt.claim.sub', user_a::text, true);
  perform set_config('request.jwt.claim.role', 'authenticated', true);
  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', user_a::text, 'role', 'authenticated')::text,
    true
  );
  execute 'set local role authenticated';

  select count(*) into as_a_docs from public.documents where id = doc_id;
  select count(*) into as_a_chunks from public.chunks where id = chunk_id;
  select count(*) into as_a_convs from public.conversations where id = conv_id;
  select count(*) into as_a_msgs from public.messages where id = msg_id;

  execute 'reset role';

  insert into rls_test_report values
    ('users_found', '2 google users', format('a=%s b=%s', user_a, user_b), true),
    ('b_cannot_read_documents', '0', as_b_docs::text, as_b_docs = 0),
    ('b_cannot_read_chunks', '0', as_b_chunks::text, as_b_chunks = 0),
    ('b_cannot_read_conversations', '0', as_b_convs::text, as_b_convs = 0),
    ('b_cannot_read_messages', '0', as_b_msgs::text, as_b_msgs = 0),
    ('b_cannot_update_documents', '0', upd_count::text, upd_count = 0),
    ('b_cannot_delete_documents', '0', del_count::text, del_count = 0),
    ('a_can_read_documents', '1', as_a_docs::text, as_a_docs = 1),
    ('a_can_read_chunks', '1', as_a_chunks::text, as_a_chunks = 1),
    ('a_can_read_conversations', '1', as_a_convs::text, as_a_convs = 1),
    ('a_can_read_messages', '1', as_a_msgs::text, as_a_msgs = 1);
end $$;

select check_name, expected, actual, passed
from rls_test_report
order by check_name;

select
  bool_and(passed) as all_passed,
  count(*) filter (where not passed) as failed_checks
from rls_test_report;
