// Contract of the Crisp «Datos CRM» event (contratos §0–§1, sprint-005.md §3.2). Pure validation and minimization:
// unknown fields are ignored and never persisted; errors list field names, never their values. Malformed contact
// identifiers from Crisp's meta are dropped (named in ignored_fields) so they cannot block the opportunity (D-005-3).
import { normalizeEmail, normalizePhone, tidyText } from "@/crm/normalize";
import { parseInsights, type CrispInsights } from "./crisp-insights";
import type { WebhookError } from "./webhook-http";

export const ENRICHMENT_STATUSES = ["found", "not_found", "error", "skipped"] as const;
export type EnrichmentStatus = (typeof ENRICHMENT_STATUSES)[number];

// Diagnostics of the n8n side (source-system-api-catalog.md §6): statuses only, never content. Invalid → dropped, never blocks.
export const INSIGHTS_STATUSES = ["ok", "skipped", "error", "invalid"] as const;
export const CRISP_SOURCES = ["meta", "messages"] as const;
export type CrispProcessing = { insightsStatus: (typeof INSIGHTS_STATUSES)[number]; crispErrors: (typeof CRISP_SOURCES)[number][] };

function parseProcessing(raw: unknown): { processing: CrispProcessing | null; ignored: boolean } {
  if (raw === undefined || raw === null) return { processing: null, ignored: false };
  if (!isObject(raw) || !INSIGHTS_STATUSES.includes(raw.insights_status as CrispProcessing["insightsStatus"])) return { processing: null, ignored: true };
  const errors = raw.crisp_errors ?? [];
  if (!Array.isArray(errors) || !errors.every((e) => CRISP_SOURCES.includes(e))) return { processing: null, ignored: true };
  return { processing: { insightsStatus: raw.insights_status as CrispProcessing["insightsStatus"], crispErrors: [...new Set(errors as CrispProcessing["crispErrors"])] }, ignored: false };
}

export type CrispEvent = {
  schemaVersion: "1";
  eventId: string | null;
  occurredAt: string; // canonical UTC ISO-8601 (Date#toISOString)
  sessionId: string;
  websiteId: string | null;
  operatorEmail: string | null;
  contact: { name: string | null; email: string | null; phone: string | null; company: string | null };
  enrichment: { status: EnrichmentStatus; externalAccountId: string | null };
  insights: CrispInsights | null;
  processing: CrispProcessing | null;
  ignoredFields: string[];
};

const ISO_WITH_ZONE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})$/;
// Printable text without control characters; external ids are opaque but bounded.
const OPAQUE_ID = /^[^\p{Cc}]{1,200}$/u;
const TEXT_MAX = 200;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function parseCrispEvent(body: unknown): { ok: true; event: CrispEvent } | { ok: false; error: WebhookError } {
  const invalid = (fields: string[]) => ({ ok: false as const, error: { http: 400, code: "invalid_payload", fields } });
  if (!isObject(body)) return invalid([]);
  if (body.schema_version === undefined) return invalid(["schema_version"]);
  if (body.schema_version !== "1") return { ok: false, error: { http: 422, code: "unsupported_schema_version" } };
  if (body.event_type === undefined) return invalid(["event_type"]);
  if (body.event_type !== "crisp.crm_info") return { ok: false, error: { http: 422, code: "unsupported_event_type" } };

  const bad: string[] = [];
  const ignored: string[] = [];
  const data = isObject(body.data) ? body.data : undefined;
  const crisp = data && isObject(data.crisp) ? data.crisp : undefined;
  const enrichment = data && isObject(data.enrichment) ? data.enrichment : undefined;
  const optionalObject = (value: unknown, field: string) => {
    if (value === undefined || value === null) return {};
    if (isObject(value)) return value;
    bad.push(field);
    return {};
  };
  const operator = optionalObject(data?.operator, "data.operator");
  const contact = optionalObject(data?.contact, "data.contact");

  const opaque = (value: unknown, field: string, required: boolean): string | null => {
    if (value === undefined || value === null) {
      if (required) bad.push(field);
      return null;
    }
    const text = typeof value === "string" ? value.trim() : "";
    if (!OPAQUE_ID.test(text)) {
      bad.push(field);
      return null;
    }
    return text;
  };
  const freeText = (value: unknown, field: string): string | null => {
    if (value === undefined || value === null) return null;
    if (typeof value !== "string") {
      bad.push(field);
      return null;
    }
    const text = tidyText(value).replace(/\p{Cc}/gu, "").slice(0, TEXT_MAX).trim();
    return text || null;
  };
  const identifier = (value: unknown, field: string, normalize: (raw: string) => ReturnType<typeof normalizeEmail>): string | null => {
    if (value === undefined || value === null || value === "") return null;
    if (typeof value !== "string") {
      bad.push(field);
      return null;
    }
    const n = normalize(value);
    if (n.ok) return n.value;
    ignored.push(field);
    return null;
  };

  if (body.source !== "n8n") bad.push("source");
  const eventId = opaque(body.event_id, "event_id", false);
  let occurredAt: string | null = null;
  if (typeof body.occurred_at === "string" && ISO_WITH_ZONE.test(body.occurred_at) && !Number.isNaN(Date.parse(body.occurred_at))) {
    occurredAt = new Date(body.occurred_at).toISOString();
  } else bad.push("occurred_at");
  if (!data) bad.push("data");
  const sessionId = opaque(crisp?.session_id, "data.crisp.session_id", true);
  const websiteId = opaque(crisp?.website_id, "data.crisp.website_id", false);
  const operatorEmail = identifier(operator.email, "data.operator.email", normalizeEmail);
  const name = freeText(contact.name, "data.contact.name");
  const email = identifier(contact.email, "data.contact.email", normalizeEmail);
  const phone = identifier(contact.phone, "data.contact.phone", normalizePhone);
  const company = freeText(contact.company, "data.contact.company");
  const status = enrichment?.status;
  if (!ENRICHMENT_STATUSES.includes(status as EnrichmentStatus)) bad.push("data.enrichment.status");
  let externalAccountId = opaque(enrichment?.external_account_id, "data.enrichment.external_account_id", false);
  // Only a confirmed match may carry source-system user (risk L3): anything else is dropped.
  if (externalAccountId && status !== "found") {
    ignored.push("data.enrichment.external_account_id");
    externalAccountId = null;
  }

  const { insights, ignored: insightsIgnored } = parseInsights(data?.insights);
  if (insightsIgnored) ignored.push("data.insights");
  const { processing, ignored: processingIgnored } = parseProcessing(data?.processing);
  if (processingIgnored) ignored.push("data.processing");

  if (bad.length || !occurredAt || !sessionId) return invalid([...new Set(bad)]);
  return {
    ok: true,
    event: {
      schemaVersion: "1",
      eventId,
      occurredAt,
      sessionId,
      websiteId,
      operatorEmail,
      contact: { name, email, phone, company },
      enrichment: { status: status as EnrichmentStatus, externalAccountId },
      insights,
      processing,
      ignoredFields: ignored,
    },
  };
}

/** event_id when the source has one; otherwise crisp:<session_id>:<occurred_at> (contratos §1). */
export function crispIdempotencyKey(event: Pick<CrispEvent, "eventId" | "sessionId" | "occurredAt">): string {
  return event.eventId ?? `crisp:${event.sessionId}:${event.occurredAt}`;
}

/** What integration_events keeps (P-09 open): ids and statuses only; which contact fields arrived and whether insights came, not their values. */
export function minimizeCrispEvent(event: CrispEvent, operatorUserId: string | null): Record<string, unknown> {
  return {
    event_id: event.eventId,
    occurred_at: event.occurredAt,
    session_id: event.sessionId,
    website_id: event.websiteId,
    operator_user_id: operatorUserId,
    enrichment_status: event.enrichment.status,
    external_account_id: event.enrichment.externalAccountId,
    contact_fields: (["name", "email", "phone", "company"] as const).filter((f) => event.contact[f] !== null),
    insights: event.insights !== null,
    processing: event.processing && { insights_status: event.processing.insightsStatus, crisp_errors: event.processing.crispErrors },
    ignored_fields: event.ignoredFields,
  };
}
