// Domain code uses the Node.js PostgreSQL adapter (Docker / Render).
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { getNodeDb } from "@/infra/node/db";
export type Db = PostgresJsDatabase<Record<string, unknown>>;
export async function getDb(): Promise<Db> { return getNodeDb(); }
export function isDbConfigured(): boolean { return Boolean(process.env.DATABASE_URL); }
