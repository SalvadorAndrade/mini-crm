-- Local/CI only (`supabase start`): end state of the hosted evaluation project after A-6, A-5b and A-7b, so the app runs as
-- the least-privilege role behind RLS exactly as in Supabase. The password is a local-only placeholder, never a real one.
do $$
begin
  if not exists (select from pg_roles where rolname = 'crm_poc_app') then
    create role crm_poc_app login nosuperuser nocreatedb nocreaterole nobypassrls noreplication noinherit
      password 'crm_app_local_only';
  end if;
end
$$;
grant select, update (auth_user_id, active) on public.users to crm_poc_app;
alter table public.users enable row level security;
drop policy if exists crm_app_users on public.users;
create policy crm_app_users on public.users as permissive for all to crm_poc_app using (true) with check (true);
revoke all on table public.users from anon, authenticated, service_role;
