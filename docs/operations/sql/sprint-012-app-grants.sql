-- Sprint 012 (Supabase only, not portable): the two privileges the administration screens need, nothing else.
--   * INSERT on public.users limited to (id, email, role): an admin adds an allowlist entry; active, auth_user_id and
--     name keep their defaults, so the application can never insert a linked or pre-activated row by hand.
--   * SELECT on public.integration_failures: the read-only list of the latest 50 failures (until now write-only).
-- Idempotent. Run as `postgres` after sprint-003/005/007 grants and before the deploy; then sprint-012-app-grants-check.sql.
-- Re-running sprint-005-app-grants.sql revokes the SELECT on integration_failures: run this file again afterwards.
-- Rollback: revoke insert (id, email, role) on public.users from crm_poc_app;
--           revoke select on public.integration_failures from crm_poc_app;
begin;

grant insert (id, email, role) on public.users to crm_poc_app;
grant select on table public.integration_failures to crm_poc_app;

-- Last, so that a DDL event trigger fired by the statements above cannot leave grants behind.
revoke all on table public.users, public.integration_failures from anon, authenticated, service_role;

commit;
