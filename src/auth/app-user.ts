// Allowlist lookups and the explicit link between public.users and the Supabase Auth user (auth_user_id).
import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "@/db/client";
import { users } from "@/db/schema";
import { decideAccess, decideLink, normalizeEmail, type AccessDecision, type AuthIdentity, type AuthMethod } from "./rules";

const entryColumns = {
  id: users.id,
  email: users.email,
  authUserId: users.authUserId,
  active: users.active,
  role: users.role,
  name: users.name,
};

async function byAuthId(db: Db, authUserId: string) {
  const [row] = await db.select(entryColumns).from(users).where(eq(users.authUserId, authUserId)).limit(1);
  return row;
}

async function byEmail(db: Db, email: string) {
  const [row] = await db.select(entryColumns).from(users).where(eq(users.email, normalizeEmail(email))).limit(1);
  return row;
}

export async function resolveAccess(db: Db, identity: AuthIdentity): Promise<AccessDecision> {
  return decideAccess(identity, await byAuthId(db, identity.id));
}

/** The link decision without writing anything: checked before the password is changed and other sessions revoked. */
export async function checkLink(db: Db, identity: AuthIdentity, amr: readonly AuthMethod[] | undefined): Promise<AccessDecision> {
  const nowS = Math.floor(Date.now() / 1000);
  return decideLink(identity, amr, nowS, await byAuthId(db, identity.id), identity.email ? await byEmail(db, identity.email) : undefined);
}

/** Links on the first password set from the email link; idempotent for the same Supabase user. */
export async function linkAuthUser(db: Db, identity: AuthIdentity, amr: readonly AuthMethod[] | undefined): Promise<AccessDecision> {
  const decision = await checkLink(db, identity, amr);
  if (!decision.ok || decision.entry.authUserId === identity.id) return decision;
  // Conditional update: a concurrent link to another Supabase user leaves the row untouched (0 rows) and is denied.
  const [linked] = await db
    .update(users)
    .set({ authUserId: identity.id })
    .where(and(eq(users.id, decision.entry.id), isNull(users.authUserId), eq(users.active, true)))
    .returning(entryColumns);
  if (linked) return { ok: true, entry: linked };
  const again = await byAuthId(db, identity.id);
  return again?.active ? { ok: true, entry: again } : { ok: false, reason: "link_conflict" };
}
