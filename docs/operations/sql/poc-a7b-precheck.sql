-- A-7b precheck (read-only), before applying migration 0001 in Supabase. Expected: migrations_recorded = 1,
-- google_sub_present = true, linked_google_sub = 0 (the uuid cast in 0001 needs every value NULL), legacy rows = 0.
select jsonb_pretty(jsonb_build_object(
  'migrations_recorded', (select count(*) from drizzle.__drizzle_migrations),
  'google_sub_present', exists (select 1 from information_schema.columns
                                where table_schema = 'public' and table_name = 'users' and column_name = 'google_sub'),
  'linked_google_sub', (select count(*) from public.users u where to_jsonb(u)->>'google_sub' is not null),
  'users', (select count(*) from public.users),
  'accounts_rows', (select count(*) from public.accounts),
  'sessions_rows', (select count(*) from public.sessions)
)) as a7b_precheck;
