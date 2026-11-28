-- Portable deployment (Docker Compose, sprint-013.md D-6): privileges of crm_app, run by crm_owner right after the
-- migrations (scripts/apply-grants.mjs). Idempotent. Same table privileges as crm_poc_app in Supabase
-- (docs/operations/sql/sprint-00x-app-grants.sql) and crm_app_test in the integration tests (test/app-test-role.ts),
-- without the Supabase Data API roles, which do not exist here. Every new table of a migration must be added here;
-- compose-smoke.sh fails if crm_app cannot read a table of the public schema.
begin;

grant usage on schema public to crm_app;
revoke all on table public.users, public.contacts, public.contact_identifiers, public.opportunities, public.activities,
  public.integration_events, public.integration_failures, public.sales, public.attributions from crm_app;

-- Allowlist: reads, the link to the Auth account and the active flag; an admin inserts only (id, email, role).
grant select, update (auth_user_id, active) on public.users to crm_app;
grant insert (id, email, role) on public.users to crm_app;
grant select, insert, update on public.contacts, public.opportunities to crm_app;
grant select, insert, delete on public.contact_identifiers to crm_app;
-- Activities are immutable: no UPDATE, DELETE or TRUNCATE.
grant select, insert on public.activities to crm_app;
grant select, insert, update on public.integration_events to crm_app;
grant select, insert on public.integration_failures to crm_app;
grant select, insert, update on public.sales to crm_app;
grant select, insert on public.attributions to crm_app;

-- RLS as in the other environments: one permissive policy for crm_app only (the owner is not subject to RLS).
do $$
declare t text;
begin
  foreach t in array array['users', 'contacts', 'contact_identifiers', 'opportunities', 'activities', 'integration_events',
                           'integration_failures', 'sales', 'attributions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists crm_app_%s on public.%I', t, t);
    execute format('create policy crm_app_%s on public.%I as permissive for all to crm_app using (true) with check (true)', t, t);
  end loop;
end $$;

commit;
