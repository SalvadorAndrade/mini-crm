-- A-17 check (read-only; prints no addresses or ids). Run as `postgres` in the SQL editor after the real sign-up (A-16).
-- Extends poc-a7-check.sql with the link between public.users and auth.users and the conditions the backend enforces
-- (auth §2.1, `account_tampered`). Expected after A-16 with one allowlisted account (stage 1, DC-17):
--   users = 1, active_users = 1, linked = 1, linked_ok = 1, every other `linked_*` = 0, auth_users = 1,
--   auth_users_confirmed = 1, auth_users_without_allowlist_row = 0, auth_users_unlinked = 0, anonymous_users = 0.
--   linked_sessions is informational (0 after logout, 1+ with an open session).
with linked as (
  select u.active, a.id as auth_id, a.email as auth_email, u.email, a.email_confirmed_at, a.email_change,
         a.deleted_at, a.banned_until
  from public.users u left join auth.users a on a.id = u.auth_user_id
  where u.auth_user_id is not null
)
select jsonb_pretty(jsonb_build_object(
  'users', (select count(*) from public.users),
  'active_users', (select count(*) from public.users where active),
  'admins', (select count(*) from public.users where role = 'admin'),
  'normalized', (select count(*) from public.users where email = lower(trim(email))),
  'linked', (select count(*) from linked),
  'linked_ok', (select count(*) from linked
                where auth_id is not null and lower(auth_email) = email and email_confirmed_at is not null
                  and coalesce(email_change, '') = '' and deleted_at is null and banned_until is null),
  'linked_to_missing_auth_user', (select count(*) from linked where auth_id is null),
  'linked_email_mismatch', (select count(*) from linked where auth_id is not null and lower(auth_email) <> email),
  'linked_unconfirmed', (select count(*) from linked where auth_id is not null and email_confirmed_at is null),
  'linked_pending_email_change', (select count(*) from linked where coalesce(email_change, '') <> ''),
  'linked_non_email_identity', (select count(*) from linked l
                                where exists (select 1 from auth.identities i where i.user_id = l.auth_id and i.provider <> 'email')),
  'linked_mfa_factors', (select count(*) from linked l where exists (select 1 from auth.mfa_factors f where f.user_id = l.auth_id)),
  'linked_inactive', (select count(*) from linked where not active),
  'linked_sessions', (select count(*) from auth.sessions s where s.user_id in (select auth_id from linked)),
  'legacy_auth_js_tables', (select count(*) from pg_class
                            where oid in (to_regclass('public.accounts'), to_regclass('public.sessions'))),
  'auth_users', (select count(*) from auth.users),
  'auth_users_confirmed', (select count(*) from auth.users where email_confirmed_at is not null),
  'auth_users_without_allowlist_row', (select count(*) from auth.users a
                                       where not exists (select 1 from public.users u where u.email = lower(a.email))),
  'auth_users_unlinked', (select count(*) from auth.users a
                          where not exists (select 1 from public.users u where u.auth_user_id = a.id)),
  'anonymous_users', (select count(*) from auth.users where is_anonymous)
)) as a17_check;
