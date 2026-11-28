-- A-6 check (read-only): attributes, memberships and effective privileges of crm_poc_app.
-- Expected: all attributes false except login; no memberships; exactly the documented privileges; nothing else readable or writable
-- outside the three tables except objects granted to PUBLIC by Supabase (listed for review, not modified).
select jsonb_pretty(jsonb_build_object(
  'attributes', (select jsonb_build_object('login', rolcanlogin, 'super', rolsuper, 'bypassrls', rolbypassrls, 'createrole', rolcreaterole,
                                           'createdb', rolcreatedb, 'replication', rolreplication, 'inherit', rolinherit)
                 from pg_roles where rolname = 'crm_poc_app'),
  'member_of', (select coalesce(jsonb_agg(r.rolname), '[]'::jsonb) from pg_auth_members am join pg_roles r on r.oid = am.roleid
                where am.member = 'crm_poc_app'::regrole),
  'privileged_roles_reachable', (select coalesce(jsonb_agg(r), '[]'::jsonb)
                                 from unnest(array['postgres', 'supabase_admin', 'service_role', 'authenticated', 'anon', 'authenticator',
                                                   'supabase_privileged_role', 'pg_read_all_data', 'pg_write_all_data',
                                                   'pg_signal_backend', 'pg_monitor', 'pg_create_subscription']) r
                                 where exists (select 1 from pg_roles where rolname = r) and pg_has_role('crm_poc_app', r, 'MEMBER')),
  'usage_on_public', has_schema_privilege('crm_poc_app', 'public', 'USAGE'),
  'create_on_public', has_schema_privilege('crm_poc_app', 'public', 'CREATE'),
  'create_on_database', has_database_privilege('crm_poc_app', current_database(), 'CREATE'),
  'table_privileges', (select jsonb_agg(jsonb_build_object('table', t, 'select', has_table_privilege('crm_poc_app', 'public.' || t, 'SELECT'),
                                  'insert', has_table_privilege('crm_poc_app', 'public.' || t, 'INSERT'),
                                  'update', has_table_privilege('crm_poc_app', 'public.' || t, 'UPDATE'),
                                  'delete', has_table_privilege('crm_poc_app', 'public.' || t, 'DELETE'),
                                  'truncate', has_table_privilege('crm_poc_app', 'public.' || t, 'TRUNCATE')) order by t)
                       from unnest(array['users', 'accounts', 'sessions']) t),
  'users_column_update', jsonb_build_object('google_sub', has_column_privilege('crm_poc_app', 'public.users', 'google_sub', 'UPDATE'),
                                            'active', has_column_privilege('crm_poc_app', 'public.users', 'active', 'UPDATE'),
                                            'email', has_column_privilege('crm_poc_app', 'public.users', 'email', 'UPDATE'),
                                            'role', has_column_privilege('crm_poc_app', 'public.users', 'role', 'UPDATE')),
  'other_tables_accessible', (select coalesce(jsonb_agg(n.nspname || '.' || c.relname order by 1), '[]'::jsonb)
                              from pg_class c join pg_namespace n on n.oid = c.relnamespace
                              where c.relkind in ('r', 'v', 'm', 'p', 'f')
                                and n.nspname not in ('pg_catalog', 'information_schema') and n.nspname not like 'pg_toast%'
                                and not (n.nspname = 'public' and c.relname in ('users', 'accounts', 'sessions'))
                                and has_schema_privilege('crm_poc_app', n.oid, 'USAGE')
                                and has_table_privilege('crm_poc_app', c.oid, 'SELECT,INSERT,UPDATE,DELETE'))
)) as a6_check;
