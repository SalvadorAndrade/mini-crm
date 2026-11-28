// Shared POST handler of the webhook receivers (contratos §0): public routes without session or CSRF, authenticated by
// a per-source bearer token. Order: credentials (401, no effects), transport (413/415), contract (400/422), effects.
// Responses and logs carry ids and stable codes only, never payload values or secrets.
import { getDb, isDbConfigured, type Db } from "@/db/client";
import { recordFailure } from "./failures";
import {
  bearerMatches,
  isJsonContentType,
  isSecretConfigured,
  jsonResponse,
  parseJsonBody,
  readCappedBody,
  sha256Hex,
  type WebhookError,
} from "./webhook-http";

type Source = "crisp" | "signup" | "purchase";

export type WebhookReceiver<E, O extends object> = {
  source: Source;
  secret: () => string | undefined;
  parse: (body: unknown) => { ok: true; event: E } | { ok: false; error: WebhookError };
  idempotencyKey: (event: E) => string;
  process: (db: Db, event: E, payloadSha256: string) => Promise<O>;
  /** Ids and statuses of the outcome for the log line. */
  describe: (outcome: O) => string;
};

export function webhookPost<E, O extends object>(receiver: WebhookReceiver<E, O>) {
  const tag = `webhooks/${receiver.source}`;
  async function reject(error: WebhookError, key?: string): Promise<Response> {
    if (isDbConfigured()) await recordFailure(await getDb(), { source: receiver.source, httpStatus: error.http, errorCode: error.code, idempotencyKey: key });
    console.warn(`${tag}: ${error.http} ${error.code}`);
    return jsonResponse(error.http, error.fields ? { status: error.code, fields: error.fields } : { status: error.code });
  }

  return async function POST(request: Request): Promise<Response> {
    const secret = receiver.secret();
    if (!isSecretConfigured(secret) || !isDbConfigured()) {
      console.error(`${tag}: not configured`);
      return jsonResponse(503, { status: "unavailable" });
    }
    // A rejected credential has no effects at all, not even a failure row (contratos §0).
    if (!bearerMatches(request.headers.get("authorization"), secret)) {
      console.warn(`${tag}: 401 unauthorized`);
      return jsonResponse(401, { status: "unauthorized" });
    }
    if (!isJsonContentType(request.headers.get("content-type"))) return reject({ http: 415, code: "unsupported_media_type" });
    const body = await readCappedBody(request);
    if (!body.ok) return reject(body.error);
    const json = parseJsonBody(body.bytes);
    if (!json.ok) return reject(json.error);
    const parsed = receiver.parse(json.value);
    if (!parsed.ok) return reject(parsed.error);

    const key = receiver.idempotencyKey(parsed.event);
    try {
      const outcome = await receiver.process(await getDb(), parsed.event, sha256Hex(body.bytes));
      console.info(`${tag}: ${receiver.describe(outcome)}`);
      return jsonResponse(200, { ...(outcome as Record<string, unknown>) });
    } catch {
      // Transaction rolled back: no partial effects, the sender may retry (5xx).
      return reject({ http: 500, code: "internal_error" }, key);
    }
  };
}
