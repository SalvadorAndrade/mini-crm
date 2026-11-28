// Connection options for postgres.js, configurable per environment (Docker, Render and Supabase pooler).
export type DbOptions = { prepare: boolean; max: number; connect_timeout: number };

type Env = Record<string, string | undefined>;

function readBoolean(env: Env, name: string, fallback: boolean): boolean {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  if (raw === "true") return true;
  if (raw === "false") return false;
  throw new Error(`${name} must be "true" or "false"`);
}

function readInt(env: Env, name: string, fallback: number, min: number, max: number): number {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!/^\d+$/.test(raw) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}`);
  }
  return value;
}

// DB_PREPARE=false is required behind a transaction-mode pooler (prepared statements are not supported there).
export function getDbOptions(env: Env = process.env): DbOptions {
  return {
    prepare: readBoolean(env, "DB_PREPARE", true),
    max: readInt(env, "DB_POOL_MAX", 5, 1, 50),
    connect_timeout: readInt(env, "DB_CONNECT_TIMEOUT_S", 10, 1, 60),
  };
}
