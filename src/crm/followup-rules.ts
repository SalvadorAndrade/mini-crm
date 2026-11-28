// Temporal classification of opportunities (sprint-004.md §5.3; R-04, R-05, R-17; D-004-1, D-004-13). SQL is the only
// source: the follow-up lists, their counters, the Kanban cards and the detail page all use these predicates with one
// reference instant per page, taken from PostgreSQL. No TypeScript copy of the rules exists.
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { opportunities, OPEN_STAGE_LIST } from "@/db/schema";

/** Instant of reference as UTC text with microseconds (a JavaScript Date would drop them). */
export type Instant = string;

export const ABANDON_AFTER = sql.raw("interval '336 hours'"); // 14 × 24 h exactly, never '14 days' (D-004-1)

/** One `now()` per page: every list, counter and badge of a response is computed at the same instant. */
export async function referenceInstant(db: Db): Promise<Instant> {
  const [row] = await db.execute<{ now: string }>(sql`select to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as now`);
  return row.now;
}

const at = (now: Instant) => sql`${now}::timestamptz`;
/** Literal open stages, so that the partial indexes of §5.4 apply (a bound parameter would not prove the predicate). */
export const isOpen = sql`${opportunities.stage} in (${OPEN_STAGE_LIST})`;
const reference = sql`coalesce(${opportunities.lastFollowupAt}, ${opportunities.createdAt})`;

export const FOLLOWUP_VIEWS = ["vencidas", "abandonadas", "pendientes", "sin-programar"] as const;
export type FollowupView = (typeof FOLLOWUP_VIEWS)[number];

export function isFollowupView(value: unknown): value is FollowupView {
  return typeof value === "string" && (FOLLOWUP_VIEWS as readonly string[]).includes(value);
}

/** The rule of each list, open stages included. Abandoned is written against the indexed expression (sargable). */
export function viewCondition(view: FollowupView, now: Instant): SQL {
  if (view === "vencidas") return sql`${isOpen} and ${opportunities.nextContactAt} is not null and ${opportunities.nextContactAt} < ${at(now)}`;
  if (view === "pendientes") return sql`${isOpen} and ${opportunities.nextContactAt} is not null and ${opportunities.nextContactAt} >= ${at(now)}`;
  if (view === "sin-programar") return sql`${isOpen} and ${opportunities.nextContactAt} is null`;
  return sql`${isOpen} and ${reference} <= ${at(now)} - ${ABANDON_AFTER}`;
}

/** Order of each list by urgency (sprint-004.md §3.2), with id as tie-breaker. */
export function viewOrder(view: FollowupView): SQL {
  if (view === "abandonadas") return sql`${reference} asc, ${opportunities.id} asc`;
  if (view === "sin-programar") return sql`${opportunities.createdAt} asc, ${opportunities.id} asc`;
  return sql`${opportunities.nextContactAt} asc, ${opportunities.id} asc`;
}

/** Badges of one opportunity as boolean columns of the same query. */
export function flagColumns(now: Instant) {
  return {
    overdue: sql<boolean>`(${viewCondition("vencidas", now)})`.mapWith(Boolean),
    abandoned: sql<boolean>`(${viewCondition("abandonadas", now)})`.mapWith(Boolean),
    pending: sql<boolean>`(${viewCondition("pendientes", now)})`.mapWith(Boolean),
    unscheduled: sql<boolean>`(${viewCondition("sin-programar", now)})`.mapWith(Boolean),
  };
}

export type FollowupFlags = { overdue: boolean; abandoned: boolean; pending: boolean; unscheduled: boolean };
