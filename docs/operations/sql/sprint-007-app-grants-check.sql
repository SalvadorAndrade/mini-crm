-- Sprint 007 (Supabase only, read-only): fails with RAISE EXCEPTION unless sales and attributions have exactly the expected
-- privileges for crm_poc_app, RLS enabled with a single crm_app_<table> policy for that role and no privileges for the
-- Data API roles, and the uniqueness of DC-12 holds. Run after sprint-007-app-grants.sql; the 003 and 005 checks stay green.
do $$
declare
  expected constant jsonb := '{
    "sales": ["SELECT", "INSERT", "UPDATE"],
    "attributions": ["SELECT", "INSERT"]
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
    select from pg_indexes where schemaname = 'public' and indexname = 'sales_external_sale_id_key' and indexdef like 'CREATE UNIQUE%'
  ) then
    raise exception 'unique index sales_external_sale_id_key is missing';
  end if;

  if not exists (select from pg_constraint where conname = 'attributions_opportunity_id_key' and contype = 'u') then
    raise exception 'unique constraint attributions_opportunity_id_key is missing';
  end if;

  raise notice 'sprint-007 grants: OK';
end
$$;
