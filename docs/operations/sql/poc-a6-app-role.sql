-- A-6 (PoC): least-privilege runtime role for the app (Hyperdrive). Run as `postgres` from psql in responsable del proyecto's terminal.
-- The password is NOT set here: afterwards run `\password crm_poc_app` in the same psql session (prompted, sent as a
-- SCRAM hash), so it never appears in SQL editor history, the repository, the chat or logs.
begin;
create role crm_poc_app login nosuperuser nocreatedb nocreaterole nobypassrls noreplication noinherit;
-- USAGE on public comes from PUBLIC (schema ACL `=U`); not granted again (postgres has USAGE without grant option).
grant select, update (google_sub, active) on public.users to crm_poc_app;
grant select, insert on public.accounts to crm_poc_app;
grant select, insert, update, delete on public.sessions to crm_poc_app;
commit;
