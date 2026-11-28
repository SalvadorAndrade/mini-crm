// Applies the versioned migrations to the disposable test database before the integration suite, then prepares the
// least-privilege role crm_app_test used by the Sprint 004 domain tests (sprint-004.md §8.0, D-004-12).
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { appTestUrl, assertLeastPrivilege, prepareAppTestRole } from "./app-test-role";

export default async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL is required for integration tests (local disposable PostgreSQL)");
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await migrate(drizzle(sql), { migrationsFolder: "./drizzle" });
    await prepareAppTestRole(sql);
    await assertLeastPrivilege(sql);
  } finally {
    await sql.end();
  }
  // The role must be able to connect with its own credentials before any test runs.
  const app = postgres(appTestUrl(url), { max: 1, onnotice: () => {} });
  try {
    const [who] = await app`select current_user as name`;
    if (who.name !== "crm_app_test") throw new Error(`integration: expected crm_app_test, connected as ${who.name}`);
  } finally {
    await app.end();
  }
}
