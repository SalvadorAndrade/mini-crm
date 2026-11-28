// Node.js runtime (Docker, `next start`): one client per process, created on first use.
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getDbOptions } from "@/db/options";

let db: ReturnType<typeof drizzle> | undefined;

export function getNodeDb() {
  if (!db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL is not set");
    db = drizzle(postgres(url, getDbOptions()));
  }
  return db;
}
