// Test helpers for the disposable integration database. Synthetic identities only.
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import type { Db } from "@/db/client";
import { appTestUrl } from "./app-test-role";

export function openTestDb() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is not set");
  const client = postgres(url, { max: 10, onnotice: () => {} });
  const db = drizzle(client) as unknown as Db;
  return {
    db,
    sql: client,
    // activities_no_truncate (D-003-7) also stops the table owner; only this disposable database lifts it, per reset.
    reset: () =>
      client.begin(async (tx) => {
        await tx`alter table activities disable trigger activities_no_truncate`;
        await tx`truncate table integration_failures, integration_events, attributions, sales, activities, opportunities, contact_identifiers, contacts, users cascade`;
        await tx`alter table activities enable trigger activities_no_truncate`;
      }),
    close: () => client.end(),
  };
}

/**
 * Sprint 004 domain tests (D-004-12): the code under test runs as crm_app_test (least privilege, RLS), while fixtures
 * of users and the reset between tests use the owner connection, as infrastructure.
 */
export function openAppTestDb() {
  const owner = openTestDb();
  const appClient = postgres(appTestUrl(process.env.TEST_DATABASE_URL!), { max: 10, onnotice: () => {} });
  return {
    ...owner,
    app: drizzle(appClient) as unknown as Db,
    appSql: appClient,
    close: async () => {
      await Promise.all([owner.close(), appClient.end()]);
    },
  };
}
