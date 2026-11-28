-- Sprint 007 (Supabase only, not portable): least-privilege access of crm_poc_app to the tables of migration 0006
-- (sales, attributions), RLS with one policy per table for that role only, and no privileges for the Data API roles
-- (same pattern as sprint-005-app-grants.sql). Idempotent. Run as `postgres` after 0006 and before the deploy; then
-- sprint-007-app-grants-check.sql. The new columns of contacts and integration_events are covered by the 003/005 grants.
begin;

revoke all on table public.sales, public.attributions from crm_poc_app;
-- A sale is confirmed by updating it; it is never deleted. Attributions are insert-only (DC-12).
grant select, insert, update on table public.sales to crm_poc_app;
grant select, insert on table public.attributions to crm_poc_app;

alter table public.sales enable row level security;
alter table public.attributions enable row level security;

drop policy if exists crm_app_sales on public.sales;
drop policy if exists crm_app_attributions on public.attributions;
create policy crm_app_sales on public.sales as permissive for all to crm_poc_app using (true) with check (true);
create policy crm_app_attributions on public.attributions as permissive for all to crm_poc_app using (true) with check (true);

-- Last, so that a DDL event trigger fired by the statements above cannot leave grants behind.
revoke all on table public.sales, public.attributions from anon, authenticated, service_role;

commit;
