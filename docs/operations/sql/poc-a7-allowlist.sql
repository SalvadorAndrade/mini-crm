-- A-7 (PoC): pre-provisions the single authorized test account. Run as `postgres` with psql in responsable del proyecto's terminal:
--   read -r A7_EMAIL && psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -v email="$A7_EMAIL" -f poc-a7-allowlist.sql; unset A7_EMAIL
-- The address only travels as a psql variable: it is never written here, echoed, or stored in the SQL editor history.
-- Idempotent: a second run inserts nothing. It refuses to run if any other user already exists.
-- google_sub stays NULL: the app links it on the first authorized Google sign-in (src/auth/sign-in.ts).
\set ON_ERROR_STOP on
begin;
select lower(trim(:'email')) ~ '^[^@[:space:]]+@servicio de origen\.com$' as a7_email_ok,
       (select count(*) from public.users where email <> lower(trim(:'email'))) = 0 as a7_only_this_user \gset
\if :a7_email_ok
\else
  \echo 'A-7 aborted: the address must be a @example.test account'
  rollback;
  \quit
\endif
\if :a7_only_this_user
\else
  \echo 'A-7 aborted: other users already exist'
  rollback;
  \quit
\endif
insert into public.users (id, email, role, active)
values (gen_random_uuid()::text, lower(trim(:'email')), 'admin', true)
on conflict (email) do nothing;
commit;
