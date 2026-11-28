// Database readiness: minimal public body; allowlisted diagnostic codes in server logs only.
import { sql } from "drizzle-orm";
import { getDb, isDbConfigured } from "@/db/client";
import { probeDatabase } from "@/db/health";

export const dynamic = "force-dynamic";

// Never log raw driver errors: they can contain connection URLs, hosts or credentials.
const SAFE_DB_ERROR_CODES = new Set([
  "28P01", "28000", "3D000", "42501", "53300", "57P03",
  "08001", "08006", "08P01",
  "ECONNREFUSED", "ECONNRESET", "ENOTFOUND", "EAI_AGAIN",
  "ETIMEDOUT", "CONNECT_TIMEOUT",
  "CERT_HAS_EXPIRED", "SELF_SIGNED_CERT_IN_CHAIN",
]);

function safeDbErrorCode(error: unknown): string {
  if (error === null || typeof error !== "object" || !("code" in error)) {
    return "UNKNOWN";
  }
  const code = error.code;
  return typeof code === "string" && SAFE_DB_ERROR_CODES.has(code) ? code : "UNKNOWN";
}

export async function GET() {
  let errorCode = "UNKNOWN";
  const result = isDbConfigured()
    ? await probeDatabase(async () => {
        try {
          return await (await getDb()).execute(sql`select 1`);
        } catch (error) {
          errorCode = safeDbErrorCode(error);
          throw error;
        }
      })
    : "not_configured";
  if (result === "error") console.error(`health/db: error code=${errorCode}`);
  else if (result !== "ok") console.error(`health/db: ${result}`);
  const ok = result === "ok";
  return Response.json(
    { status: ok ? "ok" : "unavailable" },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
