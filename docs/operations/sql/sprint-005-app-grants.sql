-- Sprint 005 (Supabase only, not portable): least-privilege access of crm_poc_app to the webhook tables of migration
-- 0004, RLS with one policy per table for that role only, and no privileges for the Data API roles (same pattern as
-- sprint-003-app-grants.sql). Idempotent. Run as `postgres` after 0004 and before the deploy; then
-- sprint-005-app-grants-check.sql. opportunities.crisp_session_id needs nothing new: the 003 table grants cover it.
begin;

revoke all on table public.integration_events, public.integration_failures from crm_poc_app;
grant select, insert, update on table public.integration_events to crm_poc_app;
-- Failures are write-only for the application: no reads, updates or deletes.
grant insert on table public.integration_failures to crm_poc_app;

alter table public.integration_events enable row level security;
alter table public.integration_failures enable row level security;

drop policy if exists crm_app_integration_events on public.integration_events;
drop policy if exists crm_app_integration_failures on public.integration_failures;
create policy crm_app_integration_events on public.integration_events as permissive for all to crm_poc_app using (true) with check (true);
create policy crm_app_integration_failures on public.integration_failures as permissive for all to crm_poc_app using (true) with check (true);

-- Last, so that a DDL event trigger fired by the statements above cannot leave grants behind.
revoke all on table public.integration_events, public.integration_failures from anon, authenticated, service_role;

commit;
