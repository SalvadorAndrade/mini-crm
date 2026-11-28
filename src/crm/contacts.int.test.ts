// Contacts against a real PostgreSQL (TEST_DATABASE_URL): normalization, uniqueness without merging (R-06), races,
// optimistic concurrency and the CHECK constraints of migration 0002 (sprint-003.md §8.2). Synthetic data only.
import { randomUUID } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { openTestDb } from "../../test/db";
import { createContact, getContact, listContacts, parseContactInput, updateContact, type ContactInput } from "./contacts";

const t = openTestDb();
afterAll(() => t.close());
let actor: string;
beforeEach(async () => {
  await t.reset();
  actor = randomUUID();
  await t.sql`insert into users (id, email, name) values (${actor}, 'actor@example.test', '[syn] Actor')`;
});

const input = (over: Partial<Record<keyof ContactInput, string>> = {}) => {
  const parsed = parseContactInput({ displayName: "[syn] Ana Ruiz", company: "", email: "", phone: "", ...over });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.errors));
  return parsed.input;
};

async function create(over: Partial<Record<keyof ContactInput, string>> = {}) {
  const result = await createContact(t.db, input(over), actor);
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result.id;
}

describe("createContact", () => {
  it("persists normalized email and phone as primary identifiers (AC-CON-01)", async () => {
    const id = await create({ email: " Ana@Example.TEST ", phone: "55 0000 1234", company: " Ejemplo  SA " });
    const contact = await getContact(t.db, id);
    expect(contact).toMatchObject({ displayName: "[syn] Ana Ruiz", company: "Ejemplo SA", email: "ana@example.test", phone: "+525500001234", version: 1 });
    expect(contact?.createdByName).toBe("[syn] Actor");
  });

  it("rejects an identifier owned by another contact, reports the owner and creates nothing (R-06)", async () => {
    const owner = await create({ email: "ana@example.test" });
    const result = await createContact(t.db, input({ displayName: "[syn] Otra", email: "ANA@example.test" }), actor);
    expect(result).toEqual({ ok: false, kind: "duplicate", field: "email", ownerId: owner, ownerName: "[syn] Ana Ruiz" });
    const [{ n }] = await t.sql`select count(*)::int as n from contacts`;
    expect(n).toBe(1);
  });

  it("reports the phone owner as well", async () => {
    const owner = await create({ phone: "+52 1 55 0000 1234" });
    expect(await createContact(t.db, input({ phone: "5500001234" }), actor)).toMatchObject({ kind: "duplicate", field: "phone", ownerId: owner });
  });

  it("two concurrent creations with the same new email: one contact, the other gets the duplicate, no error", async () => {
    const results = await Promise.all(
      Array.from({ length: 4 }, (_, i) => createContact(t.db, input({ displayName: `[syn] Racer ${i}`, email: "race@example.test" }), actor)),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.kind === "duplicate")).toHaveLength(3);
    const [{ n }] = await t.sql`select count(*)::int as n from contacts`;
    expect(n).toBe(1);
    // Concurrent transactions: a margin for a slow local Docker host (sprint-003 evidence); a deadlock would fail fast.
  }, 15_000);

  it("never merges contacts with the same name and no shared identifiers (AC-CON-04)", async () => {
    const a = await create({ email: "uno@example.test" });
    const b = await create({ email: "dos@example.test" });
    const c = await create();
    expect(new Set([a, b, c]).size).toBe(3);
  });

  it("allows a contact without email or phone (D-003-3)", async () => {
    const contact = await getContact(t.db, await create());
    expect(contact).toMatchObject({ email: null, phone: null, identifiers: [] });
  });
});

describe("updateContact", () => {
  it("replaces the primary identifiers and bumps the version", async () => {
    const id = await create({ email: "old@example.test", phone: "5500001234" });
    const result = await updateContact(t.db, id, 1, input({ displayName: "[syn] Ana R.", email: "new@example.test", phone: "" }));
    expect(result).toEqual({ ok: true, id });
    expect(await getContact(t.db, id)).toMatchObject({ displayName: "[syn] Ana R.", email: "new@example.test", phone: null, version: 2 });
    // The old email is free again for another contact.
    expect(await createContact(t.db, input({ email: "old@example.test" }), actor)).toMatchObject({ ok: true });
  });

  it("keeps unchanged identifiers and is a no-op for them", async () => {
    const id = await create({ email: "same@example.test" });
    expect(await updateContact(t.db, id, 1, input({ email: "same@example.test", company: "X" }))).toEqual({ ok: true, id });
    expect((await getContact(t.db, id))?.identifiers).toEqual([{ type: "email", value: "same@example.test", isPrimary: true }]);
  });

  it("a stale version gets a conflict and writes nothing (optimistic concurrency)", async () => {
    const id = await create();
    expect(await updateContact(t.db, id, 1, input({ company: "Primera" }))).toMatchObject({ ok: true });
    expect(await updateContact(t.db, id, 1, input({ company: "Segunda" }))).toEqual({ ok: false, kind: "conflict" });
    expect(await getContact(t.db, id)).toMatchObject({ company: "Primera", version: 2 });
  });

  it("simultaneous edits with the same version: exactly one wins", async () => {
    const id = await create();
    const results = await Promise.all(["A", "B", "C"].map((c) => updateContact(t.db, id, 1, input({ company: c }))));
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.filter((r) => !r.ok && r.kind === "conflict")).toHaveLength(2);
  });

  it("taking another contact's email is rejected and rolls back the whole edit", async () => {
    await create({ email: "taken@example.test" });
    const id = await create({ displayName: "[syn] Beto", email: "beto@example.test" });
    expect(await updateContact(t.db, id, 1, input({ displayName: "[syn] Cambiado", email: "taken@example.test" }))).toMatchObject({ kind: "duplicate", field: "email" });
    expect(await getContact(t.db, id)).toMatchObject({ displayName: "[syn] Beto", email: "beto@example.test", version: 1 });
  });

  it("an unknown id is not found", async () => {
    expect(await updateContact(t.db, randomUUID(), 1, input())).toEqual({ ok: false, kind: "not_found" });
  });
});

describe("listContacts", () => {
  it("finds by name or company substring and by exact normalized identifier, never by partial email", async () => {
    await create({ displayName: "[syn] Ana Ruiz", email: "ana@example.test" });
    await create({ displayName: "[syn] Beto", company: "Grupo 100%", phone: "5500001234" });
    const names = async (q: string) => (await listContacts(t.db, { q })).rows.map((r) => r.displayName);
    expect(await names("ruiz")).toEqual(["[syn] Ana Ruiz"]);
    expect(await names("100%")).toEqual(["[syn] Beto"]);
    expect(await names("ANA@example.test")).toEqual(["[syn] Ana Ruiz"]);
    expect(await names("55 0000 1234")).toEqual(["[syn] Beto"]);
    expect(await names("ana@exam")).toEqual([]);
    expect(await names("_")).toEqual([]);
  });

  it("paginates 25 per page with the real total", async () => {
    for (let i = 0; i < 27; i++) await create({ displayName: `[syn] C${i}` });
    const first = await listContacts(t.db, { page: 1 });
    const second = await listContacts(t.db, { page: 2 });
    expect([first.rows.length, second.rows.length, first.total, first.pages]).toEqual([25, 2, 27, 2]);
    expect(new Set([...first.rows, ...second.rows].map((r) => r.id)).size).toBe(27);
    // «Registrado» (Sprint 014, T9) comes in the same row, newest first, without another query per contact.
    const dates = [...first.rows, ...second.rows].map((r) => r.createdAt.getTime());
    expect(dates.every((d, i) => i === 0 || d <= dates[i - 1])).toBe(true);
  });
});

describe("PostgreSQL constraints (migration 0002), bypassing the application", () => {
  async function contactId() {
    const [row] = await t.sql`insert into contacts (display_name) values ('[syn] Raw') returning id`;
    return row.id as string;
  }
  async function insertIdentifier(type: string, value: string, isPrimary = false) {
    const cid = await contactId();
    return t.sql`insert into contact_identifiers (contact_id, type, value_normalized, is_primary) values (${cid}, ${type}, ${value}, ${isPrimary})`;
  }
  const local254 = `${"a".repeat(254 - "@example.test".length)}@example.test`;

  it.each(["ana.ruiz+crm@example.test", local254])("accepts the email %#", async (value) => {
    await expect(insertIdentifier("email", value)).resolves.toBeDefined();
  });

  it.each([
    "a@b@example.test",
    "ana ruiz@example.test",
    "ana@example .test",
    " ana@example.test",
    "ana@example.test ",
    "Ana@Example.test",
    "@example.test",
    "ana@",
    `a${local254}`,
  ])("rejects the email %j (23514)", async (value) => {
    await expect(insertIdentifier("email", value)).rejects.toMatchObject({ code: "23514" });
  });

  it.each(["5500001234", "+5500", "+0525500001234", "+52 5500001234"])("rejects the phone %j", async (value) => {
    await expect(insertIdentifier("phone", value)).rejects.toMatchObject({ code: "23514" });
  });

  it("rejects a duplicated identifier and a second primary of the same type", async () => {
    await insertIdentifier("email", "dup@example.test");
    await expect(insertIdentifier("email", "dup@example.test")).rejects.toMatchObject({ code: "23505" });
    const cid = await contactId();
    await t.sql`insert into contact_identifiers (contact_id, type, value_normalized, is_primary) values (${cid}, 'email', 'p1@example.test', true)`;
    await expect(
      t.sql`insert into contact_identifiers (contact_id, type, value_normalized, is_primary) values (${cid}, 'email', 'p2@example.test', true)`,
    ).rejects.toMatchObject({ code: "23505" });
  });

  it("rejects empty names and titles", async () => {
    await expect(t.sql`insert into contacts (display_name) values ('   ')`).rejects.toMatchObject({ code: "23514" });
    const cid = await contactId();
    await expect(t.sql`insert into opportunities (contact_id, title) values (${cid}, '')`).rejects.toMatchObject({ code: "23514" });
  });

  it("does not delete a contact that has opportunities (RESTRICT, R-13)", async () => {
    const cid = await contactId();
    await t.sql`insert into opportunities (contact_id, title) values (${cid}, '[syn] Op')`;
    await expect(t.sql`delete from contacts where id = ${cid}`).rejects.toMatchObject({ code: "23503" });
  });
});
