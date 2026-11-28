// Opportunities against a real PostgreSQL: initial stage and system activities (AC-OPP-02), open stages only
// (AC-OPP-04 partial), owners (AC-OPP-05), optimistic concurrency (AC-OPP-06), immutable activities and the keyset
// pagination of the Kanban (sprint-003.md §3.2.1, §8.2). Synthetic data only.
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { openTestDb } from "../../test/db";
import {
  assignOwner,
  createOpportunity,
  decodeCursor,
  encodeCursor,
  getOpportunity,
  loadColumnPage,
  moveStage,
  pipelineBoard,
  updateTitle,
  type OwnerFilter,
} from "./opportunities";

const t = openTestDb();
afterAll(() => t.close());

let actor: string;
let other: string;
let inactive: string;
let contact: string;

beforeEach(async () => {
  await t.reset();
  [actor, other, inactive] = [randomUUID(), randomUUID(), randomUUID()];
  await t.sql`insert into users (id, email, name, active) values
    (${actor}, 'actor@example.test', '[syn] Actor', true),
    (${other}, 'other@example.test', '[syn] Otra', true),
    (${inactive}, 'off@example.test', '[syn] Baja', false)`;
  const [c] = await t.sql`insert into contacts (display_name) values ('[syn] Cliente') returning id`;
  contact = c.id;
});

async function create(title = "[syn] Plan", ownerUserId: string | null = null) {
  const result = await createOpportunity(t.db, { contactId: contact, title, ownerUserId }, actor);
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result.id;
}
const activityTypes = async (id: string) =>
  (await t.sql`select type, metadata from activities where opportunity_id = ${id} order by occurred_at, type`).map((r) => ({ type: r.type, metadata: r.metadata }));
const versionOf = async (id: string) => (await t.sql`select version from opportunities where id = ${id}`)[0].version as number;

describe("createOpportunity", () => {
  it("starts in nueva with a created activity (AC-OPP-02)", async () => {
    const id = await create();
    expect(await getOpportunity(t.db, id)).toMatchObject({ stage: "nueva", source: "manual", version: 1, ownerUserId: null, contactName: "[syn] Cliente" });
    expect(await activityTypes(id)).toEqual([{ type: "created", metadata: { source: "manual" } }]);
  });

  it("with an owner also records owner_changed", async () => {
    const id = await create("[syn] Con responsable", other);
    expect((await activityTypes(id)).map((a) => a.type).sort()).toEqual(["created", "owner_changed"]);
  });

  it("rejects an inactive or unknown owner and an unknown contact, creating nothing", async () => {
    expect(await createOpportunity(t.db, { contactId: contact, title: "x", ownerUserId: inactive }, actor)).toMatchObject({ kind: "invalid" });
    expect(await createOpportunity(t.db, { contactId: contact, title: "x", ownerUserId: "nobody" }, actor)).toMatchObject({ kind: "invalid" });
    expect(await createOpportunity(t.db, { contactId: randomUUID(), title: "x", ownerUserId: null }, actor)).toEqual({ ok: false, kind: "not_found" });
    expect((await t.sql`select count(*)::int as n from opportunities`)[0].n).toBe(0);
  });
});

describe("moveStage", () => {
  it("moves between open stages and records from/to (AC-OPP-02)", async () => {
    const id = await create();
    expect(await moveStage(t.db, id, 1, "contactada", actor)).toEqual({ ok: true, id });
    expect(await moveStage(t.db, id, 2, "en_negociacion", actor)).toEqual({ ok: true, id });
    const changes = (await activityTypes(id)).filter((a) => a.type === "stage_changed").map((a) => a.metadata);
    expect(changes).toEqual([
      { from: "nueva", to: "contactada" },
      { from: "contactada", to: "en_negociacion" },
    ]);
    expect(await versionOf(id)).toBe(3);
  });

  it("moving to the same stage writes nothing", async () => {
    const id = await create();
    expect(await moveStage(t.db, id, 1, "nueva", actor)).toEqual({ ok: true, id });
    expect(await versionOf(id)).toBe(1);
    expect(await activityTypes(id)).toHaveLength(1);
  });

  it.each(["ganada", "perdida", "otra", undefined])("rejects %s as a destination without changes (DC-13)", async (stage) => {
    const id = await create();
    expect(await moveStage(t.db, id, 1, stage, actor)).toMatchObject({ ok: false, kind: "invalid" });
    expect(await getOpportunity(t.db, id)).toMatchObject({ stage: "nueva", version: 1 });
  });

  it("does not move a closed opportunity", async () => {
    const id = await create();
    // ganada always carries won_at (opportunities_won_check, Sprint 004).
    await t.sql`update opportunities set stage = 'ganada', won_at = now() where id = ${id}`;
    expect(await moveStage(t.db, id, 1, "contactada", actor)).toMatchObject({ ok: false });
  });
});

describe("assignOwner (AC-OPP-05)", () => {
  it("assigns, reassigns and unassigns, recording each change", async () => {
    const id = await create();
    expect(await assignOwner(t.db, id, 1, other, actor)).toMatchObject({ ok: true });
    expect(await assignOwner(t.db, id, 2, actor, actor)).toMatchObject({ ok: true });
    expect(await assignOwner(t.db, id, 3, null, actor)).toMatchObject({ ok: true });
    const changes = (await activityTypes(id)).filter((a) => a.type === "owner_changed").map((a) => a.metadata);
    expect(changes).toEqual([
      { from_user_id: null, to_user_id: other },
      { from_user_id: other, to_user_id: actor },
      { from_user_id: actor, to_user_id: null },
    ]);
    const detail = await getOpportunity(t.db, id);
    expect(detail?.userNames).toMatchObject({ [other]: "[syn] Otra", [actor]: "[syn] Actor" });
  });

  it("rejects an inactive user without changes", async () => {
    const id = await create();
    expect(await assignOwner(t.db, id, 1, inactive, actor)).toMatchObject({ ok: false, kind: "invalid" });
    expect(await getOpportunity(t.db, id)).toMatchObject({ ownerUserId: null, version: 1 });
  });
});

describe("optimistic concurrency (AC-OPP-06)", () => {
  it("a stale version gets a conflict and writes no activity", async () => {
    const id = await create();
    await moveStage(t.db, id, 1, "contactada", actor);
    expect(await moveStage(t.db, id, 1, "en_negociacion", actor)).toEqual({ ok: false, kind: "conflict" });
    expect(await assignOwner(t.db, id, 1, other, actor)).toEqual({ ok: false, kind: "conflict" });
    expect(await updateTitle(t.db, id, 1, "[syn] Pisado")).toEqual({ ok: false, kind: "conflict" });
    expect(await getOpportunity(t.db, id)).toMatchObject({ stage: "contactada", ownerUserId: null, title: "[syn] Plan" });
    expect(await activityTypes(id)).toHaveLength(2);
  });

  it("simultaneous edits with the same version: one wins, the rest conflict", async () => {
    const id = await create();
    const results = await Promise.all([
      moveStage(t.db, id, 1, "contactada", actor),
      moveStage(t.db, id, 1, "en_negociacion", actor),
      assignOwner(t.db, id, 1, other, actor),
      updateTitle(t.db, id, 1, "[syn] Nuevo"),
    ]);
    expect(results.map((r) => (r.ok ? "ok" : r.kind)).sort()).toEqual(["conflict", "conflict", "conflict", "ok"]);
    expect(await versionOf(id)).toBe(2);
    // Concurrent transactions: a margin for a slow local Docker host (sprint-003 evidence); a deadlock would fail fast.
  }, 15_000);
});

describe("activities", () => {
  it("are immutable: UPDATE, DELETE and TRUNCATE fail even for the owner (D-003-7)", async () => {
    const id = await create();
    await expect(t.sql`update activities set metadata = '{}' where opportunity_id = ${id}`).rejects.toMatchObject({ code: "23001" });
    await expect(t.sql`delete from activities where opportunity_id = ${id}`).rejects.toMatchObject({ code: "23001" });
    await expect(t.sql`truncate activities`).rejects.toMatchObject({ code: "23001" });
    // A cascade from a referenced table reaches activities too and is stopped by the same trigger.
    await expect(t.sql`truncate opportunities cascade`).rejects.toMatchObject({ code: "23001" });
    const [{ n }] = await t.sql`select count(*)::int as n from activities where opportunity_id = ${id}`;
    expect(n).toBeGreaterThan(0);
  });

  it("metadata holds ids and stages only, never names, emails or phones", async () => {
    const id = await create("[syn] Privada", other);
    await moveStage(t.db, id, 1, "contactada", actor);
    const rows = await t.sql`select metadata::text as m from activities where opportunity_id = ${id}`;
    for (const { m } of rows) expect(m).not.toMatch(/@|\[syn\]|\+52/);
  });
});

// ---- Kanban keyset pagination (§3.2.1) ----------------------------------------------------------------------------

/** Inserts n opportunities in one stage straight in SQL; `ts(i)` sets updated_at to control ties and microseconds. */
async function bulk(n: number, opts: { stage?: string; owner?: string | null; ts?: (i: number) => string } = {}) {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const ts = opts.ts?.(i) ?? new Date(Date.UTC(2026, 10, 1) + i * 1000).toISOString();
    const [row] = await t.sql`insert into opportunities (contact_id, title, stage, owner_user_id, updated_at)
      values (${contact}, ${`[syn] O${i}`}, ${opts.stage ?? "nueva"}, ${opts.owner ?? null}, ${ts}::timestamptz) returning id`;
    ids.push(row.id);
  }
  return ids;
}

const expectedOrder = async (stage: string, where = t.sql``) =>
  (await t.sql`select id from opportunities where stage = ${stage} ${where} order by updated_at desc, id desc`).map((r) => r.id as string);

async function walk(stage: string, filter: OwnerFilter = { kind: "all" }, viewer = actor) {
  const board = await pipelineBoard(t.db, filter, viewer);
  const first = board[stage as "nueva"];
  const pages = [first.cards.length];
  const ids = first.cards.map((c) => c.id);
  let cursor = first.nextCursor;
  while (cursor) {
    const next = await loadColumnPage(t.db, { stage, filter, cursor }, viewer);
    if (!next.ok) throw new Error("page rejected");
    pages.push(next.page.cards.length);
    ids.push(...next.page.cards.map((c) => c.id));
    cursor = next.page.nextCursor;
  }
  return { ids, pages, total: first.total };
}

describe("Kanban keyset pagination", () => {
  it("walks 123 rows as 50 + 50 + 23 with no duplicates or gaps, in ORDER BY updated_at DESC, id DESC", async () => {
    await bulk(123);
    const { ids, pages, total } = await walk("nueva");
    expect(pages).toEqual([50, 50, 23]);
    expect(total).toBe(123);
    expect(new Set(ids).size).toBe(123);
    expect(ids).toEqual(await expectedOrder("nueva"));
  });

  it("breaks ties on id: 60 rows with the same updated_at page as 50 + 10", async () => {
    await bulk(60, { ts: () => "2026-11-02T10:00:00.000000Z" });
    const { ids, pages } = await walk("nueva");
    expect(pages).toEqual([50, 10]);
    expect(ids).toEqual(await expectedOrder("nueva"));
  });

  it("keeps microseconds: rows within the same millisecond around the page edge are neither lost nor repeated", async () => {
    // 48 older rows, then 6 rows that differ only in microseconds of one millisecond, straddling row 50.
    await bulk(48, { ts: (i) => new Date(Date.UTC(2026, 10, 1) + i * 1000).toISOString() });
    await bulk(6, { ts: (i) => `2026-11-02T10:00:00.12345${i}Z` });
    const { ids, pages } = await walk("nueva");
    expect(pages).toEqual([50, 4]);
    expect(new Set(ids).size).toBe(54);
    expect(ids).toEqual(await expectedOrder("nueva"));
  });

  it("keeps the owner filter on every page and the total matches count(*)", async () => {
    await bulk(55, { owner: actor });
    await bulk(52, { owner: null, ts: (i) => new Date(Date.UTC(2026, 10, 3) + i * 1000).toISOString() });
    await bulk(3, { owner: other });
    const mine = await walk("nueva", { kind: "me" });
    expect([mine.total, mine.ids.length, mine.pages]).toEqual([55, 55, [50, 5]]);
    expect(mine.ids).toEqual(await expectedOrder("nueva", t.sql`and owner_user_id = ${actor}`));
    const none = await walk("nueva", { kind: "none" });
    expect([none.total, none.ids.length]).toEqual([52, 52]);
    expect(none.ids).toEqual(await expectedOrder("nueva", t.sql`and owner_user_id is null`));
    const user = await walk("nueva", { kind: "user", id: other });
    expect(user.ids).toHaveLength(3);
  });

  it("columns are independent: a cursor of one stage never returns cards of another", async () => {
    await bulk(55, { stage: "nueva" });
    await bulk(3, { stage: "contactada" });
    const board = await pipelineBoard(t.db, { kind: "all" }, actor);
    expect([board.nueva.cards.length, board.contactada.cards.length, board.en_negociacion.cards.length]).toEqual([50, 3, 0]);
    expect(board.contactada.nextCursor).toBeNull();
    const next = await loadColumnPage(t.db, { stage: "nueva", filter: { kind: "all" }, cursor: board.nueva.nextCursor }, actor);
    expect(next.ok && next.page.cards.every((c) => c.stage === "nueva")).toBe(true);
    expect(next.ok && next.page.cards).toHaveLength(5);
  });

  it("moving a card while paging: it leaves page 2 of nueva, becomes first of contactada and totals change by one", async () => {
    await bulk(60);
    const board = await pipelineBoard(t.db, { kind: "all" }, actor);
    const before = await loadColumnPage(t.db, { stage: "nueva", filter: { kind: "all" }, cursor: board.nueva.nextCursor }, actor);
    if (!before.ok) throw new Error("page rejected");
    const moved = before.page.cards[3];
    expect(await moveStage(t.db, moved.id, moved.version, "contactada", actor)).toMatchObject({ ok: true });
    const after = await loadColumnPage(t.db, { stage: "nueva", filter: { kind: "all" }, cursor: board.nueva.nextCursor }, actor);
    expect(after.ok && after.page.cards.map((c) => c.id)).not.toContain(moved.id);
    expect(after.ok && after.page.total).toBe(59);
    const fresh = await pipelineBoard(t.db, { kind: "all" }, actor);
    expect(fresh.contactada.cards[0].id).toBe(moved.id);
    expect([fresh.nueva.total, fresh.contactada.total]).toEqual([59, 1]);
  });

  it.each([
    ["corrupt base64", "@@@"],
    ["malformed date", encodeCursor("2026-11-02 10:00:00", randomUUID())],
    ["millisecond precision", encodeCursor("2026-11-02T10:00:00.123Z", randomUUID())],
    ["invalid uuid", encodeCursor("2026-11-02T10:00:00.123456Z", "x' or '1'='1")],
    ["impossible month, day and time", encodeCursor("2026-99-99T99:99:99.123456Z", randomUUID())],
    ["30 February", encodeCursor("2026-02-30T10:00:00.123456Z", randomUUID())],
    ["29 February of a common year", encodeCursor("2026-02-29T10:00:00.123456Z", randomUUID())],
    ["31 April", encodeCursor("2026-04-31T10:00:00.123456Z", randomUUID())],
    ["month 00", encodeCursor("2026-00-10T10:00:00.123456Z", randomUUID())],
    ["day 00", encodeCursor("2026-01-00T10:00:00.123456Z", randomUUID())],
    ["hour 24", encodeCursor("2026-11-02T24:00:00.123456Z", randomUUID())],
    ["minute 60", encodeCursor("2026-11-02T10:60:00.123456Z", randomUUID())],
    ["second 60", encodeCursor("2026-11-02T10:00:60.123456Z", randomUUID())],
    ["year 0000", encodeCursor("0000-01-01T00:00:00.000000Z", randomUUID())],
    ["extra field", Buffer.from(`2026-11-02T10:00:00.123456Z|${randomUUID()}|x`).toString("base64url")],
    ["not a string", 42],
  ])("rejects a %s cursor without querying", async (_label, cursor) => {
    expect(decodeCursor(cursor)).toBeNull();
    expect(await loadColumnPage(t.db, { stage: "nueva", filter: { kind: "all" }, cursor }, actor)).toEqual({ ok: false });
  });

  it.each(["2028-02-29T23:59:59.999999Z", "2000-02-29T00:00:00.000001Z", "2026-12-31T00:00:00.000000Z"])(
    "accepts the real instant %s and keeps its microseconds",
    async (ts) => {
      const id = randomUUID();
      expect(decodeCursor(encodeCursor(ts, id))).toEqual({ ts, id });
      const result = await loadColumnPage(t.db, { stage: "nueva", filter: { kind: "all" }, cursor: encodeCursor(ts, id) }, actor);
      expect(result).toMatchObject({ ok: true });
    },
  );

  it("rejects 1900-02-29 (not a leap year) but accepts 2000-02-29", () => {
    expect(decodeCursor(encodeCursor("1900-02-29T00:00:00.000000Z", randomUUID()))).toBeNull();
    expect(decodeCursor(encodeCursor("2000-02-29T00:00:00.000000Z", randomUUID()))).not.toBeNull();
  });

  it("rejects a closed stage even with a valid cursor", async () => {
    const cursor = encodeCursor("2026-11-02T10:00:00.123456Z", randomUUID());
    expect(await loadColumnPage(t.db, { stage: "ganada", filter: { kind: "all" }, cursor }, actor)).toEqual({ ok: false });
  });
});
