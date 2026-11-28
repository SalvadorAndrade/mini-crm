// Follow-up writes against PostgreSQL as the least-privilege role crm_app_test with RLS (D-004-12): manual activities and
// last_followup_at (AC-FUP-01), next contact date (AC-FUP-02), closing and reopening (AC-OPP-03), ganada untouchable
// (AC-OPP-04), closed perdida (D-004-9), optimistic concurrency (AC-OPP-06), constraints and immutability (R-12).
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { openAppTestDb } from "../../test/db";
import { addActivity, closeAsLost, NOT_FUTURE, reopen, setNextContact } from "./followups";
import { assignOwner, createOpportunity, getOpportunity, moveStage, updateTitle } from "./opportunities";

const t = openAppTestDb();
afterAll(() => t.close());

let actor: string;
let contact: string;
const future = (minutes = 60) => new Date(Date.now() + minutes * 60_000);

beforeEach(async () => {
  await t.reset();
  actor = randomUUID();
  // Users are allowlist rows: provisioned by the owner (infrastructure), never by the application role.
  await t.sql`insert into users (id, email, name, active) values (${actor}, 'actor@example.test', '[syn] Actor', true)`;
  const [c] = await t.appSql`insert into contacts (display_name) values ('[syn] Cliente') returning id`;
  contact = c.id;
});

async function create() {
  const result = await createOpportunity(t.app, { contactId: contact, title: "[syn] Plan", ownerUserId: null }, actor);
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result.id;
}
const row = async (id: string) =>
  (
    await t.appSql`select stage, version, next_contact_at, lost_reason, lost_at, won_at,
      to_char(last_followup_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') as last_followup
      from opportunities where id = ${id}`
  )[0];
const history = async (id: string) =>
  t.appSql`select kind, type, body, metadata, to_char(occurred_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US') as occurred
    from activities where opportunity_id = ${id} order by occurred_at, id`;
const versionOf = async (id: string) => (await row(id)).version as number;

describe("addActivity (AC-FUP-01, D-004-5)", () => {
  it("writes one manual activity and sets last_followup_at to its occurred_at, microseconds included", async () => {
    const id = await create();
    expect(await addActivity(t.app, id, 1, { type: "llamada", body: "[syn] Acordamos propuesta", nextContactAt: null }, actor)).toEqual({ ok: true, id });
    const manual = (await history(id)).filter((a) => a.kind === "manual");
    expect(manual).toHaveLength(1);
    expect(manual[0]).toMatchObject({ type: "llamada", body: "[syn] Acordamos propuesta", metadata: {} });
    expect((await row(id)).last_followup).toBe(manual[0].occurred);
    expect(await versionOf(id)).toBe(2);
  });

  it("with a future date: one activity carrying next_contact_from/to, and the date is set", async () => {
    const id = await create();
    const next = future();
    await addActivity(t.app, id, 1, { type: "reunion", body: "[syn] Demo", nextContactAt: next }, actor);
    const all = await history(id);
    expect(all.map((a) => a.type)).toEqual(["created", "reunion"]);
    expect(all[1].metadata).toEqual({ next_contact_from: null, next_contact_to: next.toISOString() });
    expect(new Date((await row(id)).next_contact_at).toISOString()).toBe(next.toISOString());
  });

  it("rejects a date that is not after the database's now() and writes nothing (AC-FUP-02)", async () => {
    const id = await create();
    for (const at of [new Date(Date.now() - 1000), new Date(Date.now() - 60_000)]) {
      expect(await addActivity(t.app, id, 1, { type: "nota", body: "[syn] x", nextContactAt: at }, actor)).toEqual({ ok: false, kind: "invalid", error: NOT_FUTURE });
    }
    expect((await history(id)).map((a) => a.type)).toEqual(["created"]);
    expect(await row(id)).toMatchObject({ version: 1, last_followup: null, next_contact_at: null });
  });

  it("system activities never change last_followup_at (R-03)", async () => {
    const id = await create();
    await addActivity(t.app, id, 1, { type: "nota", body: "[syn] primera", nextContactAt: null }, actor);
    const first = (await row(id)).last_followup;
    await moveStage(t.app, id, 2, "contactada", actor);
    await assignOwner(t.app, id, 3, actor, actor);
    await setNextContact(t.app, id, 4, future(), actor);
    await closeAsLost(t.app, id, 5, "[syn] sin presupuesto", actor);
    await reopen(t.app, id, 6, "[syn] vuelve a interesarse", actor);
    expect((await row(id)).last_followup).toBe(first);
  });
});

describe("setNextContact (AC-FUP-02)", () => {
  it("sets, changes and clears with next_contact_changed; the same value writes nothing", async () => {
    const id = await create();
    const a = future(60);
    const b = future(120);
    expect(await setNextContact(t.app, id, 1, a, actor)).toEqual({ ok: true, id });
    expect(await setNextContact(t.app, id, 2, a, actor)).toEqual({ ok: true, id });
    await setNextContact(t.app, id, 2, b, actor);
    await setNextContact(t.app, id, 3, null, actor);
    const changes = (await history(id)).filter((x) => x.type === "next_contact_changed").map((x) => x.metadata);
    expect(changes).toEqual([
      { from: null, to: a.toISOString() },
      { from: a.toISOString(), to: b.toISOString() },
      { from: b.toISOString(), to: null },
    ]);
    expect(await row(id)).toMatchObject({ version: 4, next_contact_at: null, last_followup: null });
  });

  it("rejects a past date without writing", async () => {
    const id = await create();
    expect(await setNextContact(t.app, id, 1, new Date(Date.now() - 1000), actor)).toEqual({ ok: false, kind: "invalid", error: NOT_FUTURE });
    expect(await versionOf(id)).toBe(1);
  });
});

describe("closeAsLost and reopen (AC-OPP-03, D-004-2)", () => {
  it("closes with reason: perdida, lost_at, no next date, closed_lost with the reason", async () => {
    const id = await create();
    await setNextContact(t.app, id, 1, future(), actor);
    expect(await closeAsLost(t.app, id, 2, "[syn] Eligió otro proveedor", actor)).toEqual({ ok: true, id });
    const r = await row(id);
    expect(r).toMatchObject({ stage: "perdida", lost_reason: "[syn] Eligió otro proveedor", next_contact_at: null });
    expect(r.lost_at).not.toBeNull();
    expect((await history(id)).at(-1)).toMatchObject({ kind: "system", type: "closed_lost", body: "[syn] Eligió otro proveedor", metadata: { from: "nueva" } });
  });

  it("reopens with a note into contactada; reasons stay in the history after a second cycle", async () => {
    const id = await create();
    await closeAsLost(t.app, id, 1, "[syn] motivo 1", actor);
    expect(await reopen(t.app, id, 2, "[syn] nota 1", actor)).toEqual({ ok: true, id });
    expect(await row(id)).toMatchObject({ stage: "contactada", lost_at: null, lost_reason: null, last_followup: null });
    await closeAsLost(t.app, id, 3, "[syn] motivo 2", actor);
    await reopen(t.app, id, 4, "[syn] nota 2", actor);
    const texts = (await history(id)).filter((a) => a.body).map((a) => [a.type, a.body]);
    expect(texts).toEqual([
      ["closed_lost", "[syn] motivo 1"],
      ["reopened", "[syn] nota 1"],
      ["closed_lost", "[syn] motivo 2"],
      ["reopened", "[syn] nota 2"],
    ]);
  });

  it("an open opportunity cannot be reopened; a perdida accepts no follow-up, date, move, owner or title (D-004-9)", async () => {
    const id = await create();
    expect(await reopen(t.app, id, 1, "[syn] x", actor)).toEqual({ ok: false, kind: "closed" });
    await closeAsLost(t.app, id, 1, "[syn] motivo", actor);
    const closed = { ok: false, kind: "closed" };
    expect(await addActivity(t.app, id, 2, { type: "nota", body: "[syn] x", nextContactAt: null }, actor)).toEqual(closed);
    expect(await setNextContact(t.app, id, 2, future(), actor)).toEqual(closed);
    expect(await moveStage(t.app, id, 2, "nueva", actor)).toEqual(closed);
    expect(await assignOwner(t.app, id, 2, actor, actor)).toEqual(closed);
    expect(await updateTitle(t.app, id, 2, "[syn] otro")).toEqual(closed);
    expect(await closeAsLost(t.app, id, 2, "[syn] otra vez", actor)).toEqual(closed);
    expect(await versionOf(id)).toBe(2);
  });

  it.todo("reopening a perdida with an attributed purchase is rejected (Sprint 008, D-004-3)");
});

describe("ganada is final (AC-OPP-04)", () => {
  it("every user action is rejected and nothing changes", async () => {
    const id = await create();
    // The system sets ganada from Sprint 008; here the synthetic row is prepared by the owner (infrastructure).
    await t.sql`update opportunities set stage = 'ganada', won_at = now() where id = ${id}`;
    const before = { row: await row(id), activities: (await history(id)).length };
    const closed = { ok: false, kind: "closed" };
    expect(await moveStage(t.app, id, 1, "contactada", actor)).toEqual(closed);
    expect(await closeAsLost(t.app, id, 1, "[syn] x", actor)).toEqual(closed);
    expect(await reopen(t.app, id, 1, "[syn] x", actor)).toEqual(closed);
    expect(await setNextContact(t.app, id, 1, future(), actor)).toEqual(closed);
    expect(await addActivity(t.app, id, 1, { type: "nota", body: "[syn] x", nextContactAt: null }, actor)).toEqual(closed);
    expect(await assignOwner(t.app, id, 1, actor, actor)).toEqual(closed);
    expect(await updateTitle(t.app, id, 1, "[syn] y")).toEqual(closed);
    expect({ row: await row(id), activities: (await history(id)).length }).toEqual(before);
    expect(await getOpportunity(t.app, id)).toMatchObject({ stage: "ganada", overdue: false, abandoned: false, pending: false, unscheduled: false });
  });
});

describe("optimistic concurrency of the new actions (AC-OPP-06)", () => {
  const actions = {
    addActivity: (id: string) => addActivity(t.app, id, 1, { type: "nota", body: "[syn] c", nextContactAt: null }, actor),
    setNextContact: (id: string) => setNextContact(t.app, id, 1, future(), actor),
    closeAsLost: (id: string) => closeAsLost(t.app, id, 1, "[syn] c", actor),
  };
  for (const [name, run] of Object.entries(actions)) {
    it(`${name}: sequential and concurrent stale versions get a conflict and write no activity`, async () => {
      const id = await create();
      expect((await run(id)).ok).toBe(true);
      expect(await run(id)).toEqual({ ok: false, kind: "conflict" });
      const fresh = await create();
      const results = await Promise.all([run(fresh), run(fresh)]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, kind: "conflict" }]);
      expect((await history(fresh)).length).toBe(2);
    });
  }

  it("reopen: sequential and concurrent stale versions get a conflict", async () => {
    const id = await create();
    await closeAsLost(t.app, id, 1, "[syn] m", actor);
    const results = await Promise.all([reopen(t.app, id, 2, "[syn] a", actor), reopen(t.app, id, 2, "[syn] b", actor)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, kind: "conflict" }]);
    expect((await history(id)).filter((a) => a.type === "reopened")).toHaveLength(1);
  });
});

describe("constraints with direct SQL as crm_app_test (23514)", () => {
  const rejects = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: "23514" });

  it("opportunities: perdida without reason or lost_at, ganada without won_at, closed with a next date, lost fields on open", async () => {
    const id = await create();
    await rejects(t.appSql`update opportunities set stage = 'perdida', lost_at = now() where id = ${id}`);
    await rejects(t.appSql`update opportunities set stage = 'perdida', lost_reason = '[syn] x' where id = ${id}`);
    await rejects(t.appSql`update opportunities set stage = 'perdida', lost_at = now(), lost_reason = '   ' where id = ${id}`);
    await rejects(t.appSql`update opportunities set stage = 'perdida', lost_at = now(), lost_reason = ${"x".repeat(501)} where id = ${id}`);
    await rejects(t.appSql`update opportunities set stage = 'ganada' where id = ${id}`);
    await rejects(t.appSql`update opportunities set stage = 'ganada', won_at = now(), next_contact_at = now() + interval '1 day' where id = ${id}`);
    await rejects(t.appSql`update opportunities set lost_reason = '[syn] x' where id = ${id}`);
  });

  it("activities: manual without text, system with text (except closing and reopening), type and kind mismatched", async () => {
    const id = await create();
    await rejects(t.appSql`insert into activities (opportunity_id, kind, type) values (${id}, 'manual', 'nota')`);
    await rejects(t.appSql`insert into activities (opportunity_id, kind, type, body) values (${id}, 'manual', 'nota', ${"x".repeat(2001)})`);
    await rejects(t.appSql`insert into activities (opportunity_id, kind, type, body) values (${id}, 'system', 'next_contact_changed', 'x')`);
    await rejects(t.appSql`insert into activities (opportunity_id, kind, type, body) values (${id}, 'system', 'nota', 'x')`);
    await rejects(t.appSql`insert into activities (opportunity_id, kind, type, body) values (${id}, 'manual', 'created', 'x')`);
    await rejects(t.appSql`insert into activities (opportunity_id, kind, type) values (${id}, 'system', 'closed_lost')`);
    await rejects(t.appSql`insert into activities (opportunity_id, kind, type, body) values (${id}, 'system', 'closed_lost', ${"x".repeat(501)})`);
    await rejects(t.appSql`insert into activities (opportunity_id, kind, type) values (${id}, 'system', 'reopened')`);
  });

  it("manual activities are immutable: no privilege for crm_app_test (42501) and the trigger stops the owner (23001)", async () => {
    const id = await create();
    await addActivity(t.app, id, 1, { type: "nota", body: "[syn] inmutable", nextContactAt: null }, actor);
    await expect(t.appSql`update activities set body = 'x' where opportunity_id = ${id}`).rejects.toMatchObject({ code: "42501" });
    await expect(t.appSql`delete from activities where opportunity_id = ${id}`).rejects.toMatchObject({ code: "42501" });
    await expect(t.sql`update activities set body = 'x' where opportunity_id = ${id} and kind = 'manual'`).rejects.toMatchObject({ code: "23001" });
    await expect(t.sql`delete from activities where opportunity_id = ${id} and kind = 'manual'`).rejects.toMatchObject({ code: "23001" });
  });
});

it("metadata never holds names, emails or phones (privacy)", async () => {
  const id = await create();
  await addActivity(t.app, id, 1, { type: "correo", body: "[syn] cuerpo libre", nextContactAt: future() }, actor);
  await setNextContact(t.app, id, 2, future(90), actor);
  await closeAsLost(t.app, id, 3, "[syn] motivo", actor);
  await reopen(t.app, id, 4, "[syn] nota", actor);
  const all = await t.appSql`select metadata::text as m from activities where opportunity_id = ${id}`;
  for (const { m } of all) {
    expect(m).not.toMatch(/@|\+\d{6,}|\[syn\]/);
  }
});
