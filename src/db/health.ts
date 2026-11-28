// Database readiness probe with a hard time limit. Outcomes are generic codes only: never URLs, hosts or driver messages.
export type DbHealth = "ok" | "timeout" | "error";

export const DB_HEALTH_TIMEOUT_MS = 2000;

export async function probeDatabase(
  query: () => Promise<unknown>,
  timeoutMs = DB_HEALTH_TIMEOUT_MS,
): Promise<DbHealth> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<DbHealth>((resolve) => {
    timer = setTimeout(() => resolve("timeout"), timeoutMs);
  });
  // A slow connection or a slow query both end here: the pending promise is abandoned, not awaited.
  const attempt = Promise.resolve()
    .then(query)
    .then(
      (): DbHealth => "ok",
      (): DbHealth => "error",
    );
  try {
    return await Promise.race([attempt, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
