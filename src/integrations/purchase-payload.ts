// Contract of the purchase event (contratos §3, DC-12, sprint-007.md D-007-6, Sprint 014 D-014-10/11/14/17). The
// transport only rejects what cannot be processed safely: no sale_id or account (no idempotency, no contact) or a
// malformed value. A missing amount, currency or effective date is allowed: the backend classifies the sale and never
// invents a value. The currency is MXN unless the source declares another one; the date is never the reception time.
import { FieldReader, invalidPayload, readCommon, readEnvelope } from "./event-fields";
import type { WebhookError } from "./webhook-http";

/** Statuses the source can send; the sale's own status (sales.status) is decided by the backend. */
export const SALE_STATUSES = ["pending_review", "confirmed"] as const;
export type SaleStatus = (typeof SALE_STATUSES)[number];

/** The domain currency (D-014-14): assigned when the source sends none, never converted. */
export const DOMAIN_CURRENCY = "MXN";

export type PurchaseEvent = {
  schemaVersion: "1";
  eventId: string | null;
  saleId: string;
  status: SaleStatus;
  occurredAt: string | null; // canonical UTC ISO-8601; null when the source does not provide it
  amount: string | null; // decimal with two places; null when the source does not provide it
  currency: string | null; // ISO 4217 declared by the source (upper case); null when absent
  externalAccountId: string;
  email: string | null;
  isAutocharge: boolean | null;
  category: string | null;
  sandbox: boolean | null;
  success: boolean | null; // null: absent (legacy compatibility, D-014-17)
  ignoredFields: string[];
};

const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;
const CURRENCY = /^[A-Za-z]{3}$/;

export function parsePurchaseEvent(body: unknown): { ok: true; event: PurchaseEvent } | { ok: false; error: WebhookError } {
  const envelope = readEnvelope(body, "purchase");
  if (!envelope.ok) return envelope;
  const { data = {} } = envelope;
  const r = new FieldReader();
  const { eventId } = readCommon(r, envelope.body, envelope.data);
  const saleId = r.opaque(data.sale_id, "data.sale_id", true);
  const status = SALE_STATUSES.includes(data.status as SaleStatus) ? (data.status as SaleStatus) : null;
  if (!status) r.bad.push("data.status");
  const occurredAt = r.instant(data.occurred_at, "data.occurred_at", false);

  let amount: string | null = null;
  if (data.amount !== undefined && data.amount !== null) {
    if (typeof data.amount === "string" && AMOUNT.test(data.amount)) amount = Number(data.amount).toFixed(2);
    else r.bad.push("data.amount");
  }
  let currency: string | null = null;
  if (data.currency !== undefined && data.currency !== null) {
    if (typeof data.currency === "string" && CURRENCY.test(data.currency.trim())) currency = data.currency.trim().toUpperCase();
    else r.bad.push("data.currency");
  }

  const externalAccountId = r.opaque(data.external_account_id, "data.external_account_id", true, 100);
  const email = r.email(data.email, "data.email");
  const isAutocharge = r.flag(data.is_autocharge, "data.is_autocharge");
  const category = r.text(data.category, "data.category", 100);
  const sandbox = r.flag(data.sandbox, "data.sandbox");
  const success = r.flag(data.success, "data.success");
  if (r.bad.length || !saleId || !status || !externalAccountId) return invalidPayload(r.bad);
  return {
    ok: true,
    event: { schemaVersion: "1", eventId, saleId, status, occurredAt, amount, currency, externalAccountId, email, isAutocharge, category, sandbox, success, ignoredFields: r.ignored },
  };
}

/** purchase:<sale_id>:<status> (contratos §3): the preliminary and the confirmed delivery are separate events. */
export const purchaseIdempotencyKey = (event: Pick<PurchaseEvent, "saleId" | "status">) => `purchase:${event.saleId}:${event.status}`;

/** success=false (D-014-11): its own key, so a later successful delivery of the same sale is still processed. */
export const unsuccessfulPurchaseKey = (event: Pick<PurchaseEvent, "saleId">) => `purchase:${event.saleId}:unsuccessful`;

/** What integration_events keeps: ids, statuses and instants; the amount lives in sales, the email nowhere but identifiers. */
export function minimizePurchaseEvent(event: PurchaseEvent, attribution: string): Record<string, unknown> {
  return {
    event_id: event.eventId,
    sale_id: event.saleId,
    status: event.status,
    occurred_at: event.occurredAt,
    currency: event.currency,
    external_account_id: event.externalAccountId,
    email: event.email !== null,
    sandbox: event.sandbox,
    success: event.success,
    attribution,
    ignored_fields: event.ignoredFields,
  };
}
