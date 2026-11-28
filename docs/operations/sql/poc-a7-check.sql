-- Allowlist check (read-only; prints no addresses). Run as `postgres` in the SQL editor before and after A-7 and each
-- staged onboarding step (DC-17). `linked` works before and after migration 0001 (google_sub -> auth_user_id).
-- A-7 was recorded with the previous version of this query (counts of rows in accounts/sessions, both 0).
-- Stage 1 before sign-up (after 0001): users = 1, admins = 1, active_users = 1, linked = 0, legacy_auth_js_tables = 0,
--   auth_users = 0. After sign-up: linked = 1, auth_users = 1, auth_users_confirmed = 1, auth_users_without_allowlist_row = 0.
select jsonb_pretty(jsonb_build_object(
  'users', (select count(*) from public.users),
  'placeholder_domain_users', (select count(*) from public.users where email like '%@example.test'),
  'normalized', (select count(*) from public.users where email = lower(trim(email))),
  'admins', (select count(*) from public.users where role = 'admin'),
  'active_users', (select count(*) from public.users where active),
  'linked', (select count(*) from public.users u
             where coalesce(to_jsonb(u)->>'auth_user_id', to_jsonb(u)->>'google_sub') is not null),
  'uuid_ids', (select count(*) from public.users where id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'),
  'legacy_auth_js_tables', (select count(*) from pg_class
                            where oid in (to_regclass('public.accounts'), to_regclass('public.sessions'))),
  'auth_users', (select count(*) from auth.users),
  'auth_users_confirmed', (select count(*) from auth.users where email_confirmed_at is not null),
  'auth_users_without_allowlist_row', (select count(*) from auth.users a
                                       where not exists (select 1 from public.users u where u.email = lower(a.email)))
)) as a7_check;
