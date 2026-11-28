// Applies versioned migrations from drizzle/. Run explicitly; never wired to deploys automatically.
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { resolveMigrationsFolder } from "./lib/migrations.mjs";

let migrationsFolder;
try {
  migrationsFolder = resolveMigrationsFolder();
} catch (err) {
  console.error(`migrations: ${err.message}`);
  process.exit(1);
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

const sql = postgres(url, { max: 1 });
try {
  await migrate(drizzle(sql), { migrationsFolder });
  console.log("migrations: up to date");
} finally {
  await sql.end();
}
