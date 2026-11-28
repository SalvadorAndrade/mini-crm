// Local/CI only: prepares the `supabase start` database like the hosted evaluation project (A-5a, migrations, app role
// and RLS, Sprint 003 grants and their checks, allowlist hook). Never point it at a shared database: it refuses anything but loopback.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { resolveMigrationsFolder } from "./lib/migrations.mjs";

const url = process.env.SUPABASE_LOCAL_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
if (!/@(127\.0\.0\.1|localhost):/.test(url)) {
  console.error("supabase-local-setup: refusing a non-loopback database");
  process.exit(1);
}

const sql = postgres(url, { max: 1, onnotice: () => {} });
const run = (path) => sql.unsafe(readFileSync(path, "utf8"));
try {
  await run("docs/operations/sql/poc-a5a-default-privileges.sql");
  await migrate(drizzle(sql), { migrationsFolder: resolveMigrationsFolder() });
  await run("supabase/local-app-role.sql");
  // Sprint 003 (sprint-003.md §5.4): applied twice to prove idempotency, then checked by catalog and by behaviour.
  await run("docs/operations/sql/sprint-003-app-grants.sql");
  await run("docs/operations/sql/sprint-003-app-grants.sql");
  await run("docs/operations/sql/sprint-003-app-grants-check.sql");
  // Sprints 005, 007 and 012: webhook tables, sales and attributions, administration, as in the hosted evaluation project.
  for (const sprint of ["005", "007", "012"]) {
    await run(`docs/operations/sql/sprint-${sprint}-app-grants.sql`);
    await run(`docs/operations/sql/sprint-${sprint}-app-grants-check.sql`);
  }
  execFileSync(process.execPath, ["scripts/supabase-app-role-check.mjs"], { stdio: "inherit" });
  await run("docs/operations/sql/poc-auth-hook.sql");
  console.log("supabase-local-setup: ready");
} finally {
  await sql.end();
}
