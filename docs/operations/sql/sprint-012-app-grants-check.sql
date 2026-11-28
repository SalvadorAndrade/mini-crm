-- Sprint 012 (Supabase only, read-only): fails with RAISE EXCEPTION unless crm_poc_app has exactly the expected privileges
-- on public.users (by column) and public.integration_failures, and the Data API roles have none. Run after
-- sprint-012-app-grants.sql. It supersedes the integration_failures part of sprint-005-app-grants-check.sql (now SELECT
-- and INSERT); the 003, 005 (integration_events) and 007 checks are unchanged.
do $$
declare
  col text;
  priv text;
  api_role text;
  insertable constant text[] := array['id', 'email', 'role'];
  updatable constant text[] := array['auth_user_id', 'active'];
begin
  for col in select attname from pg_attribute where attrelid = 'public.users'::regclass and attnum > 0 and not attisdropped loop
    if has_column_privilege('crm_poc_app', 'public.users', col, 'SELECT') is not true then
      raise exception 'crm_poc_app must read public.users.%', col;
    end if;
    if has_column_privilege('crm_poc_app', 'public.users', col, 'INSERT') <> (col = any (insertable)) then
      raise exception 'crm_poc_app INSERT on public.users.%: expected %', col, col = any (insertable);
    end if;
    if has_column_privilege('crm_poc_app', 'public.users', col, 'UPDATE') <> (col = any (updatable)) then
      raise exception 'crm_poc_app UPDATE on public.users.%: expected %', col, col = any (updatable);
    end if;
  end loop;

  foreach priv in array array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
    if has_table_privilege('crm_poc_app', 'public.users', priv) then
      raise exception 'crm_poc_app must not have table-level % on public.users', priv;
    end if;
  end loop;

  foreach priv in array array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'] loop
    if has_table_privilege('crm_poc_app', 'public.integration_failures', priv) <> (priv in ('SELECT', 'INSERT')) then
      raise exception 'crm_poc_app % on public.integration_failures: expected %', priv, priv in ('SELECT', 'INSERT');
    end if;
    foreach api_role in array array['anon', 'authenticated', 'service_role'] loop
      if has_table_privilege(api_role, 'public.users', priv) or has_table_privilege(api_role, 'public.integration_failures', priv) then
        raise exception '% must not have % on public.users or public.integration_failures', api_role, priv;
      end if;
    end loop;
  end loop;

  if not (select relrowsecurity from pg_class where oid = 'public.users'::regclass) then
    raise exception 'RLS is not enabled on public.users';
  end if;

  raise notice 'sprint-012 grants: OK';
end
$$;
