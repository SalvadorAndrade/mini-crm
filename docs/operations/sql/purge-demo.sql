-- Controlled purge of [syn-demo] data (sprint-004.md §5.7, D-004-8). Executed ONLY by scripts/purge-demo.mjs, inside its
-- single transaction and after its validations and the explicit confirmation by counts; never by hand, never on hosted
-- Supabase. Runs as the table owner: the immutability trigger is disabled and re-enabled within the same transaction,
-- so any error rolls everything back with the trigger still enabled.
alter table public.activities disable trigger activities_immutable;

create temporary table purge_demo_contacts on commit drop as
  select id from public.contacts where display_name like '[syn-demo]%';
create temporary table purge_demo_opportunities on commit drop as
  select id from public.opportunities where contact_id in (select id from purge_demo_contacts);

delete from public.activities where opportunity_id in (select id from purge_demo_opportunities);
delete from public.opportunities where id in (select id from purge_demo_opportunities);
delete from public.contact_identifiers where contact_id in (select id from purge_demo_contacts);
delete from public.contacts where id in (select id from purge_demo_contacts);

alter table public.activities enable trigger activities_immutable;
