-- Sprint 005 (Supabase only, read-only): fails with RAISE EXCEPTION unless the webhook tables have exactly the expected
-- privileges for crm_poc_app, RLS enabled with a single crm_app_<table> policy for that role and no privileges for the
-- Data API roles, and that crisp_session_id is unique. Run after sprint-005-app-grants.sql; sprint-003 check stays green.
do $$
declare
  expected constant jsonb := '{
    "integration_events": ["SELECT", "INSERT", "UPDATE"],
    "integration_failures": ["INSERT"]
  }';
  privileges constant text[] := array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'];
  tbl text;
  priv text;
  api_role text;
  granted boolean;
  wanted boolean;
  policies text[];
begin
  for tbl in select jsonb_object_keys(expected) loop
    foreach priv in array privileges loop
      granted := has_table_privilege('crm_poc_app', format('public.%I', tbl), priv);
      wanted := expected -> tbl ? priv;
      if granted <> wanted then
        raise exception 'crm_poc_app % on public.%: expected %, found %', priv, tbl, wanted, granted;
      end if;
      foreach api_role in array array['anon', 'authenticated', 'service_role'] loop
        if has_table_privilege(api_role, format('public.%I', tbl), priv) then
          raise exception '% must not have % on public.%', api_role, priv, tbl;
        end if;
      end loop;
    end loop;

    if not (select relrowsecurity from pg_class where oid = format('public.%I', tbl)::regclass) then
      raise exception 'RLS is not enabled on public.%', tbl;
    end if;

    select array_agg(policyname || ':' || array_to_string(roles, ',') order by policyname) into policies
      from pg_policies where schemaname = 'public' and tablename = tbl;
    if policies is distinct from array[format('crm_app_%s:crm_poc_app', tbl)] then
      raise exception 'public.% policies: expected only crm_app_% for crm_poc_app, found %', tbl, tbl, policies;
    end if;
  end loop;

  if not exists (
    select from pg_indexes where schemaname = 'public' and indexname = 'opportunities_crisp_session_id_key' and indexdef like 'CREATE UNIQUE%'
  ) then
    raise exception 'unique index opportunities_crisp_session_id_key is missing';
  end if;

  raise notice 'sprint-005 grants: OK';
end
$$;
