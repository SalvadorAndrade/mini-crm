-- A-7b postcheck (read-only), right after migration 0001. Expected: migrations_recorded = 2; public_tables = ["users"];
-- auth_user_id_type = "uuid"; unique constraint renamed; crm_poc_app keeps SELECT and UPDATE only on (auth_user_id, active);
-- RLS on with policy crm_app_users; no privileges for the Data API roles; users = 1 and linked = 0.
select jsonb_pretty(jsonb_build_object(
  'migrations_recorded', (select count(*) from drizzle.__drizzle_migrations),
  'public_tables', (select jsonb_agg(relname order by relname) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'),
  'auth_user_id_type', (select data_type from information_schema.columns
                        where table_schema = 'public' and table_name = 'users' and column_name = 'auth_user_id'),
  'constraints', (select jsonb_agg(conname order by conname) from pg_constraint where conrelid = 'public.users'::regclass),
  'app_select', has_table_privilege('crm_poc_app', 'public.users', 'SELECT'),
  'app_table_write', has_table_privilege('crm_poc_app', 'public.users', 'INSERT,UPDATE,DELETE,TRUNCATE'),
  'app_column_update', jsonb_build_object(
    'auth_user_id', has_column_privilege('crm_poc_app', 'public.users', 'auth_user_id', 'UPDATE'),
    'active', has_column_privilege('crm_poc_app', 'public.users', 'active', 'UPDATE'),
    'email', has_column_privilege('crm_poc_app', 'public.users', 'email', 'UPDATE'),
    'role', has_column_privilege('crm_poc_app', 'public.users', 'role', 'UPDATE')),
  'rls', (select relrowsecurity from pg_class where oid = 'public.users'::regclass),
  'policies', (select jsonb_agg(jsonb_build_object('policy', policyname, 'roles', roles)) from pg_policies where schemaname = 'public'),
  'api_roles_with_privileges', (select coalesce(jsonb_agg(r), '[]'::jsonb) from unnest(array['anon', 'authenticated', 'service_role']) r
                                where has_table_privilege(r, 'public.users', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')),
  'users', (select count(*) from public.users),
  'linked', (select count(*) from public.users where auth_user_id is not null)
)) as a7b_postcheck;
