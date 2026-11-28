// Envelope and field readers shared by the signup and purchase contracts (contratos §0). Each reader records the
// field *name* when the value is malformed; values are never echoed. Unknown fields are ignored and never persisted.
import { normalizeEmail, normalizePhone, tidyText } from "@/crm/normalize";
import type { WebhookError } from "./webhook-http";

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const ISO_WITH_ZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;
const OPAQUE_ID = /^[^\p{Cc}]{1,200}$/u;

export const invalidPayload = (fields: string[]) => ({ ok: false as const, error: { http: 400, code: "invalid_payload", fields: [...new Set(fields)] } satisfies WebhookError });

/** schema_version and event_type first (422 when unsupported), then the body's data object. */
export function readEnvelope(body: unknown, eventType: string): { ok: true; data: Record<string, unknown> | undefined; body: Record<string, unknown> } | { ok: false; error: WebhookError } {
  if (!isObject(body)) return invalidPayload([]);
  if (body.schema_version === undefined) return invalidPayload(["schema_version"]);
  if (body.schema_version !== "1") return { ok: false, error: { http: 422, code: "unsupported_schema_version" } };
  if (body.event_type === undefined) return invalidPayload(["event_type"]);
  if (body.event_type !== eventType) return { ok: false, error: { http: 422, code: "unsupported_event_type" } };
  return { ok: true, data: isObject(body.data) ? body.data : undefined, body };
}

/** Collects malformed field names (bad → 400) and dropped identifiers (ignored, D-005-3). */
export class FieldReader {
  readonly bad: string[] = [];
  readonly ignored: string[] = [];

  opaque(value: unknown, field: string, required: boolean, max = 200): string | null {
    if (value === undefined || value === null) {
      if (required) this.bad.push(field);
      return null;
    }
    const text = typeof value === "string" ? value.trim() : typeof value === "number" && Number.isSafeInteger(value) ? String(value) : "";
    if (!OPAQUE_ID.test(text) || text.length > max) {
      this.bad.push(field);
      return null;
    }
    return text;
  }

  /** ISO-8601 with zone → canonical UTC (Date#toISOString). */
  instant(value: unknown, field: string, required: boolean): string | null {
    if (value === undefined || value === null) {
      if (required) this.bad.push(field);
      return null;
    }
    if (typeof value === "string" && ISO_WITH_ZONE.test(value) && !Number.isNaN(Date.parse(value))) return new Date(value).toISOString();
    this.bad.push(field);
    return null;
  }

  text(value: unknown, field: string, max = 200): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== "string") {
      this.bad.push(field);
      return null;
    }
    return tidyText(value).replace(/\p{Cc}/gu, "").slice(0, max).trim() || null;
  }

  flag(value: unknown, field: string): boolean | null {
    if (value === undefined || value === null) return null;
    if (typeof value === "boolean") return value;
    this.bad.push(field);
    return null;
  }

  email(value: unknown, field: string): string | null {
    return this.identifier(value, field, normalizeEmail);
  }

  phone(value: unknown, field: string): string | null {
    return this.identifier(value, field, normalizePhone);
  }

  private identifier(value: unknown, field: string, normalize: typeof normalizeEmail): string | null {
    if (value === undefined || value === null || value === "") return null;
    if (typeof value !== "string") {
      this.bad.push(field);
      return null;
    }
    const n = normalize(value);
    if (n.ok) return n.value;
    this.ignored.push(field);
    return null;
  }
}

/** Common envelope fields of signup and purchase: source n8n, optional event id and optional emission instant. */
export function readCommon(r: FieldReader, body: Record<string, unknown>, data: Record<string, unknown> | undefined) {
  if (body.source !== "n8n") r.bad.push("source");
  if (!data) r.bad.push("data");
  return { eventId: r.opaque(body.event_id, "event_id", false), emittedAt: r.instant(body.occurred_at, "occurred_at", false) };
}
