// Opportunities, their system activities and the Kanban queries (sprint-003.md §3.2.1, §5.3).
// Every edit locks the row and compares `version` (optimistic concurrency, AC-OPP-06); the activity is written in the
// same transaction (AC-OPP-02). Users move only between open stages (R-02, DC-13); closed opportunities accept no
// edits except reopening a perdida (Sprint 004, D-004-9).
import { and, asc, count, desc, eq, inArray, isNull, sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { activities, attributions, contacts, opportunities, sales, users } from "@/db/schema";
import { flagColumns, referenceInstant, type FollowupFlags, type Instant } from "./followup-rules";
import { isOpenStage, isUuid, OPEN_STAGES, type OpenStage } from "./rules";

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export type OpportunityWriteResult =
  | { ok: true; id: string }
  | { ok: false; kind: "invalid"; error: string }
  | { ok: false; kind: "conflict" }
  | { ok: false; kind: "closed" }
  | { ok: false; kind: "not_found" };

export const PAGE_SIZE = 50;
export const CONFLICT_MESSAGE = "Otra persona cambió esta oportunidad. Revisa los datos actuales e inténtalo de nuevo.";
const INACTIVE_OWNER = "Elige un usuario activo o «Sin asignar».";

export const displayName = sql<string | null>`coalesce(${users.name}, ${users.email})`;

/** Active users, the only valid owners (D-003-6). */
export async function listOwners(db: Db) {
  return db
    .select({ id: users.id, name: displayName })
    .from(users)
    .where(eq(users.active, true))
    .orderBy(asc(sql`lower(coalesce(${users.name}, ${users.email}))`));
}

async function isActiveUser(tx: Tx, id: string): Promise<boolean> {
  const [row] = await tx.select({ id: users.id }).from(users).where(and(eq(users.id, id), eq(users.active, true))).for("share");
  return Boolean(row);
}

export async function lockForEdit(tx: Tx, id: string, version: number) {
  const [row] = await tx
    .select({
      stage: opportunities.stage,
      ownerUserId: opportunities.ownerUserId,
      nextContactAt: opportunities.nextContactAt,
      version: opportunities.version,
    })
    .from(opportunities)
    .where(eq(opportunities.id, id))
    .for("update");
  if (!row) return { ok: false as const, result: { ok: false, kind: "not_found" } as const };
  if (row.version !== version) return { ok: false as const, result: { ok: false, kind: "conflict" } as const };
  return { ok: true as const, row };
}

export const bump = (version: number) => ({ version: version + 1, updatedAt: sql`now()` });

export async function createOpportunity(
  db: Db,
  input: { contactId: string; title: string; ownerUserId: string | null },
  actorId: string,
): Promise<OpportunityWriteResult> {
  return db.transaction(async (tx): Promise<OpportunityWriteResult> => {
    const [contact] = await tx.select({ id: contacts.id }).from(contacts).where(eq(contacts.id, input.contactId)).for("share");
    if (!contact) return { ok: false, kind: "not_found" };
    if (input.ownerUserId && !(await isActiveUser(tx, input.ownerUserId))) return { ok: false, kind: "invalid", error: INACTIVE_OWNER };
    // R-01: always the initial stage; source manual (Crisp arrives in Sprint 005).
    const [row] = await tx
      .insert(opportunities)
      .values({ contactId: input.contactId, title: input.title, ownerUserId: input.ownerUserId, createdBy: actorId })
      .returning({ id: opportunities.id });
    await tx.insert(activities).values({ opportunityId: row.id, kind: "system", type: "created", metadata: { source: "manual" }, createdBy: actorId });
    if (input.ownerUserId) {
      await tx.insert(activities).values({
        opportunityId: row.id,
        kind: "system",
        type: "owner_changed",
        metadata: { from_user_id: null, to_user_id: input.ownerUserId },
        createdBy: actorId,
      });
    }
    return { ok: true, id: row.id };
  });
}

export async function updateTitle(db: Db, id: string, version: number, title: string): Promise<OpportunityWriteResult> {
  return db.transaction(async (tx): Promise<OpportunityWriteResult> => {
    const locked = await lockForEdit(tx, id, version);
    if (!locked.ok) return locked.result;
    if (!isOpenStage(locked.row.stage)) return { ok: false, kind: "closed" };
    await tx.update(opportunities).set({ title, ...bump(version) }).where(eq(opportunities.id, id));
    return { ok: true, id };
  });
}

export async function moveStage(db: Db, id: string, version: number, stage: unknown, actorId: string): Promise<OpportunityWriteResult> {
  if (!isOpenStage(stage)) return { ok: false, kind: "invalid", error: "Elige una etapa abierta." };
  return db.transaction(async (tx): Promise<OpportunityWriteResult> => {
    const locked = await lockForEdit(tx, id, version);
    if (!locked.ok) return locked.result;
    const from = locked.row.stage;
    if (!isOpenStage(from)) return { ok: false, kind: "closed" };
    if (from === stage) return { ok: true, id };
    await tx.update(opportunities).set({ stage, ...bump(version) }).where(eq(opportunities.id, id));
    await tx.insert(activities).values({ opportunityId: id, kind: "system", type: "stage_changed", metadata: { from, to: stage }, createdBy: actorId });
    return { ok: true, id };
  });
}

export async function assignOwner(db: Db, id: string, version: number, ownerUserId: string | null, actorId: string): Promise<OpportunityWriteResult> {
  return db.transaction(async (tx): Promise<OpportunityWriteResult> => {
    const locked = await lockForEdit(tx, id, version);
    if (!locked.ok) return locked.result;
    if (!isOpenStage(locked.row.stage)) return { ok: false, kind: "closed" };
    const from = locked.row.ownerUserId;
    if (from === ownerUserId) return { ok: true, id };
    if (ownerUserId && !(await isActiveUser(tx, ownerUserId))) return { ok: false, kind: "invalid", error: INACTIVE_OWNER };
    await tx.update(opportunities).set({ ownerUserId, ...bump(version) }).where(eq(opportunities.id, id));
    await tx.insert(activities).values({
      opportunityId: id,
      kind: "system",
      type: "owner_changed",
      metadata: { from_user_id: from, to_user_id: ownerUserId },
      createdBy: actorId,
    });
    return { ok: true, id };
  });
}

export async function getOpportunity(db: Db, id: string) {
  const now = await referenceInstant(db);
  const [row] = await db
    .select({
      id: opportunities.id,
      title: opportunities.title,
      stage: opportunities.stage,
      source: opportunities.source,
      version: opportunities.version,
      ownerUserId: opportunities.ownerUserId,
      ownerName: displayName,
      contactId: opportunities.contactId,
      contactName: contacts.displayName,
      createdAt: opportunities.createdAt,
      nextContactAt: opportunities.nextContactAt,
      lastFollowupAt: opportunities.lastFollowupAt,
      lostReason: opportunities.lostReason,
      lostAt: opportunities.lostAt,
      wonAt: opportunities.wonAt,
      crispSessionId: opportunities.crispSessionId,
      crispWebsiteId: opportunities.crispWebsiteId,
      crispInsights: opportunities.crispInsights,
      ...flagColumns(now),
    })
    .from(opportunities)
    .innerJoin(contacts, eq(contacts.id, opportunities.contactId))
    .leftJoin(users, eq(users.id, opportunities.ownerUserId))
    .where(eq(opportunities.id, id));
  if (!row) return undefined;
  // DC-12: one attributed purchase at most (Sprint 009 shows it); a perdida with one cannot be reopened (AC-OPP-03).
  const [purchase] = await db
    .select({ externalSaleId: sales.externalSaleId, amount: sales.amount, currency: sales.currency, occurredAt: sales.occurredAt })
    .from(attributions)
    .innerJoin(sales, eq(sales.id, attributions.saleId))
    .where(eq(attributions.opportunityId, id));
  const history = await db
    .select({
      id: activities.id,
      kind: activities.kind,
      type: activities.type,
      body: activities.body,
      metadata: activities.metadata,
      occurredAt: activities.occurredAt,
      actorName: displayName,
    })
    .from(activities)
    .leftJoin(users, eq(users.id, activities.createdBy))
    .where(eq(activities.opportunityId, id))
    .orderBy(desc(activities.occurredAt), desc(activities.id));
  // Names of the users referenced by owner changes, resolved at display time (metadata stores ids only).
  const ids = [...new Set(history.flatMap((a) => [a.metadata.from_user_id, a.metadata.to_user_id]).filter((v): v is string => Boolean(v)))];
  const names = ids.length ? await db.select({ id: users.id, name: displayName }).from(users).where(inArray(users.id, ids)) : [];
  return { ...row, purchase: purchase ?? null, hasPurchase: Boolean(purchase), history, userNames: Object.fromEntries(names.map((n) => [n.id, n.name ?? ""])) as Record<string, string> };
}

export type WonCard = { id: string; title: string; contactName: string; ownerName: string | null; wonAt: Date | null; amount: string | null; currency: string | null };

/** Latest ganada opportunities with their attributed purchase, under the pipeline columns (Sprint 009, D-009-4). */
export async function recentWon(db: Db, filter: OwnerFilter, viewerId: string, limit = 10): Promise<WonCard[]> {
  return db
    .select({
      id: opportunities.id,
      title: opportunities.title,
      contactName: contacts.displayName,
      ownerName: displayName,
      wonAt: opportunities.wonAt,
      amount: sales.amount,
      currency: sales.currency,
    })
    .from(opportunities)
    .innerJoin(contacts, eq(contacts.id, opportunities.contactId))
    .leftJoin(users, eq(users.id, opportunities.ownerUserId))
    .leftJoin(attributions, eq(attributions.opportunityId, opportunities.id))
    .leftJoin(sales, eq(sales.id, attributions.saleId))
    .where(and(eq(opportunities.stage, "ganada"), ownerCondition(filter, viewerId)))
    .orderBy(sql`${opportunities.wonAt} desc nulls last`, desc(opportunities.id))
    .limit(limit);
}

// ---- Kanban -------------------------------------------------------------------------------------------------------

export type OwnerFilter = { kind: "all" } | { kind: "me" } | { kind: "none" } | { kind: "user"; id: string };

export function parseOwnerFilter(raw: unknown): OwnerFilter {
  if (raw === "yo") return { kind: "me" };
  if (raw === "sin") return { kind: "none" };
  if (typeof raw === "string" && /^[A-Za-z0-9-]{1,64}$/.test(raw)) return { kind: "user", id: raw };
  return { kind: "all" };
}

export function ownerFilterParam(filter: OwnerFilter): string | undefined {
  return filter.kind === "me" ? "yo" : filter.kind === "none" ? "sin" : filter.kind === "user" ? filter.id : undefined;
}

export function ownerCondition(filter: OwnerFilter, viewerId: string): SQL | undefined {
  if (filter.kind === "me") return eq(opportunities.ownerUserId, viewerId);
  if (filter.kind === "none") return isNull(opportunities.ownerUserId);
  if (filter.kind === "user") return eq(opportunities.ownerUserId, filter.id);
  return undefined;
}

export type Card = {
  id: string;
  title: string;
  stage: OpenStage;
  version: number;
  contactName: string;
  ownerName: string | null;
  source: "manual" | "crisp";
  nextContactAt: Date | null;
} & Pick<FollowupFlags, "overdue" | "abandoned">;
export type ColumnPage = { cards: Card[]; nextCursor: string | null; total: number };

// The cursor keeps PostgreSQL's microseconds: a JavaScript Date would truncate them and skip or repeat rows.
const CURSOR_TS = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})\.\d{6}Z$/;
const cursorTs = sql<string>`to_char(${opportunities.updatedAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

/** Checks the calendar and clock fields as integers (no Date), so an impossible value never reaches PostgreSQL. */
function isValidCursorTs(ts: string): boolean {
  const m = CURSOR_TS.exec(ts);
  if (!m) return false;
  const [year, month, day, hour, minute, second] = m.slice(1).map(Number);
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return year >= 1 && days !== undefined && day >= 1 && day <= days && hour <= 23 && minute <= 59 && second <= 59;
}

export function encodeCursor(ts: string, id: string): string {
  return Buffer.from(`${ts}|${id}`).toString("base64url");
}

export function decodeCursor(cursor: unknown): { ts: string; id: string } | null {
  if (typeof cursor !== "string" || cursor.length > 200) return null;
  const [ts, id, extra] = Buffer.from(cursor, "base64url").toString("utf8").split("|");
  if (extra !== undefined || !isValidCursorTs(ts ?? "") || !isUuid(id)) return null;
  return { ts, id };
}

async function stageTotals(db: Db, filter: OwnerFilter, viewerId: string): Promise<Record<OpenStage, number>> {
  const rows = await db
    .select({ stage: opportunities.stage, total: count() })
    .from(opportunities)
    .where(and(inArray(opportunities.stage, [...OPEN_STAGES]), ownerCondition(filter, viewerId)))
    .groupBy(opportunities.stage);
  const totals = { nueva: 0, contactada: 0, en_negociacion: 0 };
  for (const r of rows) if (isOpenStage(r.stage)) totals[r.stage] = r.total;
  return totals;
}

async function columnPage(db: Db, stage: OpenStage, filter: OwnerFilter, viewerId: string, after: { ts: string; id: string } | null, now: Instant) {
  const { overdue, abandoned } = flagColumns(now);
  const rows = await db
    .select({
      id: opportunities.id,
      title: opportunities.title,
      stage: opportunities.stage,
      version: opportunities.version,
      source: opportunities.source,
      contactName: contacts.displayName,
      ownerName: displayName,
      nextContactAt: opportunities.nextContactAt,
      overdue,
      abandoned,
      cursorTs,
    })
    .from(opportunities)
    .innerJoin(contacts, eq(contacts.id, opportunities.contactId))
    .leftJoin(users, eq(users.id, opportunities.ownerUserId))
    .where(
      and(
        eq(opportunities.stage, stage),
        ownerCondition(filter, viewerId),
        after ? sql`(${opportunities.updatedAt}, ${opportunities.id}) < (${after.ts}::timestamptz, ${after.id}::uuid)` : undefined,
      ),
    )
    .orderBy(desc(opportunities.updatedAt), desc(opportunities.id))
    .limit(PAGE_SIZE + 1);
  const page = rows.slice(0, PAGE_SIZE);
  const last = page.at(-1);
  return {
    cards: page.map((r): Card => ({
      id: r.id,
      title: r.title,
      stage,
      version: r.version,
      contactName: r.contactName,
      ownerName: r.ownerName,
      source: r.source,
      nextContactAt: r.nextContactAt,
      overdue: r.overdue,
      abandoned: r.abandoned,
    })),
    nextCursor: rows.length > PAGE_SIZE && last ? encodeCursor(last.cursorTs, last.id) : null,
  };
}

/** First page of every open column plus the real totals, with the owner filter applied in PostgreSQL. */
export async function pipelineBoard(db: Db, filter: OwnerFilter, viewerId: string): Promise<Record<OpenStage, ColumnPage>> {
  const [totals, now] = await Promise.all([stageTotals(db, filter, viewerId), referenceInstant(db)]);
  const pages = await Promise.all(OPEN_STAGES.map((stage) => columnPage(db, stage, filter, viewerId, null, now)));
  return Object.fromEntries(OPEN_STAGES.map((stage, i) => [stage, { ...pages[i], total: totals[stage] }])) as Record<OpenStage, ColumnPage>;
}

/** Next page of one column (keyset); the total is recomputed so the counter stays accurate. */
export async function loadColumnPage(
  db: Db,
  params: { stage: unknown; filter: OwnerFilter; cursor: unknown },
  viewerId: string,
): Promise<{ ok: true; page: ColumnPage } | { ok: false }> {
  const after = decodeCursor(params.cursor);
  if (!isOpenStage(params.stage) || !after) return { ok: false };
  const page = await columnPage(db, params.stage, params.filter, viewerId, after, await referenceInstant(db));
  const totals = await stageTotals(db, params.filter, viewerId);
  return { ok: true, page: { ...page, total: totals[params.stage] } };
}
