-- A-7c postcheck (read-only), after poc-auth-hook.sql. Expected: only supabase_auth_admin can execute the hook; it reads
-- only users.email and users.active; policies crm_app_users and crm_auth_hook_users; Data API roles still without access.
select jsonb_pretty(jsonb_build_object(
  'execute', (select jsonb_object_agg(r, has_function_privilege(r, 'public.crm_before_user_created(jsonb)', 'EXECUTE'))
              from unnest(array['anon', 'authenticated', 'service_role', 'crm_poc_app', 'supabase_auth_admin']) r),
  'security_definer', (select prosecdef from pg_proc where oid = 'public.crm_before_user_created(jsonb)'::regprocedure),
  'search_path', (select proconfig from pg_proc where oid = 'public.crm_before_user_created(jsonb)'::regprocedure),
  'auth_admin_columns', (select jsonb_object_agg(c, has_column_privilege('supabase_auth_admin', 'public.users', c, 'SELECT'))
                         from unnest(array['email', 'active', 'role', 'auth_user_id', 'name']) c),
  'auth_admin_writes', has_table_privilege('supabase_auth_admin', 'public.users', 'INSERT,UPDATE,DELETE,TRUNCATE'),
  'policies', (select jsonb_agg(policyname order by policyname) from pg_policies where schemaname = 'public' and tablename = 'users'),
  'api_roles_with_privileges', (select coalesce(jsonb_agg(r), '[]'::jsonb) from unnest(array['anon', 'authenticated', 'service_role']) r
                                where has_table_privilege(r, 'public.users', 'SELECT,INSERT,UPDATE,DELETE'))
)) as hook_check;
