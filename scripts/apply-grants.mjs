// Applies docker/db/app-grants.sql with DATABASE_URL (the owner, crm_owner) after the migrations of the portable
// deployment: `docker compose --profile tools run --rm migrate` runs both. Idempotent; never used against Supabase.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const file = fileURLToPath(new URL("../docker/db/app-grants.sql", import.meta.url));
const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  await sql.unsafe(readFileSync(file, "utf8"));
  console.log("grants: crm_app up to date");
} finally {
  await sql.end();
}
