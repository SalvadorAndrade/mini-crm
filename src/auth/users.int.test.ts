// User administration (Sprint 012, R-16) against PostgreSQL as the least-privilege role crm_app_test with RLS: allowlist
// entries (validation, normalisation, duplicates), activation and deactivation with immediate effect on access, the
// actor re-checked inside the transaction, self and last-admin protection, races between admins, and the column grants.
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { openAppTestDb } from "../../test/db";
import { resolveAccess } from "./app-user";
import type { AuthIdentity } from "./rules";
import { addAllowlistUser, listUsers, parseNewUser, setUserActive } from "./users";

const t = openAppTestDb();
afterAll(() => t.close());
beforeEach(() => t.reset());

/** Fixture rows are infrastructure: inserted with the owner connection, as the allowlist script does. */
async function user(email: string, over: { role?: "admin" | "user"; active?: boolean; linked?: boolean } = {}) {
  const id = randomUUID();
  const authId = over.linked ? randomUUID() : null;
  await t.sql`insert into users (id, email, role, active, auth_user_id) values (${id}, ${email}, ${over.role ?? "user"}, ${over.active ?? true}, ${authId})`;
  return { id, authId };
}
const stateOf = async (id: string) => (await t.sql`select active from users where id = ${id}`)[0]?.active as boolean | undefined;
const countUsers = async () => (await t.sql`select count(*)::int as n from users`)[0].n as number;
const identity = (email: string, id: string): AuthIdentity => ({ id, email, emailConfirmed: true, tampered: false });

describe("parseNewUser", () => {
  it("normalises the address and accepts only the two fixed roles", () => {
    expect(parseNewUser("  Ana@Example.TEST ", "user")).toEqual({ ok: true, email: "ana@example.test", role: "user" });
    expect(parseNewUser("ana@example.test", "admin")).toMatchObject({ ok: true, role: "admin" });
    for (const bad of ["", "ana", "ana@", "@example.test", "ana@example", "a b@example.test", 42, null, `${"a".repeat(250)}@example.test`]) {
      expect(parseNewUser(bad, "user")).toEqual({ ok: false, kind: "invalid_email" });
    }
    for (const role of ["", "owner", "ADMIN", undefined]) expect(parseNewUser("ana@example.test", role)).toEqual({ ok: false, kind: "invalid_role" });
  });
});

describe("addAllowlistUser", () => {
  it("adds an active, unlinked entry with the chosen role", async () => {
    const admin = await user("admin@example.test", { role: "admin", linked: true });
    expect(await addAllowlistUser(t.app, admin.id, " New@Example.TEST ", "admin")).toEqual({ ok: true });
    const [row] = await t.sql`select role, active, auth_user_id, name from users where email = 'new@example.test'`;
    expect(row).toEqual({ role: "admin", active: true, auth_user_id: null, name: null });
  });

  it("rejects a duplicate address, whatever its case, without changing the existing row", async () => {
    const admin = await user("admin@example.test", { role: "admin", linked: true });
    const off = await user("off@example.test", { active: false, linked: true });
    expect(await addAllowlistUser(t.app, admin.id, "OFF@example.test", "admin")).toEqual({ ok: false, kind: "duplicate" });
    expect(await countUsers()).toBe(2);
    expect((await t.sql`select role, active from users where id = ${off.id}`)[0]).toEqual({ role: "user", active: false });
  });

  it("refuses a `user` or an inactive admin as actor and writes nothing", async () => {
    const plain = await user("plain@example.test", { linked: true });
    const formerAdmin = await user("former@example.test", { role: "admin", active: false, linked: true });
    expect(await addAllowlistUser(t.app, plain.id, "x@example.test", "admin")).toEqual({ ok: false, kind: "forbidden" });
    expect(await addAllowlistUser(t.app, formerAdmin.id, "x@example.test", "user")).toEqual({ ok: false, kind: "forbidden" });
    expect(await addAllowlistUser(t.app, randomUUID(), "x@example.test", "user")).toEqual({ ok: false, kind: "forbidden" });
    expect(await countUsers()).toBe(2);
  });

  it("validates before touching the database", async () => {
    const admin = await user("admin@example.test", { role: "admin", linked: true });
    expect(await addAllowlistUser(t.app, admin.id, "not-an-email", "user")).toEqual({ ok: false, kind: "invalid_email" });
    expect(await addAllowlistUser(t.app, admin.id, "x@example.test", "superadmin")).toEqual({ ok: false, kind: "invalid_role" });
    expect(await countUsers()).toBe(1);
  });

  it("concurrent adds of the same address leave exactly one row", async () => {
    const admin = await user("admin@example.test", { role: "admin", linked: true });
    const results = await Promise.all(Array.from({ length: 5 }, () => addAllowlistUser(t.app, admin.id, "same@example.test", "user")));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.kind === "duplicate")).toHaveLength(4);
    expect((await t.sql`select count(*)::int as n from users where email = 'same@example.test'`)[0].n).toBe(1);
  });
});

describe("setUserActive", () => {
  it("deactivation denies the next access check; reactivation restores it", async () => {
    const admin = await user("admin@example.test", { role: "admin", linked: true });
    const ana = await user("ana@example.test", { linked: true });
    const who = identity("ana@example.test", ana.authId!);
    expect(await resolveAccess(t.app, who)).toMatchObject({ ok: true });
    expect(await setUserActive(t.app, admin.id, ana.id, false)).toEqual({ ok: true });
    expect(await resolveAccess(t.app, who)).toEqual({ ok: false, reason: "inactive" });
    expect(await setUserActive(t.app, admin.id, ana.id, true)).toEqual({ ok: true });
    expect(await resolveAccess(t.app, who)).toMatchObject({ ok: true, entry: { id: ana.id } });
  });

  it("is idempotent when the user already has the requested state", async () => {
    const admin = await user("admin@example.test", { role: "admin", linked: true });
    const ana = await user("ana@example.test", { active: false });
    expect(await setUserActive(t.app, admin.id, ana.id, false)).toEqual({ ok: true });
    expect(await stateOf(ana.id)).toBe(false);
  });

  it("an admin cannot deactivate their own account", async () => {
    const admin = await user("admin@example.test", { role: "admin", linked: true });
    await user("other-admin@example.test", { role: "admin", linked: true });
    expect(await setUserActive(t.app, admin.id, admin.id, false)).toEqual({ ok: false, kind: "self" });
    expect(await stateOf(admin.id)).toBe(true);
  });

  it("a `user` or an inactive admin cannot activate or deactivate anyone, themselves included", async () => {
    const admin = await user("admin@example.test", { role: "admin", linked: true });
    const plain = await user("plain@example.test", { linked: true });
    const off = await user("off@example.test", { active: false });
    const former = await user("former@example.test", { role: "admin", active: false, linked: true });
    expect(await setUserActive(t.app, plain.id, admin.id, false)).toEqual({ ok: false, kind: "forbidden" });
    expect(await setUserActive(t.app, plain.id, off.id, true)).toEqual({ ok: false, kind: "forbidden" });
    expect(await setUserActive(t.app, former.id, off.id, true)).toEqual({ ok: false, kind: "forbidden" });
    expect(await setUserActive(t.app, former.id, former.id, true)).toEqual({ ok: false, kind: "self" });
    expect([await stateOf(admin.id), await stateOf(off.id), await stateOf(former.id)]).toEqual([true, false, false]);
  });

  it("reports an unknown target", async () => {
    const admin = await user("admin@example.test", { role: "admin", linked: true });
    expect(await setUserActive(t.app, admin.id, randomUUID(), false)).toEqual({ ok: false, kind: "not_found" });
  });

  it("one admin may deactivate another while another admin stays active", async () => {
    const a = await user("a@example.test", { role: "admin", linked: true });
    const b = await user("b@example.test", { role: "admin", linked: true });
    expect(await setUserActive(t.app, a.id, b.id, false)).toEqual({ ok: true });
    // b is no longer an admin in effect: it cannot act back, so a, the last active admin, stays.
    expect(await setUserActive(t.app, b.id, a.id, false)).toEqual({ ok: false, kind: "forbidden" });
    expect(await stateOf(a.id)).toBe(true);
  });

  it("two admins deactivating each other at the same time always leave one active admin", async () => {
    for (let round = 0; round < 10; round++) {
      await t.reset();
      const a = await user(`a${round}@example.test`, { role: "admin", linked: true });
      const b = await user(`b${round}@example.test`, { role: "admin", linked: true });
      const results = await Promise.all([setUserActive(t.app, a.id, b.id, false), setUserActive(t.app, b.id, a.id, false)]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.filter((r) => !r.ok && r.kind === "forbidden")).toHaveLength(1);
      expect((await t.sql`select count(*)::int as n from users where role = 'admin' and active`)[0].n).toBe(1);
    }
  });

  it("lists every entry with role, state and link, without exposing the Auth id", async () => {
    await user("b@example.test", { role: "admin", linked: true });
    await user("a@example.test", { active: false });
    const rows = await listUsers(t.app);
    expect(rows.map((r) => [r.email, r.role, r.active, r.linked])).toEqual([
      ["a@example.test", "user", false, false],
      ["b@example.test", "admin", true, true],
    ]);
    expect(Object.keys(rows[0])).not.toContain("authUserId");
  });
});

describe("crm_app_test privileges on users", () => {
  it("may insert only id, email and role: never a linked, inactive or named row, and never delete", async () => {
    const denied = async (query: Promise<unknown>) => expect(query).rejects.toMatchObject({ code: "42501" });
    await denied(t.appSql`insert into users (id, email, role, auth_user_id) values (${randomUUID()}, 'x@example.test', 'user', ${randomUUID()})`);
    await denied(t.appSql`insert into users (id, email, role, active) values (${randomUUID()}, 'x@example.test', 'user', false)`);
    await denied(t.appSql`insert into users (id, email, role, name) values (${randomUUID()}, 'x@example.test', 'user', 'x')`);
    await denied(t.appSql`update users set role = 'admin'`);
    await denied(t.appSql`delete from users`);
    expect(await countUsers()).toBe(0);
  });
});
