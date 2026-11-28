-- A-5b (PoC, Supabase only): RLS with policies only for crm_poc_app, then explicit revokes for the Data API roles.
-- Revokes go last so that any DDL event trigger fired by the ALTER/CREATE POLICY statements cannot leave grants behind.
-- The owner (`postgres`) keeps administrative access (no FORCE ROW LEVEL SECURITY). Run as `postgres`.
begin;
alter table public.users enable row level security;
alter table public.accounts enable row level security;
alter table public.sessions enable row level security;
create policy crm_app_users on public.users as permissive for all to crm_poc_app using (true) with check (true);
create policy crm_app_accounts on public.accounts as permissive for all to crm_poc_app using (true) with check (true);
create policy crm_app_sessions on public.sessions as permissive for all to crm_poc_app using (true) with check (true);
revoke all on table public.users, public.accounts, public.sessions from anon, authenticated, service_role;
commit;
