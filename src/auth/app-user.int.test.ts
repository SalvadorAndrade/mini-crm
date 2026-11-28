// Allowlist linking against a real PostgreSQL (TEST_DATABASE_URL): conditional update, idempotency and races.
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { openTestDb } from "../../test/db";
import { linkAuthUser, resolveAccess } from "./app-user";
import type { AuthIdentity } from "./rules";
import { deactivateUser } from "./users";

const t = openTestDb();
afterAll(() => t.close());
beforeEach(() => t.reset());

const nowS = () => Math.floor(Date.now() / 1000);
const emailLink = () => [{ method: "email/signup", timestamp: nowS() - 5 }];
const identity = (email: string, id = randomUUID()): AuthIdentity => ({ id, email, emailConfirmed: true, tampered: false });

async function allow(email: string, over: { role?: "admin" | "user"; active?: boolean } = {}) {
  const id = randomUUID();
  await t.sql`insert into users (id, email, role, active) values (${id}, ${email}, ${over.role ?? "user"}, ${over.active ?? true})`;
  return id;
}
const authIdOf = async (rowId: string) => (await t.sql`select auth_user_id from users where id = ${rowId}`)[0].auth_user_id as string | null;

describe("linkAuthUser", () => {
  it("links an active, unlinked row from an email-link session and grants access afterwards", async () => {
    const row = await allow("ana@example.test", { role: "admin" });
    const who = identity("ana@example.test");
    const linked = await linkAuthUser(t.db, who, emailLink());
    expect(linked).toMatchObject({ ok: true, entry: { id: row, role: "admin", authUserId: who.id } });
    expect(await authIdOf(row)).toBe(who.id);
    expect(await resolveAccess(t.db, who)).toMatchObject({ ok: true, entry: { id: row } });
  });

  it("normalizes the address from Supabase Auth", async () => {
    const row = await allow("ana@example.test");
    expect(await linkAuthUser(t.db, identity("  Ana@Example.TEST "), emailLink())).toMatchObject({ ok: true, entry: { id: row } });
  });

  it("is idempotent for the same Supabase user", async () => {
    const row = await allow("ana@example.test");
    const who = identity("ana@example.test");
    await linkAuthUser(t.db, who, emailLink());
    expect(await linkAuthUser(t.db, who, emailLink())).toMatchObject({ ok: true, entry: { id: row } });
  });

  it("never links from a password session, an unconfirmed email, an inactive row or an unknown address", async () => {
    const row = await allow("ana@example.test");
    await allow("off@example.test", { active: false });
    expect(await linkAuthUser(t.db, identity("ana@example.test"), [{ method: "password", timestamp: nowS() }])).toEqual({ ok: false, reason: "not_email_link" });
    expect(await linkAuthUser(t.db, { ...identity("ana@example.test"), emailConfirmed: false }, emailLink())).toEqual({ ok: false, reason: "email_unverified" });
    expect(await linkAuthUser(t.db, identity("off@example.test"), emailLink())).toEqual({ ok: false, reason: "inactive" });
    expect(await linkAuthUser(t.db, identity("nobody@example.test"), emailLink())).toEqual({ ok: false, reason: "not_allowlisted" });
    expect(await authIdOf(row)).toBeNull();
  });

  it("refuses an address already bound to another Supabase user", async () => {
    const row = await allow("ana@example.test");
    const first = identity("ana@example.test");
    await linkAuthUser(t.db, first, emailLink());
    expect(await linkAuthUser(t.db, identity("ana@example.test"), emailLink())).toEqual({ ok: false, reason: "link_conflict" });
    expect(await authIdOf(row)).toBe(first.id);
  });

  it("a linked Supabase user stays on its own row even if its email now matches another entry", async () => {
    const mine = await allow("ana@example.test");
    const other = await allow("bea@example.test");
    const who = identity("ana@example.test");
    await linkAuthUser(t.db, who, emailLink());
    expect(await linkAuthUser(t.db, { ...who, email: "bea@example.test" }, emailLink())).toMatchObject({ ok: true, entry: { id: mine } });
    expect(await authIdOf(other)).toBeNull();
  });

  it("concurrent links of two Supabase users to one row: exactly one wins, ten rounds", async () => {
    for (let round = 0; round < 10; round++) {
      await t.reset();
      const row = await allow("ana@example.test");
      const a = identity("ana@example.test");
      const b = identity("ana@example.test");
      const results = await Promise.all([linkAuthUser(t.db, a, emailLink()), linkAuthUser(t.db, b, emailLink())]);
      const winners = results.filter((r) => r.ok);
      expect(winners).toHaveLength(1);
      expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, reason: "link_conflict" }]);
      const winnerId = winners[0].ok ? winners[0].entry.authUserId : null;
      expect(await authIdOf(row)).toBe(winnerId);
    }
  });

  it("concurrent links of the same Supabase user (double submit) all succeed, ten rounds", async () => {
    for (let round = 0; round < 10; round++) {
      await t.reset();
      const row = await allow("ana@example.test");
      const who = identity("ana@example.test");
      const results = await Promise.all(Array.from({ length: 5 }, () => linkAuthUser(t.db, who, emailLink())));
      expect(results.filter((r) => !r.ok)).toEqual([]);
      expect(await authIdOf(row)).toBe(who.id);
    }
  });
});

describe("resolveAccess and deactivateUser", () => {
  it("rejects an identity without a linked row, and a deactivated one on the next check", async () => {
    const row = await allow("ana@example.test");
    const who = identity("ana@example.test");
    expect(await resolveAccess(t.db, who)).toEqual({ ok: false, reason: "not_allowlisted" });
    await linkAuthUser(t.db, who, emailLink());
    await deactivateUser(t.db, row);
    expect(await resolveAccess(t.db, who)).toEqual({ ok: false, reason: "inactive" });
    expect(await linkAuthUser(t.db, who, emailLink())).toEqual({ ok: false, reason: "inactive" });
  });
});
