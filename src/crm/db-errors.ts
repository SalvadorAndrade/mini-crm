// PostgreSQL error details through Drizzle's wrapper (the postgres.js error is the `cause`).
type PgError = { code?: string; constraint_name?: string; cause?: unknown };

function pgError(err: unknown): PgError | undefined {
  let current: unknown = err;
  for (let depth = 0; current && typeof current === "object" && depth < 3; depth++) {
    const e = current as PgError;
    if (typeof e.code === "string" && /^[0-9A-Z]{5}$/.test(e.code)) return e;
    current = e.cause;
  }
  return undefined;
}

export function isUniqueViolation(err: unknown, constraint?: string): boolean {
  const e = pgError(err);
  return e?.code === "23505" && (constraint === undefined || e.constraint_name === constraint);
}
