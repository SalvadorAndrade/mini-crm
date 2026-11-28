// integration_failures (modelo-datos §3, §7): written outside the business transaction, best effort, without payload.
import type { Db } from "@/db/client";
import { integrationFailures } from "@/db/schema";
import { sha256Hex } from "./webhook-http";

export async function recordFailure(
  db: Db,
  failure: { source: "crisp" | "signup" | "purchase"; httpStatus: number; errorCode: string; idempotencyKey?: string | null },
): Promise<void> {
  try {
    await db.insert(integrationFailures).values({
      source: failure.source,
      httpStatus: failure.httpStatus,
      errorCode: failure.errorCode,
      idempotencyKeyHash: failure.idempotencyKey ? sha256Hex(failure.idempotencyKey) : null,
    });
  } catch {
    // Never let the failure log turn a 4xx into a 5xx, nor log driver errors (they can carry connection details).
    console.error(`webhooks/${failure.source}: failure log unavailable`);
  }
}
