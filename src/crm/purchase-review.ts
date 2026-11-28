// Read side of «Compras por validar» (Sprint 014, Tarea 4): the sales in pending_review with why they are there, and
// the latest resolutions. Admins only (the page enforces it). Resolving goes through sale-review.ts, never from here.
import { count, desc, eq, isNotNull, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { contacts, integrationEvents, sales, users } from "@/db/schema";
import { DOMAIN_CURRENCY } from "@/integrations/purchase-payload";

export const PENDING_LIMIT = 100;
export const RESOLVED_LIMIT = 10;

/** Why a sale waits for an admin; the data reasons reuse the codes of integration_events.review_reason. */
export type PendingReason = "source_review" | "missing_amount" | "unsupported_currency" | "missing_occurred_at";

export const PENDING_REASON_LABELS: Record<PendingReason, string> = {
  source_review: "Sospechosa o en revisión manual en el origen",
  missing_amount: "Compra sin importe",
  unsupported_currency: "Moneda distinta de MXN",
  missing_occurred_at: "Compra sin fecha efectiva",
};

export type PendingSaleRow = {
  id: string;
  externalSaleId: string;
  contactId: string;
  contactName: string;
  amount: string | null;
  currency: string | null;
  occurredAt: Date | null;
  receivedAt: Date;
  category: string | null;
  isAutocharge: boolean | null;
  reasons: PendingReason[];
};

export type ResolvedSaleRow = {
  id: string;
  contactId: string;
  contactName: string;
  status: "confirmed" | "rejected";
  amount: string | null;
  currency: string | null;
  reviewedAt: Date;
  reviewer: string;
  note: string | null;
};

/** The reasons of one pending sale: the source held it (its event key ends in :pending_review) and/or data is missing. */
export function pendingReasons(sale: { amount: string | null; currency: string | null; occurredAt: Date | null; heldBySource: boolean }): PendingReason[] {
  const reasons: PendingReason[] = [];
  if (sale.heldBySource) reasons.push("source_review");
  if (sale.amount === null) reasons.push("missing_amount");
  else if (sale.currency !== null && sale.currency !== DOMAIN_CURRENCY) reasons.push("unsupported_currency");
  if (sale.occurredAt === null) reasons.push("missing_occurred_at");
  return reasons.length ? reasons : ["source_review"];
}

export async function pendingSales(db: Db): Promise<{ total: number; rows: PendingSaleRow[] }> {
  const pending = eq(sales.status, "pending_review");
  const heldBySource = sql<boolean>`exists (select 1 from ${integrationEvents} e where e.sale_id = ${sales.id} and e.idempotency_key like '%:pending_review')`;
  const [[{ total }], rows] = await Promise.all([
    db.select({ total: count() }).from(sales).where(pending),
    db
      .select({
        id: sales.id,
        externalSaleId: sales.externalSaleId,
        contactId: sales.contactId,
        contactName: contacts.displayName,
        amount: sales.amount,
        currency: sales.currency,
        occurredAt: sales.occurredAt,
        receivedAt: sales.receivedAt,
        category: sales.category,
        isAutocharge: sales.isAutocharge,
        heldBySource,
      })
      .from(sales)
      .innerJoin(contacts, eq(contacts.id, sales.contactId))
      .where(pending)
      .orderBy(sales.receivedAt, sales.id) // oldest first: the longest waiting is reviewed first
      .limit(PENDING_LIMIT),
  ]);
  return { total, rows: rows.map(({ heldBySource: held, ...row }) => ({ ...row, reasons: pendingReasons({ ...row, heldBySource: held }) })) };
}

export async function recentlyResolved(db: Db): Promise<ResolvedSaleRow[]> {
  const rows = await db
    .select({
      id: sales.id,
      contactId: sales.contactId,
      contactName: contacts.displayName,
      status: sales.status,
      amount: sales.amount,
      currency: sales.currency,
      reviewedAt: sales.reviewedAt,
      reviewerName: users.name,
      reviewerEmail: users.email,
      note: sales.reviewNote,
    })
    .from(sales)
    .innerJoin(contacts, eq(contacts.id, sales.contactId))
    .leftJoin(users, eq(users.id, sales.reviewedBy))
    .where(isNotNull(sales.reviewedAt))
    .orderBy(desc(sales.reviewedAt), desc(sales.id))
    .limit(RESOLVED_LIMIT);
  return rows.map(({ reviewerName, reviewerEmail, ...row }) => ({
    ...row,
    status: row.status as "confirmed" | "rejected",
    reviewedAt: row.reviewedAt!,
    reviewer: reviewerName ?? reviewerEmail ?? "—",
  }));
}
