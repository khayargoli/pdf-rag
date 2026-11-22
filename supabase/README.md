# Supabase setup

## 1. Create a project

1. Go to [https://supabase.com/dashboard](https://supabase.com/dashboard) and create a project.
2. Copy **Project URL**, **anon key**, and **service_role key** into:
   - `apps/web/.env.local`
   - `apps/worker/.env`
3. Use the values from `apps/web/.env.example` and `apps/worker/.env.example` as a checklist.

## 2. Enable the vector extension

In the Supabase SQL editor (or via migrations):

```sql
create extension if not exists vector with schema extensions;
```

The Phase 0 migration `20260322000000_extensions.sql` does this when you push migrations.

## 3. Private storage bucket

Migration `20260322000003_storage_and_realtime.sql` creates the private `documents` bucket (50 MB, `application/pdf` only) and RLS so users can only read/write objects under `{user_id}/…`.

You can also create it in the dashboard if preferred:

- Name: `documents` (must match `STORAGE_BUCKET`)
- Public: **off** (private)
- File size limit: match `MAX_PDF_MB` (default 50 MB)
- Allowed MIME types: `application/pdf`

That migration also adds `public.documents` to the `supabase_realtime` publication for live status on the Documents page.

## 4. Install CLI and apply migrations

```bash
npm install -g supabase
# or: scoop install supabase  (Windows)
supabase login
supabase link --project-ref <your-project-ref>
supabase db push
```

For local development:

```bash
supabase start
supabase db reset
```

## 5. Google OAuth (Phase 1)

Email/password is **not** used. Google only.

1. Create OAuth credentials in [Google Cloud Console](https://console.cloud.google.com/) (type: **Web application**).
2. Authorized JavaScript origins:
   - `http://localhost:3000`
   - `https://<your-app>.vercel.app` (production)
3. Authorized redirect URIs (this is Supabase's callback, not the Next.js one):
   - `https://<project-ref>.supabase.co/auth/v1/callback`
4. In Supabase → **Authentication** → **Providers** → **Google**: enable and paste Client ID / Secret.
5. In Supabase → **Authentication** → **URL configuration**:
   - Site URL: `http://localhost:3000` locally, or `https://<your-app>.vercel.app` in production
   - Redirect URLs allow list (add all you use):
     - `http://localhost:3000/auth/callback`
     - `https://<your-app>.vercel.app/auth/callback`
   - If production `redirectTo` is missing from this list, Supabase falls back to **Site URL** (often localhost).
6. On Vercel set `NEXT_PUBLIC_APP_URL=https://<your-app>.vercel.app`.
7. Copy project URL + anon key + service role key into `apps/web/.env.local` and `apps/worker/.env`.

## 6. Apply Phase 1 migrations

```bash
supabase db push
```

Then run the RLS checks in [tests/rls_manual_test.md](./tests/rls_manual_test.md).
