// Identity of signup and purchase events (Esp. §6, sprint-007.md D-007-2): external_account_id, then email, then phone; never
// by name. A match whose contact belongs to another source-system account, or identifiers pointing at different contacts,
// keep the highest-priority match and flag a conflict; nothing is merged or reassigned. Existing contacts get no new
// identifiers (as D-005-5); an unassigned contact receives the account when there is no conflict.
import { and, eq } from "drizzle-orm";
import { contactIdentifiers, contacts } from "@/db/schema";
import type { Tx } from "@/crm/opportunities";

export type AccountIdentity = {
  externalAccountId: string;
  email: string | null;
  phone: string | null;
  name: string | null;
  company: string | null;
  source: "signup" | "purchase";
};

/** contact: the chosen contact; owned: it belongs to this account (effects may apply); conflict: needs_review. */
export type ResolvedAccount = { id: string; owned: boolean; conflict: boolean; created: boolean };

async function ownerOf(tx: Tx, type: "email" | "phone", value: string | null) {
  if (!value) return null;
  const [row] = await tx
    .select({ id: contacts.id, externalAccountId: contacts.externalAccountId })
    .from(contactIdentifiers)
    .innerJoin(contacts, eq(contacts.id, contactIdentifiers.contactId))
    .where(and(eq(contactIdentifiers.type, type), eq(contactIdentifiers.valueNormalized, value)));
  return row ?? null;
}

export async function resolveAccountContact(tx: Tx, who: AccountIdentity): Promise<ResolvedAccount> {
  const [byAccount] = await tx.select({ id: contacts.id }).from(contacts).where(eq(contacts.externalAccountId, who.externalAccountId));
  const byEmail = await ownerOf(tx, "email", who.email);
  const byPhone = await ownerOf(tx, "phone", who.phone);

  if (byAccount) {
    const conflict = [byEmail, byPhone].some((m) => m && m.id !== byAccount.id);
    return { id: byAccount.id, owned: true, conflict, created: false };
  }
  const matched = byEmail ?? byPhone;
  if (matched) {
    const otherAccount = matched.externalAccountId !== null && matched.externalAccountId !== who.externalAccountId;
    const split = Boolean(byEmail && byPhone && byEmail.id !== byPhone.id);
    if (otherAccount || split) return { id: matched.id, owned: false, conflict: true, created: false };
    await tx.update(contacts).set({ externalAccountId: who.externalAccountId, updatedAt: new Date() }).where(eq(contacts.id, matched.id));
    return { id: matched.id, owned: true, conflict: false, created: false };
  }

  const [row] = await tx
    .insert(contacts)
    .values({ displayName: who.name ?? who.email ?? who.phone ?? `Cuenta ${who.externalAccountId}`, company: who.company, externalAccountId: who.externalAccountId })
    .returning({ id: contacts.id });
  const identifiers = (["email", "phone"] as const).flatMap((type) => {
    const value = who[type];
    return value ? [{ contactId: row.id, type, valueNormalized: value, isPrimary: true, source: who.source }] : [];
  });
  if (identifiers.length) await tx.insert(contactIdentifiers).values(identifiers);
  return { id: row.id, owned: true, conflict: false, created: true };
}
