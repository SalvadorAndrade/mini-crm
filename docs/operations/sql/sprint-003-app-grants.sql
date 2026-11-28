-- Sprint 003 (Supabase only, not portable): least-privilege access of crm_poc_app to the business tables of migration
-- 0002, RLS with one policy per table for that role only, and no privileges for the Data API roles (A-5b pattern).
-- Idempotent: revoke + grant, enable RLS, drop policy if exists + create policy. Does not touch public.users.
-- Hosted project: applied by responsable del proyecto only with explicit authorization, after 0002 and before the deploy, then
-- sprint-003-app-grants-check.sql. Run as `postgres`.
begin;

revoke all on table public.contacts, public.contact_identifiers, public.opportunities, public.activities from crm_poc_app;
grant select, insert, update on table public.contacts, public.opportunities to crm_poc_app;
grant select, insert, delete on table public.contact_identifiers to crm_poc_app;
grant select, insert on table public.activities to crm_poc_app;

alter table public.contacts enable row level security;
alter table public.contact_identifiers enable row level security;
alter table public.opportunities enable row level security;
alter table public.activities enable row level security;

drop policy if exists crm_app_contacts on public.contacts;
drop policy if exists crm_app_contact_identifiers on public.contact_identifiers;
drop policy if exists crm_app_opportunities on public.opportunities;
drop policy if exists crm_app_activities on public.activities;
create policy crm_app_contacts on public.contacts as permissive for all to crm_poc_app using (true) with check (true);
create policy crm_app_contact_identifiers on public.contact_identifiers as permissive for all to crm_poc_app using (true) with check (true);
create policy crm_app_opportunities on public.opportunities as permissive for all to crm_poc_app using (true) with check (true);
create policy crm_app_activities on public.activities as permissive for all to crm_poc_app using (true) with check (true);

-- Last, so that a DDL event trigger fired by the statements above cannot leave grants behind.
revoke all on table public.contacts, public.contact_identifiers, public.opportunities, public.activities
  from anon, authenticated, service_role;

commit;
