// crm_app_test: the integration-test twin of crm_poc_app (sprint-004.md §8.0, D-004-12). No superuser, no BYPASSRLS,
// the same table privileges as the application role and one RLS policy per business table. Only the disposable test
// database is touched; the password is a local-only placeholder.
import type { Sql } from "postgres";

export const APP_TEST_ROLE = "crm_app_test";
const PASSWORD = "crm_app_test_local_only";
const BUSINESS_TABLES = ["contacts", "contact_identifiers", "opportunities", "activities", "integration_events", "integration_failures", "sales", "attributions"] as const;

export function appTestUrl(ownerUrl: string): string {
  const url = new URL(ownerUrl);
  url.username = APP_TEST_ROLE;
  url.password = PASSWORD;
  return url.toString();
}

export async function prepareAppTestRole(sql: Sql) {
  await sql.unsafe(`
    do $$ begin
      if not exists (select 1 from pg_roles where rolname = '${APP_TEST_ROLE}') then
        create role ${APP_TEST_ROLE} login password '${PASSWORD}';
      end if;
    end $$;
    alter role ${APP_TEST_ROLE} login nosuperuser nocreatedb nocreaterole nobypassrls noreplication noinherit password '${PASSWORD}';
    grant usage on schema public to ${APP_TEST_ROLE};
    revoke all on table public.users, ${BUSINESS_TABLES.map((t) => `public.${t}`).join(", ")} from ${APP_TEST_ROLE};
    grant select, update (auth_user_id, active) on public.users to ${APP_TEST_ROLE};
    grant insert (id, email, role) on public.users to ${APP_TEST_ROLE};
    grant select, insert, update on public.contacts, public.opportunities to ${APP_TEST_ROLE};
    grant select, insert, delete on public.contact_identifiers to ${APP_TEST_ROLE};
    grant select, insert on public.activities to ${APP_TEST_ROLE};
    grant select, insert, update on public.integration_events to ${APP_TEST_ROLE};
    grant select, insert on public.integration_failures to ${APP_TEST_ROLE};
    grant select, insert, update on public.sales to ${APP_TEST_ROLE};
    grant select, insert on public.attributions to ${APP_TEST_ROLE};
  `);
  for (const table of ["users", ...BUSINESS_TABLES]) {
    await sql.unsafe(`
      alter table public.${table} enable row level security;
      drop policy if exists crm_app_test_${table} on public.${table};
      create policy crm_app_test_${table} on public.${table} as permissive for all to ${APP_TEST_ROLE} using (true) with check (true);
    `);
  }
}

/** Aborts the suite if crm_app_test could hide a permission problem (superuser, BYPASSRLS, owner, extra privileges). */
export async function assertLeastPrivilege(sql: Sql) {
  const [role] = await sql`select rolsuper, rolbypassrls, rolcreaterole, rolcreatedb from pg_roles where rolname = ${APP_TEST_ROLE}`;
  if (!role) throw new Error(`${APP_TEST_ROLE} does not exist`);
  const elevated = Object.entries(role).filter(([, v]) => v === true).map(([k]) => k);
  const [owned] = await sql`select count(*)::int as n from pg_tables where schemaname = 'public' and tableowner = ${APP_TEST_ROLE}`;
  const forbidden = [
    ["contacts", "DELETE"],
    ["opportunities", "DELETE"],
    ["activities", "DELETE"],
    ["activities", "UPDATE"],
    ["activities", "TRUNCATE"],
    ["users", "INSERT"],
    ["users", "DELETE"],
    ["integration_events", "DELETE"],
    ["integration_failures", "UPDATE"],
    ["integration_failures", "DELETE"],
    ["sales", "DELETE"],
    ["attributions", "UPDATE"],
    ["attributions", "DELETE"],
  ] as const;
  const granted: string[] = [];
  for (const [table, privilege] of forbidden) {
    const [row] = await sql`select has_table_privilege(${APP_TEST_ROLE}, ${`public.${table}`}, ${privilege}) as ok`;
    if (row.ok) granted.push(`${privilege} on ${table}`);
  }
  // Sprint 012: an admin inserts only (id, email, role); the link, the active flag and the name keep their defaults.
  for (const column of ["auth_user_id", "active", "name"]) {
    const [row] = await sql`select has_column_privilege(${APP_TEST_ROLE}, 'public.users', ${column}, 'INSERT') as ok`;
    if (row.ok) granted.push(`INSERT on users.${column}`);
  }
  if (elevated.length || owned.n || granted.length) {
    throw new Error(`${APP_TEST_ROLE} is not least-privilege: ${[...elevated, owned.n ? "owns tables" : "", ...granted].filter(Boolean).join(", ")}`);
  }
}
