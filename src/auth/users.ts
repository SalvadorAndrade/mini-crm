// User administration (Sprint 012, auth §4): allowlist entries, deactivation and reactivation. Every write re-checks, in
// the same transaction, that the actor is still an active admin, so a demoted or deactivated admin cannot act on a
// session that passed the page guard a moment earlier.
import { and, asc, eq, or, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { users } from "@/db/schema";
import { normalizeEmail } from "./rules";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
export type Role = "admin" | "user";

export type AdminUserRow = { id: string; email: string; name: string | null; role: Role; active: boolean; linked: boolean; createdAt: Date };

export type AdminWriteResult =
  | { ok: true }
  | { ok: false; kind: "forbidden" | "invalid_email" | "invalid_role" | "duplicate" | "not_found" | "self" | "last_admin" };

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function parseNewUser(rawEmail: unknown, rawRole: unknown): { ok: true; email: string; role: Role } | Extract<AdminWriteResult, { ok: false }> {
  const email = typeof rawEmail === "string" ? normalizeEmail(rawEmail) : "";
  if (email.length > 254 || !EMAIL.test(email)) return { ok: false, kind: "invalid_email" };
  if (rawRole !== "admin" && rawRole !== "user") return { ok: false, kind: "invalid_role" };
  return { ok: true, email, role: rawRole };
}

/** Deactivates a user: the guard rejects their next request even while a Supabase session survives (DC-05). */
export async function deactivateUser(db: Db | Tx, userId: string): Promise<void> {
  await db.update(users).set({ active: false }).where(eq(users.id, userId));
}

export async function listUsers(db: Db): Promise<AdminUserRow[]> {
  return db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      role: users.role,
      active: users.active,
      linked: sql<boolean>`${users.authUserId} is not null`,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(asc(users.email));
}

/** Shared by every admin write (users, sale review): the actor is re-checked inside the writing transaction. */
export async function isActiveAdmin(tx: Tx, id: string): Promise<boolean> {
  const [row] = await tx.select({ id: users.id }).from(users).where(and(eq(users.id, id), eq(users.role, "admin"), eq(users.active, true))).for("share");
  return Boolean(row);
}

/**
 * Adds an allowlist entry (active, unlinked). It does not create a Supabase Auth user nor send an invitation: the owner
 * signs up from /signup (DC-17). Only id, email and role are written, matching the column-level INSERT grant.
 */
export async function addAllowlistUser(db: Db, actorId: string, rawEmail: unknown, rawRole: unknown): Promise<AdminWriteResult> {
  const parsed = parseNewUser(rawEmail, rawRole);
  if (!parsed.ok) return parsed;
  return db.transaction(async (tx): Promise<AdminWriteResult> => {
    if (!(await isActiveAdmin(tx, actorId))) return { ok: false, kind: "forbidden" };
    const inserted = await tx.execute(
      sql`insert into users (id, email, role) values (${crypto.randomUUID()}, ${parsed.email}, ${parsed.role}) on conflict (email) do nothing returning id`,
    );
    return inserted.length === 1 ? { ok: true } : { ok: false, kind: "duplicate" };
  });
}

/**
 * Activates or deactivates another user. The actor, the target and every active admin are locked in id order, so two
 * admins deactivating each other at the same time serialise and the second one sees that only one admin is left.
 */
export async function setUserActive(db: Db, actorId: string, targetId: string, active: boolean): Promise<AdminWriteResult> {
  if (actorId === targetId) return { ok: false, kind: "self" };
  return db.transaction(async (tx): Promise<AdminWriteResult> => {
    const locked = await tx
      .select({ id: users.id, role: users.role, active: users.active })
      .from(users)
      .where(or(eq(users.id, actorId), eq(users.id, targetId), and(eq(users.role, "admin"), eq(users.active, true))))
      .orderBy(asc(users.id))
      .for("update");
    const actor = locked.find((u) => u.id === actorId);
    const target = locked.find((u) => u.id === targetId);
    if (!actor || actor.role !== "admin" || !actor.active) return { ok: false, kind: "forbidden" };
    if (!target) return { ok: false, kind: "not_found" };
    if (target.active === active) return { ok: true };
    if (active) {
      await tx.update(users).set({ active: true }).where(eq(users.id, targetId));
      return { ok: true };
    }
    const otherAdmins = locked.filter((u) => u.role === "admin" && u.active && u.id !== targetId).length;
    if (target.role === "admin" && otherAdmins === 0) return { ok: false, kind: "last_admin" };
    await deactivateUser(tx, targetId);
    return { ok: true };
  });
}
