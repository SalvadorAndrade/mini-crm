// Purchase effects (contratos §3, DC-12, DC-13, modelo-datos §6, sprint-007.md D-007-1…5, Sprint 014 D-014-08…18). One
// transaction records the event, resolves the contact, registers or updates the sale and, for a complete confirmed sale
// with an unambiguous contact, attributes it. Three identities stay apart: the transaction (sales.external_sale_id,
// locked first), the event (purchase:<sale_id>:<status>) and the commercial status of the sale (sales.status), which the
// backend decides: a confirmation without amount, in another currency or without effective date stays pending_review.
// Purchases of one contact are serialized by a row lock on the contact; lock order sale → contact → opportunity.
import { and, asc, desc, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { activities, attributions, contacts, integrationEvents, OPEN_STAGE_LIST, opportunities, sales } from "@/db/schema";
import { isUniqueViolation } from "@/crm/db-errors";
import { OPEN_STAGES } from "@/crm/rules";
import type { Tx } from "@/crm/opportunities";
import { resolveAccountContact } from "./account-identity";
import { DOMAIN_CURRENCY, minimizePurchaseEvent, purchaseIdempotencyKey, unsuccessfulPurchaseKey, type PurchaseEvent } from "./purchase-payload";

export type Attribution = "won" | "closed_kept" | "none" | "pending_review";
export type PurchaseOutcome = {
  status: "processed" | "duplicate" | "needs_review";
  event: string;
  contact: string;
  sale: string;
  opportunity: string | null;
  attribution: Attribution;
};
/** Acknowledged without commercial effects: sandbox (no row at all) or success=false (one technical row). */
export type IgnoredPurchase = { status: "ignored"; reason: "sandbox" | "unsuccessful" };
export type PurchaseResult = PurchaseOutcome | IgnoredPurchase;

type LockedSale = {
  id: string;
  contactId: string;
  status: "pending_review" | "confirmed" | "rejected";
  amount: string | null;
  currency: string | null;
  occurredAt: Date | null;
  isAutocharge: boolean | null;
  category: string | null;
};

const lockSale = async (tx: Tx, externalSaleId: string): Promise<LockedSale | undefined> =>
  (
    await tx
      .select({ id: sales.id, contactId: sales.contactId, status: sales.status, amount: sales.amount, currency: sales.currency, occurredAt: sales.occurredAt, isAutocharge: sales.isAutocharge, category: sales.category })
      .from(sales)
      .where(eq(sales.externalSaleId, externalSaleId))
      .for("update")
  )[0];

/** Why a confirmation from the source cannot be a confirmed sale yet (D-014-14, contratos §3); null when complete. */
function incompleteReason(amount: string | null, currency: string, occurredAt: string | null): string | null {
  if (currency !== DOMAIN_CURRENCY) return "unsupported_currency";
  if (!amount) return "missing_amount";
  if (!occurredAt) return "missing_occurred_at";
  return null;
}

/** The repeated confirmation agrees with the sale: same amount (when it brings one) and the same currency. */
const consistent = (event: PurchaseEvent, sale: LockedSale) =>
  (event.amount === null || (sale.amount !== null && Number(event.amount) === Number(sale.amount))) && (event.currency ?? DOMAIN_CURRENCY) === (sale.currency ?? DOMAIN_CURRENCY);

async function storedEvent(tx: Tx, key: string): Promise<{ outcome: PurchaseOutcome; reviewReason: string | null } | undefined> {
  const [row] = await tx
    .select({
      id: integrationEvents.id,
      contact: integrationEvents.contactId,
      sale: integrationEvents.saleId,
      opportunity: integrationEvents.opportunityId,
      payload: integrationEvents.payloadMinimized,
      reviewReason: integrationEvents.reviewReason,
    })
    .from(integrationEvents)
    .where(and(eq(integrationEvents.source, "purchase"), eq(integrationEvents.idempotencyKey, key)));
  if (!row?.contact || !row.sale) return undefined;
  return {
    outcome: { status: "duplicate", event: row.id, contact: row.contact, sale: row.sale, opportunity: row.opportunity, attribution: row.payload.attribution as Attribution },
    reviewReason: row.reviewReason,
  };
}

/** The sale as it is now (it may have been resolved by an admin after the event): attribution derived from the rows. */
async function currentOutcome(tx: Tx, sale: LockedSale, event: string): Promise<PurchaseOutcome> {
  const base = { status: "duplicate" as const, event, contact: sale.contactId, sale: sale.id };
  if (sale.status !== "confirmed") return { ...base, opportunity: null, attribution: sale.status === "pending_review" ? "pending_review" : "none" };
  const [attr] = await tx.select({ opportunity: attributions.opportunityId }).from(attributions).where(eq(attributions.saleId, sale.id));
  if (!attr) return { ...base, opportunity: null, attribution: "none" };
  // DC-13: the sale won the opportunity exactly when attribute() recorded the stage change for it.
  const [won] = await tx
    .select({ id: activities.id })
    .from(activities)
    .where(and(eq(activities.opportunityId, attr.opportunity), eq(activities.type, "stage_changed"), sql`${activities.metadata}->>'sale_id' = ${sale.id}`));
  return { ...base, opportunity: attr.opportunity, attribution: won ? "won" : "closed_kept" };
}

/** The event that answers for a resolved sale: its confirmation from the source if any, else its latest event. */
async function answeringEvent(tx: Tx, event: PurchaseEvent, sale: LockedSale): Promise<string> {
  const confirmed = await storedEvent(tx, purchaseIdempotencyKey({ saleId: event.saleId, status: "confirmed" }));
  if (confirmed) return confirmed.outcome.event;
  const [latest] = await tx
    .select({ id: integrationEvents.id })
    .from(integrationEvents)
    .where(and(eq(integrationEvents.source, "purchase"), eq(integrationEvents.saleId, sale.id)))
    .orderBy(desc(integrationEvents.receivedAt), desc(integrationEvents.id))
    .limit(1);
  return latest.id; // every sale was created by a delivery, so it has at least one event
}

/**
 * A repeated key returns the first delivery's ids. A preliminary delivery never degrades a resolved sale (D-007-4). A
 * repeated confirmation with another amount or currency keeps the first version and flags the event (D-007-5). The
 * one exception to «repeated key = duplicate»: a confirmation registered without effective date (still pending_review
 * for missing_occurred_at) that now brings a valid date is repaired on the same sale and the same event (D-014-12).
 */
async function alreadySeen(tx: Tx, event: PurchaseEvent, sale: LockedSale | undefined): Promise<PurchaseOutcome | undefined> {
  if (event.status === "pending_review") {
    if (sale && sale.status !== "pending_review") return currentOutcome(tx, sale, await answeringEvent(tx, event, sale));
    return (await storedEvent(tx, purchaseIdempotencyKey(event)))?.outcome;
  }
  const seen = await storedEvent(tx, purchaseIdempotencyKey(event));
  if (!seen || !sale) return undefined;
  if (sale.status === "pending_review") return repairOrRepeat(tx, event, sale, seen);
  if (sale.status === "rejected" || consistent(event, sale)) return currentOutcome(tx, sale, seen.outcome.event);
  if (seen.reviewReason === null) {
    await tx.update(integrationEvents).set({ status: "needs_review", reviewReason: "amount_mismatch" }).where(eq(integrationEvents.id, seen.outcome.event));
  }
  return { ...seen.outcome, status: "needs_review" };
}

async function sameAccount(tx: Tx, contactId: string, externalAccountId: string): Promise<boolean> {
  const [row] = await tx.select({ externalAccountId: contacts.externalAccountId }).from(contacts).where(eq(contacts.id, contactId)).for("update");
  return row?.externalAccountId === externalAccountId;
}

/** D-014-12: only a sale pending for missing_occurred_at alone, with the same amount, MXN and account, gets the date. */
async function repairOrRepeat(tx: Tx, event: PurchaseEvent, sale: LockedSale, seen: { outcome: PurchaseOutcome; reviewReason: string | null }): Promise<PurchaseOutcome> {
  const repairable =
    seen.reviewReason === "missing_occurred_at" &&
    sale.occurredAt === null &&
    event.occurredAt !== null &&
    sale.amount !== null &&
    sale.currency === DOMAIN_CURRENCY &&
    consistent(event, sale) &&
    (await sameAccount(tx, sale.contactId, event.externalAccountId));
  if (!repairable) {
    const differs = (event.occurredAt !== null && sale.occurredAt === null) || !consistent(event, sale);
    return { ...seen.outcome, status: differs ? "needs_review" : "duplicate" };
  }
  const repaired = await tx
    .update(sales)
    .set({ status: "confirmed", occurredAt: new Date(event.occurredAt!), updatedAt: new Date() })
    .where(and(eq(sales.id, sale.id), eq(sales.status, "pending_review"), isNull(sales.occurredAt)))
    .returning({ id: sales.id });
  if (repaired.length !== 1) return { ...seen.outcome, status: "duplicate" };
  const result = await attribute(tx, sale.contactId, sale.id, event.occurredAt!, { eventId: seen.outcome.event });
  await tx
    .update(integrationEvents)
    .set({
      status: "processed",
      reviewReason: null,
      opportunityId: result.opportunity,
      payloadMinimized: { ...minimizePurchaseEvent(event, result.attribution), repaired: { from: "missing_occurred_at", at: new Date().toISOString() } },
      processedAt: new Date(),
    })
    .where(eq(integrationEvents.id, seen.outcome.event));
  return { status: "processed", event: seen.outcome.event, contact: sale.contactId, sale: sale.id, ...result };
}

/** Who triggered an attribution: a webhook event, or the admin who confirmed the sale (D-014-08). */
export type AttributionSource = { eventId: string } | { reviewedBy: string };

/**
 * DC-12: the contact's opportunities created before the effective date without an attributed purchase; open first, then
 * the most recent created_at, then the lowest id. DC-13: an open one becomes ganada with won_at = the purchase date; a
 * closed one keeps its stage and dates. Without an eligible opportunity nothing is written and none is created.
 */
export async function attribute(tx: Tx, contactId: string, saleId: string, occurredAt: string, by: AttributionSource): Promise<{ opportunity: string | null; attribution: Attribution }> {
  const [chosen] = await tx
    .select({ id: opportunities.id, stage: opportunities.stage, version: opportunities.version })
    .from(opportunities)
    .where(
      and(
        eq(opportunities.contactId, contactId),
        sql`${opportunities.createdAt} < ${occurredAt}::timestamptz`,
        sql`not exists (select 1 from ${attributions} where ${attributions.opportunityId} = ${opportunities.id})`,
      ),
    )
    .orderBy(desc(sql`${opportunities.stage} in (${OPEN_STAGE_LIST})`), desc(opportunities.createdAt), asc(opportunities.id))
    .limit(1)
    .for("update");
  if (!chosen) return { opportunity: null, attribution: "none" };

  const actor = "reviewedBy" in by ? by.reviewedBy : null;
  const origin: Record<string, string> = "eventId" in by ? { event_id: by.eventId } : { source: "review" };
  await tx.insert(attributions).values({ saleId, opportunityId: chosen.id });
  await tx.insert(activities).values({ opportunityId: chosen.id, kind: "system", type: "purchase_attributed", metadata: { sale_id: saleId, ...origin, occurred_at: occurredAt }, createdBy: actor });
  if (!(OPEN_STAGES as readonly string[]).includes(chosen.stage)) return { opportunity: chosen.id, attribution: "closed_kept" };
  await tx
    .update(opportunities)
    .set({ stage: "ganada", wonAt: sql`${occurredAt}::timestamptz`, nextContactAt: null, version: chosen.version + 1, updatedAt: sql`now()` })
    .where(eq(opportunities.id, chosen.id));
  await tx.insert(activities).values({ opportunityId: chosen.id, kind: "system", type: "stage_changed", metadata: { from: chosen.stage, to: "ganada", sale_id: saleId }, createdBy: actor });
  return { opportunity: chosen.id, attribution: "won" };
}

async function attempt(db: Db, event: PurchaseEvent, payloadSha256: string): Promise<PurchaseOutcome> {
  const key = purchaseIdempotencyKey(event);
  return db.transaction(async (tx): Promise<PurchaseOutcome> => {
    // The transaction identity first: every delivery of one sale serializes here, including the date repair.
    let existing = await lockSale(tx, event.saleId);
    const seen = await alreadySeen(tx, event, existing);
    if (seen) return seen;
    // A sale already confirmed by an admin: a consistent confirmation from the source is a duplicate without a row.
    if (existing?.status === "confirmed" && consistent(event, existing)) return currentOutcome(tx, existing, await answeringEvent(tx, event, existing));

    // A concurrent delivery of the same key waits here on the unique index and then sees the committed row.
    const [inserted] = await tx
      .insert(integrationEvents)
      .values({ source: "purchase", idempotencyKey: key, externalEventId: event.eventId, schemaVersion: event.schemaVersion, status: "processed", payloadMinimized: minimizePurchaseEvent(event, "none"), payloadSha256 })
      .onConflictDoNothing({ target: [integrationEvents.source, integrationEvents.idempotencyKey] })
      .returning({ id: integrationEvents.id });
    if (!inserted) {
      existing = await lockSale(tx, event.saleId);
      const again = await alreadySeen(tx, event, existing);
      if (again) return again;
      throw new Error("purchase: idempotency row without effects");
    }
    const record = (outcome: Omit<PurchaseOutcome, "event">, reviewReason: string | null) =>
      tx
        .update(integrationEvents)
        .set({ contactId: outcome.contact, saleId: outcome.sale, opportunityId: outcome.opportunity, status: outcome.status === "needs_review" ? "needs_review" : "processed", reviewReason, payloadMinimized: minimizePurchaseEvent(event, outcome.attribution), processedAt: new Date() })
        .where(eq(integrationEvents.id, inserted.id))
        .then(() => ({ ...outcome, event: inserted.id }));

    // A resolved sale is never changed by the source: rejected is terminal (D-014-18) and a confirmed one keeps its
    // first version (D-007-5); the delivery is kept for review.
    if (existing && existing.status !== "pending_review") {
      const current = await currentOutcome(tx, existing, inserted.id);
      return record({ ...current, status: "needs_review" }, existing.status === "rejected" ? "sale_rejected" : "amount_mismatch");
    }

    const resolved = await resolveAccountContact(tx, { externalAccountId: event.externalAccountId, email: event.email, phone: null, name: null, company: null, source: "purchase" });
    // An existing sale (preliminary delivery) keeps its contact; a different resolution is a conflict.
    const contactId = existing?.contactId ?? resolved.id;
    const conflict = resolved.conflict || contactId !== resolved.id;
    await tx.select({ id: contacts.id }).from(contacts).where(eq(contacts.id, contactId)).for("update");

    // A preliminary delivery only fills what the sale does not have yet; a confirmation brings the source's values.
    const preliminary = event.status === "pending_review";
    const amount = preliminary ? (existing?.amount ?? event.amount) : (event.amount ?? existing?.amount ?? null);
    const occurredAt = preliminary ? (existing?.occurredAt?.toISOString() ?? event.occurredAt) : (event.occurredAt ?? existing?.occurredAt?.toISOString() ?? null);
    const declared = preliminary ? (existing?.currency ?? event.currency) : (event.currency ?? (event.amount === null ? (existing?.currency ?? null) : null));
    const currency = declared ?? (amount ? DOMAIN_CURRENCY : null);
    const incomplete = preliminary ? null : incompleteReason(amount, declared ?? DOMAIN_CURRENCY, occurredAt);
    const status = preliminary || incomplete ? "pending_review" : "confirmed";
    const values = {
      status,
      amount,
      currency,
      occurredAt: occurredAt ? new Date(occurredAt) : null,
      isAutocharge: event.isAutocharge ?? existing?.isAutocharge ?? null,
      category: event.category ?? existing?.category ?? null,
    } as const;

    let saleId: string;
    if (!existing) {
      const [row] = await tx
        .insert(sales)
        .values({ contactId, externalSaleId: event.saleId, ...values })
        .returning({ id: sales.id });
      saleId = row.id;
    } else {
      saleId = existing.id;
      await tx
        .update(sales)
        .set({ ...values, updatedAt: new Date() })
        .where(and(eq(sales.id, saleId), eq(sales.status, "pending_review")));
    }

    const base = { contact: contactId, sale: saleId };
    if (status === "pending_review") {
      const reviewReason = preliminary ? null : conflict ? "identity_conflict" : incomplete;
      return record({ ...base, status: reviewReason ? "needs_review" : "processed", opportunity: null, attribution: "pending_review" }, reviewReason);
    }
    if (conflict) return record({ ...base, status: "needs_review", opportunity: null, attribution: "none" }, "identity_conflict");
    const result = await attribute(tx, contactId, saleId, occurredAt!, { eventId: inserted.id });
    return record({ ...base, status: "processed", ...result }, null);
  });
}

/** D-014-11: success=false is acknowledged once, with a minimal technical row and no contact, sale or activity. */
async function ignoreUnsuccessful(db: Db, event: PurchaseEvent, payloadSha256: string): Promise<IgnoredPurchase> {
  await db
    .insert(integrationEvents)
    .values({
      source: "purchase",
      idempotencyKey: unsuccessfulPurchaseKey(event),
      externalEventId: event.eventId,
      schemaVersion: event.schemaVersion,
      status: "processed",
      payloadMinimized: { sale_id: event.saleId, status: event.status, success: false, is_autocharge: event.isAutocharge },
      payloadSha256,
      processedAt: new Date(),
    })
    .onConflictDoNothing({ target: [integrationEvents.source, integrationEvents.idempotencyKey] });
  return { status: "ignored", reason: "unsuccessful" };
}

export async function processPurchaseEvent(db: Db, event: PurchaseEvent, payloadSha256: string): Promise<PurchaseResult> {
  // D-014-10/16: a sandbox purchase is answered before resolving identity and leaves no row at all.
  if (event.sandbox === true) return { status: "ignored", reason: "sandbox" };
  if (event.success === false) return ignoreUnsuccessful(db, event, payloadSha256);
  try {
    return await attempt(db, event, payloadSha256);
  } catch (err) {
    // Lost a race on the sale, the account or an identifier: the retry sees the winner's committed rows.
    if (isUniqueViolation(err)) return attempt(db, event, payloadSha256);
    throw err;
  }
}
