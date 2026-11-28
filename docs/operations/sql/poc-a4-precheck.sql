-- A-4 step 1: read-only prechecks. Returns one JSON document; contains no secrets or personal data.
with acl as (
  select pg_get_userbyid(d.defaclrole) as grantor_role,
         coalesce(n.nspname, '(global)') as scope,
         case d.defaclobjtype when 'r' then 'tables' when 'S' then 'sequences' when 'f' then 'functions'
                              when 'T' then 'types' when 'n' then 'schemas' else d.defaclobjtype::text end as object_type,
         case when x.grantee = 0 then 'PUBLIC' else pg_get_userbyid(x.grantee) end as grantee,
         x.privilege_type
  from pg_default_acl d
  left join pg_namespace n on n.oid = d.defaclnamespace
  cross join lateral aclexplode(d.defaclacl) x
)
select jsonb_pretty(jsonb_build_object(
  'connected_as', current_user,
  'server_version', current_setting('server_version'),
  'default_privileges', (
    select coalesce(jsonb_agg(jsonb_build_object('grantor_role', grantor_role, 'scope', scope, 'object_type', object_type,
                                                 'grantee', grantee, 'privileges', privs)
                              order by grantor_role, scope, object_type, grantee), '[]'::jsonb)
    from (select grantor_role, scope, object_type, grantee, string_agg(privilege_type, ',' order by privilege_type) as privs
          from acl where grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role')
          group by 1, 2, 3, 4) g),
  'schemas', (
    select jsonb_agg(jsonb_build_object('schema', nspname, 'owner', pg_get_userbyid(nspowner), 'acl', nspacl::text) order by nspname)
    from pg_namespace where nspname in ('public', 'graphql_public', 'drizzle')),
  'roles', (
    select jsonb_agg(jsonb_build_object('role', rolname, 'super', rolsuper, 'bypassrls', rolbypassrls, 'createrole', rolcreaterole,
                                        'createdb', rolcreatedb, 'login', rolcanlogin) order by rolname)
    from pg_roles where rolname in ('postgres', 'anon', 'authenticated', 'service_role', 'authenticator', 'supabase_admin', 'crm_poc_app')),
  'postgres_member_of', (
    select coalesce(jsonb_agg(r.rolname order by r.rolname), '[]'::jsonb)
    from pg_auth_members am join pg_roles r on r.oid = am.roleid join pg_roles m on m.oid = am.member
    where m.rolname = 'postgres'),
  'event_triggers', (
    select coalesce(jsonb_agg(jsonb_build_object('name', evtname, 'event', evtevent, 'enabled', evtenabled, 'function', evtfoid::regproc::text)
                              order by evtname), '[]'::jsonb)
    from pg_event_trigger),
  'preconditions', jsonb_build_object(
    'auth_tables_present', (select coalesce(jsonb_agg(table_name order by table_name), '[]'::jsonb) from information_schema.tables
                            where table_schema = 'public' and table_name in ('users', 'accounts', 'sessions')),
    'public_tables_total', (select count(*) from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'),
    'drizzle_schema_present', exists (select 1 from pg_namespace where nspname = 'drizzle'),
    'crm_poc_app_exists', exists (select 1 from pg_roles where rolname = 'crm_poc_app'),
    'public_policies', (select count(*) from pg_policies where schemaname = 'public'))
)) as precheck;
