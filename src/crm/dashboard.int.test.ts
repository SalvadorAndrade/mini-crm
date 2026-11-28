// Dashboard indicators against PostgreSQL as crm_app_test with RLS (sprint-011.md §6): a synthetic set whose expected
// values are computed by hand in the comments (AC-DSH-01), the perdida with purchase (AC-DSH-03), the repurchase without
// attribution and the purchases pending review or rejected, apart from the sales (AC-DSH-04), period boundaries at Mexico City midnight, separate cohorts and
// per-currency totals. Rows are inserted as the owner with explicit dates; the reference instant is fixed.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openAppTestDb } from "../../test/db";
import { getDashboard, parsePeriod, type Dashboard, type Period } from "./dashboard";

const t = openAppTestDb();
afterAll(() => t.close());

// Friday 2026-11-20 12:00 in Mexico City (UTC−6 all year). Period starts: 7d → 2026-11-14 06:00Z, 30d → 2026-10-22
// 06:00Z, mes → 2026-11-01 06:00Z, todo → none.
const NOW = "2026-11-20T18:00:00.000000Z";
const viewer = `viewer-${randomUUID().slice(0, 8)}`;

type Opp = { stage?: string; source?: "manual" | "crisp"; owner?: string | null; next?: string | null; won?: string; lost?: string };
const ids: Record<string, string> = {};

async function contact(key: string) {
  const [c] = await t.sql`insert into contacts (display_name) values (${`[syn] ${key}`}) returning id`;
  ids[key] = c.id;
}
async function opp(key: string, contactKey: string, created: string, o: Opp = {}) {
  const stage = o.stage ?? "nueva";
  const [row] = await t.sql`
    insert into opportunities (contact_id, title, stage, source, crisp_session_id, created_at, owner_user_id, next_contact_at, won_at, lost_at, lost_reason)
    values (${ids[contactKey]}, ${`[syn] ${key}`}, ${stage}, ${o.source ?? "manual"}, ${o.source === "crisp" ? `syn-${key}` : null}, ${created},
      ${o.owner === undefined ? viewer : o.owner}, ${o.next ?? null}, ${o.won ?? null}, ${o.lost ?? null}, ${o.lost ? "[syn] motivo" : null})
    returning id`;
  ids[key] = row.id;
}
async function sale(key: string, contactKey: string, s: { amount: string; currency?: string; occurred: string | null; received?: string; status?: string; attributedTo?: string }) {
  const [row] = await t.sql`
    insert into sales (contact_id, external_sale_id, status, amount, currency, occurred_at, received_at)
    values (${ids[contactKey]}, ${`syn-${key}`}, ${s.status ?? "confirmed"}, ${s.amount}, ${s.currency ?? "MXN"}, ${s.occurred}, ${s.received ?? s.occurred ?? NOW})
    returning id`;
  if (s.attributedTo) await t.sql`insert into attributions (sale_id, opportunity_id) values (${row.id}, ${ids[s.attributedTo]})`;
}
async function activity(oppKey: string, kind: "manual" | "system", at: string) {
  const type = kind === "manual" ? "llamada" : "stage_changed";
  const body = kind === "manual" ? "[syn] seguimiento" : null;
  await t.sql`insert into activities (opportunity_id, kind, type, body, occurred_at) values (${ids[oppKey]}, ${kind}, ${type}, ${body}, ${at})`;
}

beforeAll(async () => {
  await t.reset();
  await t.sql`insert into users (id, email, name, active) values (${viewer}, 'viewer@example.test', '[syn] Viewer', true)`;
  for (const k of ["A", "B", "C", "D", "E", "F", "G"]) await contact(k);
  // A: earlier lost opportunity (first registered: 2026-10-25 12:00Z) and an open one won by sA1 on 2026-11-15 12:00Z.
  await opp("oA0", "A", "2026-10-25T12:00:00Z", { stage: "perdida", lost: "2026-10-30T12:00:00Z" });
  await opp("oA1", "A", "2026-11-10T12:00:00Z", { stage: "ganada", won: "2026-11-15T12:00:00Z" });
  await activity("oA1", "manual", "2026-11-11T12:00:00Z"); // before the purchase
  await activity("oA1", "manual", "2026-11-12T12:00:00Z"); // before
  await activity("oA1", "system", "2026-11-13T12:00:00Z"); // system: never counted
  await activity("oA1", "manual", "2026-11-16T12:00:00Z"); // after the purchase
  await sale("sA1", "A", { amount: "1000.00", occurred: "2026-11-15T12:00:00Z", attributedTo: "oA1" }); // 21 days, 2 follow-ups
  // B: won by sB1 (3 days, 0 follow-ups); repurchase sB2 without attribution (one per opportunity) → attributable.
  await opp("oB1", "B", "2026-11-02T12:00:00Z", { stage: "ganada", won: "2026-11-05T12:00:00Z" });
  await sale("sB1", "B", { amount: "500.50", occurred: "2026-11-05T12:00:00Z", attributedTo: "oB1" });
  await sale("sB2", "B", { amount: "200.00", occurred: "2026-11-19T12:00:00Z" });
  // C: perdida that received the purchase and keeps its stage (AC-DSH-03): 1 day, 1 follow-up.
  await opp("oC1", "C", "2026-11-03T12:00:00Z", { stage: "perdida", lost: "2026-11-03T15:00:00Z" });
  await activity("oC1", "manual", "2026-11-03T18:00:00Z");
  await sale("sC1", "C", { amount: "300.00", occurred: "2026-11-04T12:00:00Z", attributedTo: "oC1" });
  // D: purchase before its only opportunity → not attributable; USD, never added to MXN. oD1 is pendiente.
  await sale("sD1", "D", { amount: "99.90", currency: "USD", occurred: "2026-11-06T12:00:00Z" });
  await opp("oD1", "D", "2026-11-08T12:00:00Z", { next: "2026-11-25T12:00:00Z" });
  // E: pending_review without date (missing_occurred_at) and held by the source, and a rejected one: never sales; the
  // two pending ones are the «Compras por validar» count in every period.
  await sale("sE1", "E", { amount: "50.00", occurred: null, received: "2026-11-19T12:00:00Z", status: "pending_review" });
  await sale("sE2", "E", { amount: "70.00", occurred: "2026-11-10T12:00:00Z", status: "pending_review" });
  await t.sql`
    insert into sales (contact_id, external_sale_id, status, amount, currency, occurred_at, reviewed_by, reviewed_at, review_note)
    values (${ids.E}, 'syn-sE3', 'rejected', '90.00', 'MXN', '2026-11-18T12:00:00Z', ${viewer}, '2026-11-19T12:00:00Z', '[syn] rechazo')`;
  // F: converted long ago → only in «todo».
  await opp("oF1", "F", "2026-09-01T12:00:00Z", { stage: "ganada", won: "2026-09-10T12:00:00Z" });
  await sale("sF1", "F", { amount: "800.00", occurred: "2026-09-10T12:00:00Z", attributedTo: "oF1" });
  // G: operation cases and the 7-day boundary (2026-11-14 06:00:00Z included, 05:59:59Z excluded).
  await opp("oG", "G", "2026-11-19T12:00:00Z", { source: "crisp", owner: null, next: "2026-11-19T12:00:00Z" }); // vencida, sin responsable
  await opp("oH1", "G", "2026-11-14T06:00:00Z");
  await opp("oH2", "G", "2026-11-14T05:59:59Z", { owner: null }); // sin responsable
  await opp("oI", "G", "2026-10-01T12:00:00Z", { next: "2026-11-22T12:00:00Z" }); // pendiente and abandonada (created > 14 days ago)
});

const dash = (period: Period) => getDashboard(t.app, period, NOW);
const sales = (d: Dashboard) => Object.fromEntries(d.sales.map((s) => [`${s.class}:${s.currency}`, [s.count, s.total]]));

describe("dashboard indicators (AC-DSH-01)", () => {
  it("30 days: opportunity cohort, conversions once each, perdida with purchase (AC-DSH-03)", async () => {
    const d = await dash("30d");
    expect(d.cohort.periodStart?.toISOString()).toBe("2026-10-22T06:00:00.000Z");
    // oA0, oA1, oB1, oC1, oD1, oG, oH1, oH2 (oF1 and oI are older).
    expect(d.cohort).toMatchObject({ generated: 8, crisp: 1, manual: 7, converted: 3, won: 2, lostWithPurchase: 1 });
  });

  it("30 days: sales by class and currency, never mixing currencies; pending review apart (AC-DSH-04)", async () => {
    const d = await dash("30d");
    expect(d.pendingPurchases).toBe(2); // sE1 + sE2; sE3 (rejected) is not pending
    expect(sales(d)).toEqual({
      "atribuida:MXN": [3, "1800.50"], // sA1 + sB1 + sC1
      "sin_atribucion:MXN": [1, "200.00"], // sB2: B had oB1 before
      "no_atribuible:USD": [1, "99.90"], // sD1: no earlier opportunity
      "total:MXN": [4, "2000.50"], // confirmed MXN; sE1, sE2 (pending_review) and sE3 (rejected) never count
      "total:USD": [1, "99.90"],
    });
  });

  it("30 days: days since the first registered opportunity and follow-ups before the purchase", async () => {
    const { times } = await dash("30d");
    // days [1, 3, 21] → median 3, average 25/3; follow-ups [1, 0, 2] → median 1, average 1.
    expect(times.purchases).toBe(3);
    expect(times.daysMedian).toBeCloseTo(3, 10);
    expect(times.daysAverage).toBeCloseTo(25 / 3, 10);
    expect(times.followupsMedian).toBe(1);
    expect(times.followupsAverage).toBe(1);
  });

  it("7 days: Mexico City midnight boundary and a cohort that excludes earlier opportunities", async () => {
    const d = await dash("7d");
    expect(d.cohort.periodStart?.toISOString()).toBe("2026-11-14T06:00:00.000Z");
    expect(d.cohort).toMatchObject({ generated: 2, crisp: 1, converted: 0 }); // oG, oH1 (oH2 is one second earlier)
    expect(sales(d)).toEqual({ "atribuida:MXN": [1, "1000.00"], "sin_atribucion:MXN": [1, "200.00"], "total:MXN": [2, "1200.00"] });
    expect(d.pendingPurchases).toBe(2); // the backlog, not a period figure
    expect(d.times).toMatchObject({ purchases: 1, daysMedian: 21, followupsMedian: 2 });
  });

  it("month: from the 1st at Mexico City midnight; all time: everything up to now", async () => {
    const m = await dash("mes");
    expect(m.cohort.periodStart?.toISOString()).toBe("2026-11-01T06:00:00.000Z");
    expect(m.cohort).toMatchObject({ generated: 7, converted: 3 }); // without oA0 (October)
    const all = await dash("todo");
    expect(all.cohort.periodStart).toBeNull();
    expect(all.cohort).toMatchObject({ generated: 10, converted: 4, won: 3, lostWithPurchase: 1 });
    expect(sales(all)["atribuida:MXN"]).toEqual([4, "2600.50"]);
    expect(sales(all)["total:MXN"]).toEqual([5, "2800.50"]); // + sB2
    expect(all.pendingPurchases).toBe(2);
  });

  it("operation: Sprint 004 rules on open opportunities, same instant, no period", async () => {
    const { operation } = await dash("7d");
    expect(operation).toEqual({ vencidas: 1, abandonadas: 1, pendientes: 2, sinResponsable: 2 });
  });

  it("a repeated purchase counts once: the receiver keeps one sale and one attribution, so one conversion", async () => {
    const before = await dash("30d");
    await expect(t.sql`insert into sales (contact_id, external_sale_id, status, amount, currency, occurred_at) values (${ids.A}, 'syn-sA1', 'confirmed', '1000.00', 'MXN', '2026-11-15T12:00:00Z')`).rejects.toThrow();
    expect(await dash("30d")).toEqual(before);
  });

  it("unknown period values fall back to 30 days", () => {
    expect(parsePeriod("x")).toBe("30d");
    expect(parsePeriod(undefined)).toBe("30d");
    expect(parsePeriod("mes")).toBe("mes");
  });
});
