-- A-5a check (read-only). Run BEFORE and AFTER A-5a. After A-5a expect:
--   postgres_tables_sequences = []                (public or global; anon, authenticated, service_role, PUBLIC)
--   postgres_functions_public = 3 EXECUTE entries (kept on purpose: the migration creates no functions)
--   supabase_admin_entries    = unchanged         (compare with the BEFORE run)
with acl as (
  select pg_get_userbyid(d.defaclrole) as grantor_role, coalesce(n.nspname, '(global)') as scope, d.defaclobjtype as objtype,
         case when x.grantee = 0 then 'PUBLIC' else pg_get_userbyid(x.grantee) end as grantee, x.privilege_type
  from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace cross join lateral aclexplode(d.defaclacl) x
)
select jsonb_pretty(jsonb_build_object(
  'postgres_tables_sequences', (select coalesce(jsonb_agg(distinct jsonb_build_object('scope', scope, 'objtype', objtype, 'grantee', grantee)), '[]'::jsonb)
                                from acl where grantor_role = 'postgres' and scope in ('public', '(global)') and objtype in ('r', 'S')
                                  and grantee in ('PUBLIC', 'anon', 'authenticated', 'service_role')),
  'postgres_functions_public', (select coalesce(jsonb_agg(distinct jsonb_build_object('grantee', grantee, 'privilege', privilege_type)), '[]'::jsonb)
                                from acl where grantor_role = 'postgres' and scope = 'public' and objtype = 'f'),
  'postgres_other_schemas', (select count(*) from acl where grantor_role = 'postgres' and scope not in ('public', '(global)')),
  'supabase_admin_entries', (select count(*) from acl where grantor_role = 'supabase_admin')
)) as a5a_check;
