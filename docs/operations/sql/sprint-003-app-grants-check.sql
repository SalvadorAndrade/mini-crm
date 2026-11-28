-- Sprint 003 (Supabase only, read-only): fails with RAISE EXCEPTION unless the business tables have exactly the expected
-- privileges for crm_poc_app, RLS enabled with a single crm_app_<table> policy for that role, no privileges for the Data
-- API roles and the immutability triggers (row UPDATE/DELETE and TRUNCATE) on activities. Run after sprint-003-app-grants.sql.
do $$
declare
  expected constant jsonb := '{
    "contacts": ["SELECT", "INSERT", "UPDATE"],
    "contact_identifiers": ["SELECT", "INSERT", "DELETE"],
    "opportunities": ["SELECT", "INSERT", "UPDATE"],
    "activities": ["SELECT", "INSERT"]
  }';
  privileges constant text[] := array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'];
  tbl text;
  priv text;
  api_role text;
  trg text;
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

  foreach trg in array array['activities_immutable', 'activities_no_truncate'] loop
    if not exists (
      select from pg_trigger where tgrelid = 'public.activities'::regclass and tgname = trg and tgenabled <> 'D'
    ) then
      raise exception 'trigger % is missing or disabled', trg;
    end if;
  end loop;

  raise notice 'sprint-003 grants: OK';
end
$$;
