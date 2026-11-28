// Follow-ups (sprint-004.md §5.2): manual activities, next contact date, closing as perdida and reopening, plus the
// lists of the Seguimientos page. Every write locks the row and compares `version` (D-004-6) and writes exactly one
// activity per action (D-004-5). "Now" is the transaction's now() (D-004-10), never the clock of the app server.
import { and, count, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { activities, attributions, contacts, opportunities, users } from "@/db/schema";
import { FOLLOWUP_VIEWS, flagColumns, viewCondition, viewOrder, type FollowupView, type Instant } from "./followup-rules";
import { bump, displayName, lockForEdit, ownerCondition, type OpportunityWriteResult, type OwnerFilter, type Tx } from "./opportunities";
import { isOpenStage, type ManualType } from "./rules";

export const NOT_FUTURE = "Elige una fecha y hora futuras.";
const iso = (d: Date | null) => (d ? d.toISOString() : null);

async function isFuture(tx: Tx, at: Date): Promise<boolean> {
  const [row] = await tx.execute<{ ok: boolean }>(sql`select ${at.toISOString()}::timestamptz > now() as ok`);
  return row.ok;
}

/** A perdida with an attributed purchase stays closed (AC-OPP-03, D-004-3; attributions arrive in sprint-007.md). */
export async function hasAttributedPurchase(tx: Tx, opportunityId: string): Promise<boolean> {
  const [row] = await tx.select({ id: attributions.saleId }).from(attributions).where(eq(attributions.opportunityId, opportunityId)).limit(1);
  return Boolean(row);
}

/** A manual activity is a follow-up (R-03): it sets last_followup_at to its own occurred_at; it may set the next date. */
export async function addActivity(
  db: Db,
  id: string,
  version: number,
  input: { type: ManualType; body: string; nextContactAt: Date | null },
  actorId: string,
): Promise<OpportunityWriteResult> {
  return db.transaction(async (tx): Promise<OpportunityWriteResult> => {
    const locked = await lockForEdit(tx, id, version);
    if (!locked.ok) return locked.result;
    if (!isOpenStage(locked.row.stage)) return { ok: false, kind: "closed" };
    if (input.nextContactAt && !(await isFuture(tx, input.nextContactAt))) return { ok: false, kind: "invalid", error: NOT_FUTURE };
    const dateChanged = input.nextContactAt !== null && iso(input.nextContactAt) !== iso(locked.row.nextContactAt);
    await tx
      .insert(activities)
      .values({
        opportunityId: id,
        kind: "manual",
        type: input.type,
        body: input.body,
        metadata: dateChanged ? { next_contact_from: iso(locked.row.nextContactAt), next_contact_to: iso(input.nextContactAt) } : {},
        createdBy: actorId,
      });
    // occurred_at defaults to now() of this transaction: the same instant, with its microseconds (AC-FUP-01).
    await tx
      .update(opportunities)
      .set({ lastFollowupAt: sql`now()`, ...(dateChanged ? { nextContactAt: input.nextContactAt } : {}), ...bump(version) })
      .where(eq(opportunities.id, id));
    return { ok: true, id };
  });
}

/** Sets or clears the next contact date without a follow-up: a system activity, last_followup_at untouched (Esp. §4). */
export async function setNextContact(db: Db, id: string, version: number, at: Date | null, actorId: string): Promise<OpportunityWriteResult> {
  return db.transaction(async (tx): Promise<OpportunityWriteResult> => {
    const locked = await lockForEdit(tx, id, version);
    if (!locked.ok) return locked.result;
    if (!isOpenStage(locked.row.stage)) return { ok: false, kind: "closed" };
    if (at && !(await isFuture(tx, at))) return { ok: false, kind: "invalid", error: NOT_FUTURE };
    const from = iso(locked.row.nextContactAt);
    if (from === iso(at)) return { ok: true, id };
    await tx.update(opportunities).set({ nextContactAt: at, ...bump(version) }).where(eq(opportunities.id, id));
    await tx.insert(activities).values({ opportunityId: id, kind: "system", type: "next_contact_changed", metadata: { from, to: iso(at) }, createdBy: actorId });
    return { ok: true, id };
  });
}

/** Open → perdida with a reason (R-02): lost_at = now(), the next date is cleared; the reason is kept in the history. */
export async function closeAsLost(db: Db, id: string, version: number, reason: string, actorId: string): Promise<OpportunityWriteResult> {
  return db.transaction(async (tx): Promise<OpportunityWriteResult> => {
    const locked = await lockForEdit(tx, id, version);
    if (!locked.ok) return locked.result;
    if (!isOpenStage(locked.row.stage)) return { ok: false, kind: "closed" };
    await tx
      .update(opportunities)
      .set({ stage: "perdida", lostReason: reason, lostAt: sql`now()`, nextContactAt: null, ...bump(version) })
      .where(eq(opportunities.id, id));
    await tx.insert(activities).values({ opportunityId: id, kind: "system", type: "closed_lost", body: reason, metadata: { from: locked.row.stage }, createdBy: actorId });
    return { ok: true, id };
  });
}

/** perdida → contactada with a note, unless a purchase is attributed (R-02, D-004-3). Not a follow-up (R-03). */
export async function reopen(db: Db, id: string, version: number, note: string, actorId: string): Promise<OpportunityWriteResult> {
  return db.transaction(async (tx): Promise<OpportunityWriteResult> => {
    const locked = await lockForEdit(tx, id, version);
    if (!locked.ok) return locked.result;
    if (locked.row.stage !== "perdida" || (await hasAttributedPurchase(tx, id))) return { ok: false, kind: "closed" };
    await tx.update(opportunities).set({ stage: "contactada", lostAt: null, lostReason: null, ...bump(version) }).where(eq(opportunities.id, id));
    await tx.insert(activities).values({ opportunityId: id, kind: "system", type: "reopened", body: note, metadata: { from: "perdida", to: "contactada" }, createdBy: actorId });
    return { ok: true, id };
  });
}

// ---- Seguimientos ---------------------------------------------------------------------------------------------------

export const FOLLOWUP_PAGE_SIZE = 50;

export type FollowupRow = {
  id: string;
  title: string;
  contactName: string;
  ownerName: string | null;
  nextContactAt: Date | null;
  lastFollowupAt: Date | null;
  createdAt: Date;
  overdue: boolean;
  abandoned: boolean;
  pending: boolean;
  unscheduled: boolean;
};

/** The four counters in one query, with the same instant and owner filter as the list. */
export async function followupCounts(db: Db, filter: OwnerFilter, viewerId: string, now: Instant): Promise<Record<FollowupView, number>> {
  const [row] = await db
    .select(Object.fromEntries(FOLLOWUP_VIEWS.map((v) => [v, sql<number>`count(*) filter (where ${viewCondition(v, now)})`.mapWith(Number)])))
    .from(opportunities)
    .where(ownerCondition(filter, viewerId));
  return row as Record<FollowupView, number>;
}

export async function followupList(
  db: Db,
  params: { view: FollowupView; filter: OwnerFilter; page: number },
  viewerId: string,
  now: Instant,
): Promise<{ rows: FollowupRow[]; total: number; page: number; pages: number }> {
  const where = and(viewCondition(params.view, now), ownerCondition(params.filter, viewerId));
  const [{ total }] = await db.select({ total: count() }).from(opportunities).where(where);
  const pages = Math.max(1, Math.ceil(total / FOLLOWUP_PAGE_SIZE));
  const page = Math.min(Math.max(1, Math.trunc(params.page) || 1), pages);
  const rows = await db
    .select({
      id: opportunities.id,
      title: opportunities.title,
      contactName: contacts.displayName,
      ownerName: displayName,
      nextContactAt: opportunities.nextContactAt,
      lastFollowupAt: opportunities.lastFollowupAt,
      createdAt: opportunities.createdAt,
      ...flagColumns(now),
    })
    .from(opportunities)
    .innerJoin(contacts, eq(contacts.id, opportunities.contactId))
    .leftJoin(users, eq(users.id, opportunities.ownerUserId))
    .where(where)
    .orderBy(viewOrder(params.view))
    .limit(FOLLOWUP_PAGE_SIZE)
    .offset((page - 1) * FOLLOWUP_PAGE_SIZE);
  return { rows, total, page, pages };
}
