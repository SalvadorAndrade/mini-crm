-- A-5a (PoC, Supabase only): objects that `postgres` creates in `public` stop receiving privileges for the Data API roles.
-- Scope: only the per-schema entries granted by `postgres` in `public` (tables and sequences), as found by poc-a4-precheck.sql.
-- Entries of `supabase_admin` and of other schemas are not touched. Run as `postgres`. Not portable (Supabase roles).
begin;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
commit;
