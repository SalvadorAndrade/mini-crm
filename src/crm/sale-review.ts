// Admin review of pending purchases (Sprint 014, D-014-08/09/13/14/15): one terminal resolution per sale, confirmed or
// rejected. The actor is re-checked inside the transaction, reviewed_by and reviewed_at come from the server, and the
// resolution is a conditional update on status = 'pending_review' under a row lock, so a second resolution (another
// admin, a double submit) gets an explicit conflict. Confirming reuses DC-12/DC-13 in the same transaction; MXN is fixed.
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { contacts, sales } from "@/db/schema";
import { isActiveAdmin } from "@/auth/users";
import { parseIsoInstant } from "@/crm/datetime";
import { attribute, type Attribution } from "@/integrations/purchase";
import { DOMAIN_CURRENCY } from "@/integrations/purchase-payload";

export const REVIEW_NOTE_MAX = 1000;
const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;
// A captured date may not be in the future; a small allowance absorbs clock skew between browser and server.
const FUTURE_SKEW_MS = 5 * 60 * 1000;

export type ReviewFailure = { ok: false; kind: "forbidden" | "not_found" | "conflict" | "invalid"; fields?: string[] };
export type ConfirmResult = { ok: true; contact: string; opportunity: string | null; attribution: Attribution } | ReviewFailure;
export type RejectResult = { ok: true; contact: string } | ReviewFailure;

/** What the admin may send to confirm: captured values (only when the sale lacks them or they must be corrected) and the evidence. */
export type ConfirmInput = { amount?: unknown; occurredAt?: unknown; note?: unknown };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isSaleId = (v: unknown): v is string => typeof v === "string" && UUID.test(v);
const blank = (v: unknown) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");
const note = (v: unknown) => (typeof v === "string" && v.trim().length >= 1 && v.trim().length <= REVIEW_NOTE_MAX ? v.trim() : null);

function parseConfirm(input: ConfirmInput, now: Date) {
  const fields: string[] = [];
  let amount: string | null = null;
  if (!blank(input.amount)) {
    if (typeof input.amount === "string" && AMOUNT.test(input.amount.trim())) amount = Number(input.amount.trim()).toFixed(2);
    else fields.push("amount");
  }
  let occurredAt: Date | null = null;
  if (!blank(input.occurredAt)) {
    // Strict: an impossible calendar date is rejected, never normalized into another day.
    const date = parseIsoInstant(input.occurredAt);
    if (date && date.getTime() <= now.getTime() + FUTURE_SKEW_MS) occurredAt = date;
    else fields.push("occurred_at");
  }
  const evidence = blank(input.note) ? null : note(input.note);
  if (!blank(input.note) && !evidence) fields.push("note");
  return { amount, occurredAt, evidence, fields };
}

/**
 * Confirms a pending_review sale. Amount and effective date come from the sale or, when it lacks them (or holds an
 * amount in another currency), from the admin together with verifiable evidence in the note (D-014-13). Nothing is
 * estimated: without both values, or a captured value without evidence, the request is invalid and nothing changes.
 */
export async function confirmPendingSale(db: Db, actorId: string, saleId: string, input: ConfirmInput, now = new Date()): Promise<ConfirmResult> {
  if (!isSaleId(saleId)) return { ok: false, kind: "not_found" };
  const parsed = parseConfirm(input, now);
  if (parsed.fields.length) return { ok: false, kind: "invalid", fields: parsed.fields };
  return db.transaction(async (tx): Promise<ConfirmResult> => {
    if (!(await isActiveAdmin(tx, actorId))) return { ok: false, kind: "forbidden" };
    // Lock order of the purchase webhook: sale → contact → opportunity.
    const [sale] = await tx
      .select({ id: sales.id, contactId: sales.contactId, status: sales.status, amount: sales.amount, currency: sales.currency, occurredAt: sales.occurredAt })
      .from(sales)
      .where(eq(sales.id, saleId))
      .for("update");
    if (!sale) return { ok: false, kind: "not_found" };
    if (sale.status !== "pending_review") return { ok: false, kind: "conflict" };

    // An amount in another currency is never relabelled as MXN: the admin must capture the MXN amount.
    const amount = parsed.amount ?? (sale.currency === DOMAIN_CURRENCY || sale.currency === null ? sale.amount : null);
    const occurredAt = parsed.occurredAt ?? sale.occurredAt;
    const fields = [...(amount === null ? ["amount"] : []), ...(occurredAt === null ? ["occurred_at"] : [])];
    const captured = parsed.amount !== null || parsed.occurredAt !== null;
    if (captured && !parsed.evidence) fields.push("note");
    if (fields.length) return { ok: false, kind: "invalid", fields };

    await tx.select({ id: contacts.id }).from(contacts).where(eq(contacts.id, sale.contactId)).for("update");
    const updated = await tx
      .update(sales)
      .set({ status: "confirmed", amount, currency: DOMAIN_CURRENCY, occurredAt, reviewedBy: actorId, reviewedAt: new Date(), reviewNote: parsed.evidence, updatedAt: new Date() })
      .where(and(eq(sales.id, sale.id), eq(sales.status, "pending_review")))
      .returning({ id: sales.id });
    if (updated.length !== 1) return { ok: false, kind: "conflict" };
    const result = await attribute(tx, sale.contactId, sale.id, occurredAt!.toISOString(), { reviewedBy: actorId });
    return { ok: true, contact: sale.contactId, ...result };
  });
}

/** Rejects a pending_review sale with a mandatory reason (D-014-09): no attribution, never counted, terminal. */
export async function rejectPendingSale(db: Db, actorId: string, saleId: string, reason: unknown): Promise<RejectResult> {
  if (!isSaleId(saleId)) return { ok: false, kind: "not_found" };
  const text = note(reason);
  if (!text) return { ok: false, kind: "invalid", fields: ["reason"] };
  return db.transaction(async (tx): Promise<RejectResult> => {
    if (!(await isActiveAdmin(tx, actorId))) return { ok: false, kind: "forbidden" };
    const [sale] = await tx.select({ id: sales.id, contactId: sales.contactId, status: sales.status }).from(sales).where(eq(sales.id, saleId)).for("update");
    if (!sale) return { ok: false, kind: "not_found" };
    if (sale.status !== "pending_review") return { ok: false, kind: "conflict" };
    const updated = await tx
      .update(sales)
      .set({ status: "rejected", reviewedBy: actorId, reviewedAt: new Date(), reviewNote: text, updatedAt: new Date() })
      .where(and(eq(sales.id, sale.id), eq(sales.status, "pending_review")))
      .returning({ id: sales.id });
    return updated.length === 1 ? { ok: true, contact: sale.contactId } : { ok: false, kind: "conflict" };
  });
}
