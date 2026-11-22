-- Phase 0: enable extensions required by later migrations.
-- Full schema + RLS land in Phase 1.

create extension if not exists vector with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
