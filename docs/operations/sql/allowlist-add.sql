-- Staged onboarding (DC-17): adds ONE allowlist entry right before its owner signs up. Run as `postgres` with psql in
-- responsable del proyecto's terminal, never from the SQL editor (keeps the address out of its history):
--   read -r ADD_EMAIL && psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v email="$ADD_EMAIL" -v role=user -f allowlist-add.sql; unset ADD_EMAIL
-- Idempotent: an existing row is left untouched (role and active flag are not changed here). Prints no address.
\set ON_ERROR_STOP on
begin;
select lower(trim(:'email')) ~ '^[^@[:space:]]+@servicio de origen\.com$' as add_email_ok,
       :'role' in ('admin', 'user') as add_role_ok \gset
\if :add_email_ok
\else
  \echo 'allowlist-add aborted: the address must be a @example.test account'
  rollback;
  \quit
\endif
\if :add_role_ok
\else
  \echo 'allowlist-add aborted: role must be admin or user'
  rollback;
  \quit
\endif
insert into public.users (id, email, role, active)
values (gen_random_uuid()::text, lower(trim(:'email')), :'role', true)
on conflict (email) do nothing;
commit;
