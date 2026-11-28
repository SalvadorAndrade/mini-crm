// Migration 0003 applied over a 0002 database that already has data (sprint-004.md §5.1.1, checks 2–4). Infrastructure
// test: it creates and drops its own disposable database with the owner role. "From scratch" is the global setup.
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres, { type Sql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ownerUrl = process.env.TEST_DATABASE_URL!;
const dbName = `crm_mig_${process.pid}_${Date.now()}`;
const admin = postgres(ownerUrl, { max: 1, onnotice: () => {} });
let sql: Sql;
let folder0002: string;

const activitiesDigest = async () =>
  (
    await sql`select count(*)::int as n,
      md5(coalesce(string_agg(id::text || type::text || coalesce(body, '') || occurred_at::text, ',' order by id), '')) as digest
      from activities`
  )[0];
const createdAts = async () => (await sql`select id, created_at::text as created_at from opportunities order by id`).map((r) => `${r.id}|${r.created_at}`);

beforeAll(async () => {
  await admin.unsafe(`create database ${dbName}`);
  const url = new URL(ownerUrl);
  url.pathname = `/${dbName}`;
  sql = postgres(url.toString(), { max: 1, onnotice: () => {} });
  // A copy of the migrations folder whose journal stops at 0002.
  folder0002 = mkdtempSync(join(tmpdir(), "crm-mig-"));
  cpSync("drizzle", folder0002, { recursive: true });
  const journalPath = join(folder0002, "meta", "_journal.json");
  const journal = JSON.parse(readFileSync(journalPath, "utf8"));
  journal.entries = journal.entries.filter((e: { tag: string }) => e.tag <= "0002_business_tables");
  writeFileSync(journalPath, JSON.stringify(journal));
  await migrate(drizzle(sql), { migrationsFolder: folder0002 });
});

afterAll(async () => {
  await sql?.end();
  await admin.unsafe(`drop database if exists ${dbName} with (force)`);
  await admin.end();
  rmSync(folder0002, { recursive: true, force: true });
});

describe("migration 0003 over 0002 with data", () => {
  it("keeps activities, created_at, triggers and makes the new types usable", async () => {
    await sql`insert into users (id, email, name) values ('u-mig', 'mig@example.test', '[syn] Migración')`;
    const [c] = await sql`insert into contacts (display_name) values ('[syn] Cliente migración') returning id`;
    const opps = await sql`insert into opportunities (contact_id, title, stage, created_at)
      values (${c.id}, '[syn] Abierta', 'nueva', now() - interval '20 days'), (${c.id}, '[syn] Contactada', 'contactada', now() - interval '3 days')
      returning id`;
    for (const o of opps) {
      await sql`insert into activities (opportunity_id, kind, type, metadata, created_by) values
        (${o.id}, 'system', 'created', '{"source":"manual"}', 'u-mig'),
        (${o.id}, 'system', 'stage_changed', '{"from":"nueva","to":"contactada"}', 'u-mig'),
        (${o.id}, 'system', 'owner_changed', '{"from_user_id":null,"to_user_id":"u-mig"}', 'u-mig')`;
    }
    const before = { activities: await activitiesDigest(), createdAt: await createdAts() };

    await migrate(drizzle(sql), { migrationsFolder: "./drizzle" });

    expect(await activitiesDigest()).toEqual(before.activities);
    expect(await createdAts()).toEqual(before.createdAt);
    const [cols] = await sql`select count(*)::int as n from opportunities
      where next_contact_at is null and last_followup_at is null and lost_reason is null and lost_at is null and won_at is null`;
    expect(cols.n).toBe(2);
    const triggers = await sql`select tgname, tgenabled from pg_trigger where tgrelid = 'public.activities'::regclass and not tgisinternal order by tgname`;
    expect(triggers.map((t) => [t.tgname, t.tgenabled])).toEqual([
      ["activities_immutable", "O"],
      ["activities_no_truncate", "O"],
    ]);

    // Every new value is usable after the migration commits; the constraints reject invalid combinations (23514).
    const id = opps[0].id;
    for (const type of ["nota", "llamada", "correo", "mensaje", "reunion", "otra"]) {
      await sql`insert into activities (opportunity_id, kind, type, body) values (${id}, 'manual', ${type}, '[syn] seguimiento')`;
    }
    await sql`insert into activities (opportunity_id, kind, type, metadata) values (${id}, 'system', 'next_contact_changed', '{"from":null,"to":null}')`;
    await sql`insert into activities (opportunity_id, kind, type, body) values (${id}, 'system', 'closed_lost', '[syn] motivo')`;
    await sql`insert into activities (opportunity_id, kind, type, body) values (${id}, 'system', 'reopened', '[syn] nota')`;
    await expect(sql`insert into activities (opportunity_id, kind, type) values (${id}, 'manual', 'nota')`).rejects.toMatchObject({ code: "23514" });
    await expect(sql`insert into activities (opportunity_id, kind, type, body) values (${id}, 'system', 'nota', 'x')`).rejects.toMatchObject({ code: "23514" });
  });
});
