-- A-5b check (read-only, the role switch is rolled back). Expected: RLS on, exactly 3 policies for crm_poc_app,
-- no privileges for anon/authenticated/service_role, and an `anon` query rejected.
select jsonb_pretty(jsonb_build_object(
  'rls', (select jsonb_agg(jsonb_build_object('table', relname, 'enabled', relrowsecurity, 'forced', relforcerowsecurity) order by relname)
          from pg_class where relnamespace = 'public'::regnamespace and relname in ('users', 'accounts', 'sessions')),
  'policies', (select jsonb_agg(jsonb_build_object('table', tablename, 'policy', policyname, 'roles', roles, 'cmd', cmd, 'permissive', permissive)
                                order by tablename) from pg_policies where schemaname = 'public'),
  'api_roles_with_privileges', (select coalesce(jsonb_agg(r || ':' || t), '[]'::jsonb)
                                from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['users', 'accounts', 'sessions']) t
                                where has_table_privilege(r, 'public.' || t, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')),
  'row_counts', jsonb_build_object('users', (select count(*) from public.users), 'accounts', (select count(*) from public.accounts),
                                   'sessions', (select count(*) from public.sessions))
)) as a5b_check;
-- Live probe (only if `postgres` is a member of anon, see precheck `postgres_member_of`); must fail with "permission denied".
begin; set local role anon; select count(*) from public.sessions; rollback;
