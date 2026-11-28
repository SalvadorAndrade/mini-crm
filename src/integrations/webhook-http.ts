// Transport and sender authentication shared by the webhook receivers (contratos §0, DC-14, ADR-003).
// Variant B of DC-14: `Authorization: Bearer <token>` over HTTPS, one random token per source (sprint-005.md §7, P-15).
import { createHash, timingSafeEqual } from "node:crypto";

export const MAX_BODY_BYTES = 64 * 1024;
// 32 random bytes as hex (64 characters) or base64 (≥ 43); shorter values are treated as not configured.
export const MIN_SECRET_LENGTH = 43;

export type WebhookError = { http: number; code: string; fields?: string[] };

const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest();
export const sha256Hex = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

/** Whether a secret is long enough to be a real per-source token. */
export function isSecretConfigured(secret: string | undefined): secret is string {
  return typeof secret === "string" && secret.length >= MIN_SECRET_LENGTH;
}

/** Constant-time comparison of the bearer token (digests of equal length, so the token length does not leak). */
export function bearerMatches(header: string | null, secret: string): boolean {
  const match = /^Bearer ([\x21-\x7E]{1,512})$/.exec(header ?? "");
  const presented = sha256(match ? match[1] : "");
  return timingSafeEqual(presented, sha256(secret)) && Boolean(match);
}

export function isJsonContentType(header: string | null): boolean {
  const [type, ...params] = (header ?? "").toLowerCase().split(";").map((p) => p.trim());
  if (type !== "application/json") return false;
  return params.every((p) => !p.startsWith("charset=") || p === "charset=utf-8" || p === 'charset="utf-8"');
}

/** Reads at most MAX_BODY_BYTES (+1 to detect overflow) without buffering an oversized body. */
export async function readCappedBody(request: Request): Promise<{ ok: true; bytes: Uint8Array } | { ok: false; error: WebhookError }> {
  const tooLarge = { ok: false as const, error: { http: 413, code: "payload_too_large" } };
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) return tooLarge;
  if (!request.body) return { ok: true, bytes: new Uint8Array() };
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return tooLarge;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  return { ok: true, bytes };
}

/** Strict UTF-8 and JSON; never echoes the content. */
export function parseJsonBody(bytes: Uint8Array): { ok: true; value: unknown } | { ok: false; error: WebhookError } {
  try {
    return { ok: true, value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) };
  } catch {
    return { ok: false, error: { http: 400, code: "invalid_payload", fields: [] } };
  }
}

export function jsonResponse(http: number, body: Record<string, unknown>): Response {
  return Response.json(body, { status: http, headers: { "Cache-Control": "no-store" } });
}
