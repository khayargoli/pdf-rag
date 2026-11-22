# RLS manual test (Phase 1 acceptance)

Goal: prove user A cannot read user B's rows.

## Automated run (preferred)

From repo root, with the project linked and two Google users already signed in:

```bash
supabase db query --remote --yes -f supabase/tests/rls_run.sql
```

Pass when the result includes `all_passed = true` and `failed_checks = 0`.

## Prerequisites

- Migrations applied (`supabase db push` or SQL editor).
- Two Google accounts signed into the app at least once (creates `auth.users` rows).

## Manual steps

1. In Supabase Dashboard → **Authentication** → **Users**, copy User A and User B UUIDs.

2. In the SQL editor, insert a document as User A (service role / SQL editor bypasses RLS by design — this seeds data):

```sql
insert into public.documents (user_id, filename, storage_path, status)
values (
  '<USER_A_UUID>',
  'secret-a.pdf',
  'user-a/secret-a.pdf',
  'uploaded'
)
returning id;
```

3. Open the app as **User B** (or use the REST API with User B's access token from the browser network tab).

4. Query documents (as User B via the anon key + User B JWT):

```bash
curl "https://<PROJECT>.supabase.co/rest/v1/documents?select=*" \
  -H "apikey: <ANON_KEY>" \
  -H "Authorization: Bearer <USER_B_ACCESS_TOKEN>"
```

**Expected:** empty array `[]` (User A's document is invisible).

5. Repeat for `chunks`, `conversations`, and `messages` after seeding rows owned by User A.

6. As User A with User A's token, the same query must return User A's rows.

## Pass criteria

- Cross-account `SELECT` returns no rows.
- Cross-account `UPDATE` / `DELETE` affects 0 rows.
- Own-account reads succeed.
