// Temporal classification in SQL (D-004-1, D-004-13; AC-FUP-03…06): boundaries with a fixed reference instant (± 1 s and
// ± 1 µs, 336 h exactly), the session time zone (UTC, Mexico City, New York across the 2026-11-01 DST end), the real
// PostgreSQL clock, closed stages, lists = counters = card badges, pagination, owner filter, and the partial indexes
// with EXPLAIN ANALYZE. Runs as crm_app_test (D-004-12); ANALYZE is run by the owner (infrastructure).
import { randomUUID } from "node:crypto";
import { and } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/db/client";
import { opportunities } from "@/db/schema";
import { appTestUrl } from "../../test/app-test-role";
import { openAppTestDb } from "../../test/db";
import { FOLLOWUP_VIEWS, referenceInstant, viewCondition, viewOrder, type FollowupView } from "./followup-rules";
import { followupCounts, followupList, FOLLOWUP_PAGE_SIZE, type FollowupRow } from "./followups";
import { getOpportunity, pipelineBoard, type OwnerFilter } from "./opportunities";

const t = openAppTestDb();
afterAll(() => t.close());

const NOW = "2026-11-08T16:00:00.000000Z"; // fixed reference instant (a Sunday, after the US DST end of 2026-11-01)
const ALL: OwnerFilter = { kind: "all" };
let viewer: string;
let other: string;
let contact: string;

beforeEach(async () => {
  await t.reset();
  [viewer, other] = [randomUUID(), randomUUID()];
  await t.sql`insert into users (id, email, name) values (${viewer}, 'viewer@example.test', '[syn] Viewer'), (${other}, 'other@example.test', '[syn] Other')`;
  const [c] = await t.appSql`insert into contacts (display_name) values ('[syn] Cliente') returning id`;
  contact = c.id;
});

type Spec = {
  title: string;
  stage?: "nueva" | "contactada" | "en_negociacion" | "ganada" | "perdida";
  next?: string | null; // interval relative to NOW, e.g. '-1 second'
  created?: string; // interval relative to NOW
  last?: string | null; // interval relative to NOW
  owner?: string | null;
};

/** Inserts an opportunity with timestamps relative to NOW computed by PostgreSQL (microseconds preserved). */
async function opp(s: Spec, now = NOW): Promise<string> {
  const stage = s.stage ?? "nueva";
  const rel = (v: string | null | undefined) => (v == null ? null : v);
  const [row] = await t.appSql`
    insert into opportunities (contact_id, title, stage, owner_user_id, created_at, next_contact_at, last_followup_at, lost_reason, lost_at, won_at)
    values (${contact}, ${s.title}, ${stage}, ${s.owner ?? null},
      ${now}::timestamptz + ${s.created ?? "-1 day"}::interval,
      ${now}::timestamptz + ${rel(s.next)}::interval,
      ${now}::timestamptz + ${rel(s.last)}::interval,
      ${stage === "perdida" ? "[syn] motivo" : null}, ${stage === "perdida" ? now : null}::timestamptz, ${stage === "ganada" ? now : null}::timestamptz)
    returning id`;
  return row.id;
}

async function ids(db: Db, view: FollowupView, now = NOW, filter: OwnerFilter = ALL): Promise<string[]> {
  const out: string[] = [];
  for (let page = 1; ; page++) {
    const list = await followupList(db, { view, filter, page }, viewer, now);
    out.push(...list.rows.map((r) => r.title));
    if (page >= list.pages) return out;
  }
}

describe("boundaries with a fixed instant", () => {
  it("vencida: next < now (− 1 s and − 1 µs); next = now is pendiente, not vencida (AC-FUP-03)", async () => {
    await opp({ title: "next -1s", next: "-1 second" });
    await opp({ title: "next -1us", next: "-1 microsecond" });
    await opp({ title: "next =now", next: "0" });
    await opp({ title: "next +1us", next: "1 microsecond" });
    await opp({ title: "next +1s", next: "1 second" });
    await opp({ title: "no next", next: null });
    expect((await ids(t.app, "vencidas")).sort()).toEqual(["next -1s", "next -1us"]);
    expect((await ids(t.app, "pendientes")).sort()).toEqual(["next +1s", "next +1us", "next =now"]);
    expect(await ids(t.app, "sin-programar")).toEqual(["no next"]);
  });

  it("abandonada: reference ≤ now − 336 h exactly (± 1 s, ± 1 µs); without follow-ups the reference is created_at (AC-FUP-04)", async () => {
    await opp({ title: "created -336h", created: "-336 hours" });
    await opp({ title: "created -336h -1us", created: "-336 hours -1 microsecond" });
    await opp({ title: "created -336h -1s", created: "-336 hours -1 second" });
    await opp({ title: "created -336h +1us", created: "-336 hours 1 microsecond" });
    await opp({ title: "created -336h +1s", created: "-336 hours 1 second" });
    await opp({ title: "last -336h", created: "-900 hours", last: "-336 hours" });
    await opp({ title: "last recent, created old", created: "-900 hours", last: "-335 hours" });
    expect((await ids(t.app, "abandonadas")).sort()).toEqual(["created -336h", "created -336h -1s", "created -336h -1us", "last -336h"].sort());
  });

  it("ganada and perdida never appear in any list nor carry any badge (AC-FUP-05)", async () => {
    const closed = [
      await opp({ title: "ganada", stage: "ganada", created: "-900 hours" }),
      await opp({ title: "perdida", stage: "perdida", created: "-900 hours" }),
    ];
    await t.sql`update opportunities set next_contact_at = null where id in ${t.sql(closed)}`;
    for (const view of FOLLOWUP_VIEWS) expect(await ids(t.app, view)).toEqual([]);
    expect(await followupCounts(t.app, ALL, viewer, NOW)).toEqual({ vencidas: 0, abandonadas: 0, pendientes: 0, "sin-programar": 0 });
    for (const id of closed) {
      expect(await getOpportunity(t.app, id)).toMatchObject({ overdue: false, abandoned: false, pending: false, unscheduled: false });
    }
  });
});

describe("session time zone and DST (D-004-13)", () => {
  async function inZone(zone: string) {
    const client = postgres(appTestUrl(process.env.TEST_DATABASE_URL!), { max: 1, onnotice: () => {}, connection: { TimeZone: zone } });
    try {
      const db = drizzle(client) as unknown as Db;
      const [{ tz }] = await client`select current_setting('TimeZone') as tz`;
      return { tz, vencidas: (await ids(db, "vencidas")).sort(), abandonadas: (await ids(db, "abandonadas")).sort() };
    } finally {
      await client.end();
    }
  }

  it("UTC, America/Mexico_City and America/New_York give the same lists", async () => {
    await opp({ title: "v", next: "-1 microsecond" });
    await opp({ title: "p", next: "0" });
    await opp({ title: "a", created: "-336 hours" });
    await opp({ title: "n", created: "-336 hours 1 microsecond" });
    const results = await Promise.all(["UTC", "America/Mexico_City", "America/New_York"].map(inZone));
    expect(results.map((r) => r.tz)).toEqual(["UTC", "America/Mexico_City", "America/New_York"]);
    for (const r of results) expect({ v: r.vencidas, a: r.abandonadas }).toEqual({ v: ["v"], a: ["a"] });
  });

  it("New York across the end of DST: 2026-10-25 12:00−04 + 336 h = 2026-11-08 11:00−05 (with '14 days' it would be 337 h)", async () => {
    const reference = "2026-10-25T12:00:00-04:00";
    const now = "2026-11-08T16:00:00.000000Z"; // 11:00 −05
    const justBefore = "2026-11-08T15:59:59.999999Z";
    await t.appSql`insert into opportunities (contact_id, title, created_at) values (${contact}, 'dst', ${reference}::timestamptz)`;
    const client = postgres(appTestUrl(process.env.TEST_DATABASE_URL!), { max: 1, onnotice: () => {}, connection: { TimeZone: "America/New_York" } });
    try {
      const db = drizzle(client) as unknown as Db;
      expect(await ids(db, "abandonadas", now)).toEqual(["dst"]);
      expect(await ids(db, "abandonadas", justBefore)).toEqual([]);
      const [check] = await client`select ${reference}::timestamptz + interval '336 hours' = ${now}::timestamptz as hours,
        ${reference}::timestamptz + interval '14 days' = ${now}::timestamptz as days,
        (extract(epoch from (${reference}::timestamptz + interval '14 days') - ${reference}::timestamptz) / 3600)::int as days_in_hours`;
      expect(check).toEqual({ hours: true, days: false, days_in_hours: 337 });
    } finally {
      await client.end();
    }
  });
});

describe("real PostgreSQL clock (D-004-13)", () => {
  it("without an injected instant, the page's referenceInstant() classifies against now()", async () => {
    const real = await referenceInstant(t.app);
    expect(real).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/);
    // Fixtures relative to the database clock, not to NOW.
    await t.appSql`insert into opportunities (contact_id, title, next_contact_at) values (${contact}, 'real overdue', now() - interval '1 second')`;
    await t.appSql`insert into opportunities (contact_id, title, next_contact_at) values (${contact}, 'real pending', now() + interval '1 hour')`;
    await t.appSql`insert into opportunities (contact_id, title, created_at) values (${contact}, 'real abandoned', now() - interval '337 hours')`;
    const now = await referenceInstant(t.app);
    expect(await ids(t.app, "vencidas", now)).toEqual(["real overdue"]);
    expect(await ids(t.app, "pendientes", now)).toEqual(["real pending"]);
    expect(await ids(t.app, "abandonadas", now)).toEqual(["real abandoned"]);
    const board = await pipelineBoard(t.app, ALL, viewer);
    const card = (title: string) => board.nueva.cards.find((c) => c.title === title)!;
    expect(card("real overdue")).toMatchObject({ overdue: true, abandoned: false });
    expect(card("real pending")).toMatchObject({ overdue: false, abandoned: false });
    expect(card("real abandoned")).toMatchObject({ overdue: false, abandoned: true });
  });
});

describe("lists, counters and badges agree (AC-FUP-06)", () => {
  it("each list holds exactly the expected opportunities; counts = rows; badges = membership; owner filter kept", async () => {
    const cases: (Spec & { expect: FollowupView[] })[] = [
      { title: "A vencida", next: "-3 days", created: "-2 days", expect: ["vencidas"] },
      { title: "B vencida+abandonada", next: "-1 hour", created: "-400 hours", expect: ["vencidas", "abandonadas"], owner: "viewer" },
      { title: "C pendiente", next: "2 days", expect: ["pendientes"], owner: "viewer" },
      { title: "D pendiente+abandonada", next: "1 day", created: "-500 hours", expect: ["pendientes", "abandonadas"] },
      { title: "E sin programar", next: null, expect: ["sin-programar"], owner: "other" },
      { title: "F sin programar+abandonada", next: null, created: "-337 hours", expect: ["sin-programar", "abandonadas"], owner: "viewer" },
      { title: "G seguimiento reciente", next: null, created: "-900 hours", last: "-1 hour", expect: ["sin-programar"] },
      { title: "H contactada vencida", stage: "contactada", next: "-1 second", expect: ["vencidas"] },
      { title: "I negociación límite", stage: "en_negociacion", next: "0", created: "-336 hours", expect: ["pendientes", "abandonadas"] },
      { title: "J perdida", stage: "perdida", created: "-900 hours", expect: [] },
      { title: "K ganada", stage: "ganada", created: "-900 hours", expect: [] },
    ];
    const owners: Record<string, string> = { viewer, other };
    const byTitle: Record<string, string> = {};
    for (const c of cases) byTitle[c.title] = await opp({ ...c, next: c.stage === "perdida" || c.stage === "ganada" ? null : c.next, owner: c.owner ? owners[c.owner] : null });

    const counts = await followupCounts(t.app, ALL, viewer, NOW);
    for (const view of FOLLOWUP_VIEWS) {
      const expected = cases.filter((c) => c.expect.includes(view)).map((c) => c.title).sort();
      expect((await ids(t.app, view)).sort(), view).toEqual(expected);
      expect(counts[view], view).toBe(expected.length);
    }
    const listRows = new Map<string, FollowupRow>();
    for (const view of FOLLOWUP_VIEWS) for (const r of (await followupList(t.app, { view, filter: ALL, page: 1 }, viewer, NOW)).rows) listRows.set(r.title, r);
    for (const c of cases.filter((x) => x.expect.length)) {
      expect(listRows.get(c.title), c.title).toMatchObject({
        overdue: c.expect.includes("vencidas"),
        abandoned: c.expect.includes("abandonadas"),
        pending: c.expect.includes("pendientes"),
        unscheduled: c.expect.includes("sin-programar"),
      });
    }
    // Owner filter «Mis oportunidades».
    const mine = cases.filter((c) => c.owner === "viewer");
    for (const view of FOLLOWUP_VIEWS) {
      expect((await ids(t.app, view, NOW, { kind: "me" })).sort(), view).toEqual(mine.filter((c) => c.expect.includes(view)).map((c) => c.title).sort());
    }
    expect((await followupCounts(t.app, { kind: "none" }, viewer, NOW))["sin-programar"]).toBe(1); // G
  });

  it("pagination: 120 vencidas → 50 + 50 + 20 in urgency order, without duplicates or gaps", async () => {
    await t.appSql`insert into opportunities (contact_id, title, next_contact_at)
      select ${contact}, 'bulk ' || g, ${NOW}::timestamptz - g * interval '1 minute' from generate_series(1, 120) g`;
    const pages = [1, 2, 3].map((page) => followupList(t.app, { view: "vencidas", filter: ALL, page }, viewer, NOW));
    const [p1, p2, p3] = await Promise.all(pages);
    expect([p1.rows.length, p2.rows.length, p3.rows.length, p1.pages, p1.total]).toEqual([FOLLOWUP_PAGE_SIZE, FOLLOWUP_PAGE_SIZE, 20, 3, 120]);
    const titles = [...p1.rows, ...p2.rows, ...p3.rows].map((r) => r.title);
    expect(new Set(titles).size).toBe(120);
    expect(titles[0]).toBe("bulk 120"); // the most overdue first
    expect(titles.at(-1)).toBe("bulk 1");
    expect((await followupList(t.app, { view: "vencidas", filter: ALL, page: 99 }, viewer, NOW)).page).toBe(3);
  });
});

describe("partial indexes (sprint-004.md §5.4)", () => {
  it("EXPLAIN ANALYZE with ~10 000 representative rows uses the partial index of each list", async () => {
    // ~70 % open in three stages, ~30 % closed; ~5 % overdue, ~10 % abandoned, ~40 % without next date.
    await t.appSql`
      insert into opportunities (contact_id, title, stage, next_contact_at, created_at, last_followup_at, lost_reason, lost_at, won_at)
      select ${contact}, 'perf ' || g,
        (case when g % 10 < 7 then (array['nueva','contactada','en_negociacion'])[1 + g % 3] when g % 10 < 9 then 'perdida' else 'ganada' end)::opportunity_stage,
        case when g % 10 >= 7 then null when g % 20 = 0 then ${NOW}::timestamptz - (g % 97) * interval '1 hour'
             when g % 5 < 2 then null else ${NOW}::timestamptz + (g % 300) * interval '1 hour' end,
        ${NOW}::timestamptz - (case when g % 10 = 3 then 400 else g % 300 end) * interval '1 hour',
        case when g % 4 = 0 then ${NOW}::timestamptz - (g % 200) * interval '1 hour' end,
        case when g % 10 between 7 and 8 then '[syn] motivo' end,
        case when g % 10 between 7 and 8 then ${NOW}::timestamptz end,
        case when g % 10 = 9 then ${NOW}::timestamptz end
      from generate_series(1, 10000) g`;
    await t.sql`analyze opportunities`;
    const expected: Record<string, string> = {
      vencidas: "opportunities_open_next_contact_idx",
      pendientes: "opportunities_open_next_contact_idx",
      abandonadas: "opportunities_open_followup_ref_idx",
    };
    const summary: Record<string, string> = {};
    for (const [view, index] of Object.entries(expected)) {
      const query = t.app
        .select({ id: opportunities.id })
        .from(opportunities)
        .where(and(viewCondition(view as FollowupView, NOW)))
        .orderBy(viewOrder(view as FollowupView))
        .limit(FOLLOWUP_PAGE_SIZE)
        .toSQL();
      const [{ "QUERY PLAN": plan }] = await t.appSql.unsafe(`explain (analyze, buffers, format json) ${query.sql}`, query.params as never[]);
      const nodes: { type: string; relation?: string; index?: string }[] = [];
      const walk = (n: Record<string, unknown>) => {
        nodes.push({ type: String(n["Node Type"]), relation: n["Relation Name"] as string | undefined, index: n["Index Name"] as string | undefined });
        for (const child of (n.Plans as Record<string, unknown>[] | undefined) ?? []) walk(child);
      };
      walk((plan as { Plan: Record<string, unknown> }[])[0].Plan);
      summary[view] = nodes.map((n) => n.type + (n.index ? `(${n.index})` : "")).join(" > ");
      expect(nodes.some((n) => n.index === index), `${view}: ${summary[view]}`).toBe(true);
      expect(nodes.some((n) => n.type === "Seq Scan" && n.relation === "opportunities"), `${view}: ${summary[view]}`).toBe(false);
    }
    if (process.env.EXPLAIN_SUMMARY) console.log("EXPLAIN 004:", JSON.stringify(summary));
  });
});
