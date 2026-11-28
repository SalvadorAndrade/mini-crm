// Demo data scripts (sprint-004.md §5.6–§5.7, AC-OPS-03, D-004-8): seed-demo.mjs writes only with --confirm, only on
// loopback, once, and fills every follow-up list (run as the least-privilege role); purge-demo.mjs (owner,
// infrastructure) deletes exactly the [syn-demo] set after a confirmation by counts and leaves the triggers enabled.
import { execFileSync } from "node:child_process";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { appTestUrl } from "../../test/app-test-role";
import { openAppTestDb } from "../../test/db";
import { FOLLOWUP_VIEWS, referenceInstant } from "./followup-rules";
import { followupList } from "./followups";

const t = openAppTestDb();
afterAll(() => t.close());
beforeEach(() => t.reset());

const ownerUrl = process.env.TEST_DATABASE_URL!;
function run(script: string, env: Record<string, string>, args: string[] = []): { code: number; out: string } {
  try {
    const out = execFileSync(process.execPath, [script, ...args], { env: { ...process.env, ...env }, encoding: "utf8", stdio: "pipe" });
    return { code: 0, out };
  } catch (err) {
    const e = err as { status: number; stdout: string; stderr: string };
    return { code: e.status, out: `${e.stdout}${e.stderr}` };
  }
}
const seed = (args: string[] = []) => run("scripts/seed-demo.mjs", { SEED_DEMO_DB_URL: appTestUrl(ownerUrl) }, args);
const purge = (args: string[] = []) => run("scripts/purge-demo.mjs", { PURGE_DEMO_DB_URL: ownerUrl }, args);
const count = async (where = "") => (await t.sql.unsafe(`select count(*)::int as n from opportunities ${where}`))[0].n as number;

describe("seed-demo.mjs", () => {
  it("refuses non-loopback URLs and writes nothing without --confirm", async () => {
    const remote = run("scripts/seed-demo.mjs", { SEED_DEMO_DB_URL: "postgres://crm_poc_app:x@db.example.invalid:5432/postgres" }, ["--confirm"]);
    expect(remote).toMatchObject({ code: 1 });
    expect(remote.out).toContain("refusing a non-loopback database");
    expect(seed().out).toContain("dry run");
    expect(await count()).toBe(0);
  });

  it("inserts once, as the application role, and every list gets its cases", async () => {
    expect(seed(["--confirm"]).out).toContain("inserted 2 contacts and 12 opportunities");
    expect(seed(["--confirm"]).out).toContain("already present");
    expect(await count("where title like '[syn-demo]%'")).toBe(12);
    const now = await referenceInstant(t.app);
    const sizes = Object.fromEntries(
      await Promise.all(FOLLOWUP_VIEWS.map(async (view) => [view, (await followupList(t.app, { view, filter: { kind: "all" }, page: 1 }, "nobody", now)).total])),
    );
    expect(sizes).toEqual({ vencidas: 4, abandonadas: 4, pendientes: 3, "sin-programar": 4 });
    // Manual activities carry past dates coherent with last_followup_at (the app itself never backdates, R-12).
    const [incoherent] = await t.sql`select count(*)::int as n from opportunities o where title like '[syn-demo]%' and last_followup_at is distinct from
      (select max(occurred_at) from activities a where a.opportunity_id = o.id and a.kind = 'manual')`;
    expect(incoherent.n).toBe(0);
  });
});

describe("purge-demo.mjs", () => {
  async function unmarkedDigest() {
    const [row] = await t.sql`select md5(coalesce(string_agg(o.id::text || o.title || coalesce(a.id::text, ''), ',' order by o.id, a.id), '')) as d
      from opportunities o left join activities a on a.opportunity_id = o.id where o.title not like '[syn-demo]%'`;
    return row.d as string;
  }

  beforeEach(async () => {
    seed(["--confirm"]);
    const [c] = await t.sql`insert into contacts (display_name) values ('[syn] Cliente real de prueba') returning id`;
    const [o] = await t.sql`insert into opportunities (contact_id, title) values (${c.id}, '[syn] Debe quedarse') returning id`;
    await t.sql`insert into activities (opportunity_id, kind, type, body) values (${o.id}, 'manual', 'nota', '[syn] queda')`;
  });

  it("dry run validates and prints the counts; a wrong confirmation deletes nothing", async () => {
    const dry = purge();
    expect(dry.code).toBe(0);
    const counts = /--confirm=(\S+)/.exec(dry.out)![1];
    expect(counts).toMatch(/^2c-12o-\d+a-4i$/);
    const wrong = purge(["--confirm=1c-1o-1a-1i"]);
    expect(wrong).toMatchObject({ code: 1 });
    expect(wrong.out).toContain("nothing deleted");
    expect(await count("where title like '[syn-demo]%'")).toBe(12);
  });

  it("aborts when a [syn-demo] contact has an unmarked opportunity or a non-synthetic identifier", async () => {
    const [demo] = await t.sql`select id from contacts where display_name like '[syn-demo]%' limit 1`;
    await t.sql`insert into opportunities (contact_id, title) values (${demo.id}, 'Oportunidad sin marca')`;
    const result = purge(["--confirm=x"]);
    expect(result).toMatchObject({ code: 1 });
    expect(result.out).toContain("are not marked");
    expect(await count("where title like '[syn-demo]%'")).toBe(12);
  });

  it("deletes exactly the marked set, keeps every other row and leaves both triggers enabled", async () => {
    const before = await unmarkedDigest();
    const counts = /--confirm=(\S+)/.exec(purge().out)![1];
    const done = purge([`--confirm=${counts}`]);
    expect(done.code).toBe(0);
    expect(done.out).toContain(`deleted ${counts}`);
    expect(await count("where title like '[syn-demo]%'")).toBe(0);
    expect((await t.sql`select count(*)::int as n from contacts where display_name like '[syn-demo]%'`)[0].n).toBe(0);
    expect(await unmarkedDigest()).toBe(before);
    const triggers = await t.sql`select tgname, tgenabled from pg_trigger where tgrelid = 'public.activities'::regclass and not tgisinternal order by tgname`;
    expect(triggers.map((r) => r.tgenabled)).toEqual(["O", "O"]);
    // The immutability is back: the owner still cannot delete the remaining activity.
    await expect(t.sql`delete from activities`).rejects.toMatchObject({ code: "23001" });
  });
});
