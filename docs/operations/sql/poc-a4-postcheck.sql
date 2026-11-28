-- A-4 check (read-only), right after `npm run db:migrate`. Event triggers may act on DDL: this checks the real end state.
select jsonb_pretty(jsonb_build_object(
  'tables', (select jsonb_agg(jsonb_build_object('table', c.relname, 'owner', pg_get_userbyid(c.relowner), 'rls', c.relrowsecurity,
                                                 'acl', c.relacl::text) order by c.relname)
             from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('users', 'accounts', 'sessions')),
  'constraints', (select jsonb_agg(conname order by conname) from pg_constraint
                  where conrelid in ('public.users'::regclass, 'public.accounts'::regclass, 'public.sessions'::regclass)),
  'indexes', (select jsonb_agg(indexname order by indexname) from pg_indexes
              where schemaname = 'public' and tablename in ('users', 'accounts', 'sessions')),
  'non_owner_table_grants', (select coalesce(jsonb_agg(jsonb_build_object('grantee', grantee, 'table', table_name, 'privilege', privilege_type)
                                                       order by grantee, table_name, privilege_type), '[]'::jsonb)
                             from information_schema.role_table_grants
                             where table_schema = 'public' and table_name in ('users', 'accounts', 'sessions') and grantee <> 'postgres'),
  'non_owner_column_grants', (select count(*) from information_schema.column_privileges
                              where table_schema = 'public' and table_name in ('users', 'accounts', 'sessions') and grantee <> 'postgres'),
  'api_roles_effective', (select jsonb_agg(jsonb_build_object('role', r, 'table', t,
                                  'any_privilege', has_table_privilege(r, 'public.' || t, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')))
                          from unnest(array['anon', 'authenticated', 'service_role']) r, unnest(array['users', 'accounts', 'sessions']) t),
  'public_sequences', (select count(*) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'S'),
  'migrations_recorded', (select count(*) from drizzle.__drizzle_migrations),
  'row_counts', jsonb_build_object('users', (select count(*) from public.users), 'accounts', (select count(*) from public.accounts),
                                   'sessions', (select count(*) from public.sessions))
)) as a4_check;
