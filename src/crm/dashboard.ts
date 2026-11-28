// Dashboard indicators (sprint-011.md §2–§5; Esp. §9). Every aggregate is computed in PostgreSQL — five statements per
// page, one reference instant — never by loading rows into JavaScript. Two cohorts that are never mixed: opportunities
// created in the period (conversion) and confirmed purchases dated in the period (sales, times, follow-ups). Purchases
// pending review are a separate count, outside both.
import { sql, type SQL } from "drizzle-orm";
import type { Db } from "@/db/client";
import { opportunities } from "@/db/schema";
import { isOpen, viewCondition, type Instant } from "./followup-rules";

export const PERIODS = ["7d", "30d", "mes", "todo"] as const;
export type Period = (typeof PERIODS)[number];
export const DEFAULT_PERIOD: Period = "30d";

export function parsePeriod(raw: unknown): Period {
  return typeof raw === "string" && (PERIODS as readonly string[]).includes(raw) ? (raw as Period) : DEFAULT_PERIOD;
}

const ZONE = sql.raw("'America/Mexico_City'");
const DAYS_BACK: Record<Exclude<Period, "mes" | "todo">, SQL> = { "7d": sql.raw("interval '6 days'"), "30d": sql.raw("interval '29 days'") };

/** Start of the period at midnight in Mexico City (S-4), or null for «todo». The end is always the reference instant. */
export function periodStart(period: Period, now: Instant): SQL | null {
  if (period === "todo") return null;
  const local = sql`(${now}::timestamptz at time zone ${ZONE})`;
  const day = period === "mes" ? sql`date_trunc('month', ${local})` : sql`(date_trunc('day', ${local}) - ${DAYS_BACK[period]})`;
  return sql`(${day} at time zone ${ZONE})`;
}

const within = (column: SQL, start: SQL | null, now: Instant) =>
  start ? sql`${column} >= ${start} and ${column} <= ${now}::timestamptz` : sql`${column} <= ${now}::timestamptz`;

export type Cohort = { periodStart: Date | null; generated: number; crisp: number; manual: number; converted: number; won: number; lostWithPurchase: number };
/** «total» = the three classes together, per currency. */
export type SaleClass = "atribuida" | "sin_atribucion" | "no_atribuible" | "total";
export type SalesRow = { class: SaleClass; currency: string; count: number; total: string };
export type Times = { purchases: number; daysMedian: number | null; daysAverage: number | null; followupsMedian: number | null; followupsAverage: number | null };
export type Operation = { vencidas: number; abandonadas: number; pendientes: number; sinResponsable: number };
export type Dashboard = { period: Period; cohort: Cohort; sales: SalesRow[]; pendingPurchases: number; times: Times; operation: Operation };

/** Opportunity cohort: created in the period; converted = with an attribution (confirmed purchase, R-09), once each. */
async function cohort(db: Db, start: SQL | null, now: Instant): Promise<Cohort> {
  const [row] = await db.execute<{ period_start: Date | null; generated: number; crisp: number; converted: number; won: number; lost: number }>(sql`
    select ${start ?? sql`null`}::timestamptz as period_start,
      count(*)::int as generated,
      count(*) filter (where o.source = 'crisp')::int as crisp,
      count(a.sale_id)::int as converted,
      count(a.sale_id) filter (where o.stage = 'ganada')::int as won,
      count(a.sale_id) filter (where o.stage = 'perdida')::int as lost
    from opportunities o
    left join attributions a on a.opportunity_id = o.id
    where ${within(sql`o.created_at`, start, now)}`);
  return {
    periodStart: row.period_start ? new Date(row.period_start) : null,
    generated: row.generated,
    crisp: row.crisp,
    manual: row.generated - row.crisp,
    converted: row.converted,
    won: row.won,
    lostWithPurchase: row.lost,
  };
}

/**
 * Purchase cohort by class and currency (DC-16, S-8). Confirmed and dated in the period: attributed, attributable
 * without attribution (an earlier opportunity exists) or not attributable. pending_review and rejected sales never
 * count. Totals stay per currency and as exact decimal text.
 */
async function sales(db: Db, start: SQL | null, now: Instant): Promise<SalesRow[]> {
  const rows = await db.execute<{ class: SaleClass; currency: string; count: number; total: string }>(sql`
    with classified as (
      select s.currency, s.amount,
        case
          when a.sale_id is not null then 'atribuida'
          when exists (select 1 from opportunities o where o.contact_id = s.contact_id and o.created_at < s.occurred_at) then 'sin_atribucion'
          else 'no_atribuible'
        end as class
      from sales s
      left join attributions a on a.sale_id = s.id
      where s.status = 'confirmed' and s.occurred_at is not null and ${within(sql`s.occurred_at`, start, now)}
    )
    select class, currency, count(*)::int as count, sum(amount)::text as total from classified group by class, currency
    union all
    select 'total', currency, count(*)::int, sum(amount)::text from classified group by currency
    order by class, currency`);
  return rows.map((r) => ({ class: r.class, currency: r.currency, count: r.count, total: r.total }));
}

/**
 * AC-DSH-04 since Sprint 014: a purchase without effective date (or held by the source) is a pending_review sale, never
 * a confirmed one. Current backlog, without period, the same set that «Compras por validar» lists.
 */
async function pendingPurchases(db: Db): Promise<number> {
  const [row] = await db.execute<{ n: number }>(sql`select count(*)::int as n from sales where status = 'pending_review'`);
  return row.n;
}

/** Per attributed purchase of the period: days since the contact's first registered opportunity (S-3) and the manual
 * activities of the attributed opportunity before the purchase. Median and average in one statement. */
async function times(db: Db, start: SQL | null, now: Instant): Promise<Times> {
  const [row] = await db.execute<{ n: number; dmed: number | null; davg: number | null; fmed: number | null; favg: number | null }>(sql`
    select count(*)::int as n,
      percentile_cont(0.5) within group (order by days) as dmed, avg(days) as davg,
      percentile_cont(0.5) within group (order by followups) as fmed, avg(followups) as favg
    from (
      select
        extract(epoch from s.occurred_at - (select min(o.created_at) from opportunities o where o.contact_id = s.contact_id))::float8 / 86400 as days,
        (select count(*) from activities ac where ac.opportunity_id = a.opportunity_id and ac.kind = 'manual' and ac.occurred_at < s.occurred_at)::float8 as followups
      from sales s
      join attributions a on a.sale_id = s.id
      where s.status = 'confirmed' and ${within(sql`s.occurred_at`, start, now)}
    ) per_purchase`);
  const num = (v: number | string | null) => (v === null ? null : Number(v));
  return { purchases: row.n, daysMedian: num(row.dmed), daysAverage: num(row.davg), followupsMedian: num(row.fmed), followupsAverage: num(row.favg) };
}

/** Current follow-up state with the Sprint 004 rules (S-9) and open opportunities without owner (S-1). */
async function operation(db: Db, now: Instant): Promise<Operation> {
  const [row] = await db
    .select({
      vencidas: sql<number>`count(*) filter (where ${viewCondition("vencidas", now)})`.mapWith(Number),
      abandonadas: sql<number>`count(*) filter (where ${viewCondition("abandonadas", now)})`.mapWith(Number),
      pendientes: sql<number>`count(*) filter (where ${viewCondition("pendientes", now)})`.mapWith(Number),
      sinResponsable: sql<number>`count(*) filter (where ${isOpen} and ${opportunities.ownerUserId} is null)`.mapWith(Number),
    })
    .from(opportunities);
  return row;
}

export async function getDashboard(db: Db, period: Period, now: Instant): Promise<Dashboard> {
  const start = periodStart(period, now);
  const [c, s, p, t, o] = await Promise.all([cohort(db, start, now), sales(db, start, now), pendingPurchases(db), times(db, start, now), operation(db, now)]);
  return { period, cohort: c, sales: s, pendingPurchases: p, times: t, operation: o };
}
