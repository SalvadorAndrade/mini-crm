// Read-only view of integration events for admins (Sprint 012, R-16): `needs_review` events and the latest rejected or
// failed deliveries. No payloads, keys or hashes leave the database; nothing here resolves or reprocesses an event.
import { count, desc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { contacts, integrationEvents, integrationFailures } from "@/db/schema";

export const REVIEW_LIMIT = 100;
export const FAILURE_LIMIT = 50;

export type ReviewEventRow = {
  id: string;
  source: "crisp" | "signup" | "purchase";
  receivedAt: Date;
  reviewReason: string | null;
  contactId: string | null;
  contactName: string | null;
  opportunityId: string | null;
  saleId: string | null;
};

export type FailureRow = { id: string; source: "crisp" | "signup" | "purchase"; httpStatus: number; errorCode: string; at: Date };

export const REVIEW_REASON_LABELS: Record<string, string> = {
  identity_conflict: "Conflicto de identidad",
  missing_occurred_at: "Compra sin fecha efectiva",
  amount_mismatch: "Reenvío con datos distintos",
  missing_amount: "Compra sin importe",
  unsupported_currency: "Moneda distinta de MXN",
  sale_rejected: "Confirmación de una compra rechazada",
};

export const SOURCE_LABELS = { crisp: "Crisp", signup: "Signup", purchase: "Compra" } as const;

export async function reviewEvents(db: Db): Promise<{ total: number; rows: ReviewEventRow[] }> {
  const needsReview = eq(integrationEvents.status, "needs_review");
  const [[{ total }], rows] = await Promise.all([
    db.select({ total: count() }).from(integrationEvents).where(needsReview),
    db
      .select({
        id: integrationEvents.id,
        source: integrationEvents.source,
        receivedAt: integrationEvents.receivedAt,
        reviewReason: integrationEvents.reviewReason,
        contactId: integrationEvents.contactId,
        contactName: contacts.displayName,
        opportunityId: integrationEvents.opportunityId,
        saleId: integrationEvents.saleId,
      })
      .from(integrationEvents)
      .leftJoin(contacts, eq(contacts.id, integrationEvents.contactId))
      .where(needsReview)
      .orderBy(desc(integrationEvents.receivedAt), desc(integrationEvents.id))
      .limit(REVIEW_LIMIT),
  ]);
  return { total, rows };
}

export async function recentFailures(db: Db): Promise<FailureRow[]> {
  return db
    .select({
      id: integrationFailures.id,
      source: integrationFailures.source,
      httpStatus: integrationFailures.httpStatus,
      errorCode: integrationFailures.errorCode,
      at: integrationFailures.at,
    })
    .from(integrationFailures)
    .orderBy(desc(integrationFailures.at), desc(integrationFailures.id))
    .limit(FAILURE_LIMIT);
}
