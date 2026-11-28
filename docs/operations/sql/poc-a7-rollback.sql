-- A-7 rollback (only with authorization): removes the test user; ON DELETE CASCADE removes its accounts and sessions.
-- Run as `postgres` with psql, same invocation as poc-a7-allowlist.sql (-v email="$A7_EMAIL"). Touches no other row.
\set ON_ERROR_STOP on
begin;
delete from public.users where email = lower(trim(:'email'));
commit;
