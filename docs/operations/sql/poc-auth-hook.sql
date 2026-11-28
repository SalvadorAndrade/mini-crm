-- Supabase only (not portable): "Before User Created" Auth hook that rejects sign-ups for addresses outside the allowlist.
-- Run as `postgres` after migration 0001. Supabase Auth runs the hook as `supabase_auth_admin` (no SECURITY DEFINER, per
-- Supabase guidance). That role only gets SELECT on the columns the hook reads, through an RLS policy of its own.
-- USAGE on `public` reaches supabase_auth_admin through PUBLIC; the Data API roles cannot execute the function.
begin;
create or replace function public.crm_before_user_created(event jsonb)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
begin
  if exists (select 1 from public.users u
             where u.email = lower(trim(event->'user'->>'email')) and u.active) then
    return '{}'::jsonb;
  end if;
  -- Generic message: the sign-up form never tells whether an address is on the allowlist.
  return jsonb_build_object('error', jsonb_build_object('http_code', 403, 'message', 'Signup not allowed'));
end;
$$;
revoke execute on function public.crm_before_user_created(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.crm_before_user_created(jsonb) to supabase_auth_admin;
grant select (email, active) on public.users to supabase_auth_admin;
drop policy if exists crm_auth_hook_users on public.users;
create policy crm_auth_hook_users on public.users as permissive for select to supabase_auth_admin using (true);
commit;
