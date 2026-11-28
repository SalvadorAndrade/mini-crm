// Contacts and their normalized identifiers (sprint-003.md §5.3, R-06). An identifier belongs to exactly one contact:
// a clash is reported with the owner, never merged or reassigned. Contacts are never matched by name.
import { and, asc, count, desc, eq, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { attributions, contactIdentifiers, contacts, opportunities, sales, users } from "@/db/schema";
import { isUniqueViolation } from "./db-errors";
import { normalizeEmail, normalizePhone } from "./normalize";
import { OPEN_STAGES, optionalText, requiredText } from "./rules";

export type IdentifierType = "email" | "phone";
export type ContactInput = { displayName: string; company: string | null; email: string | null; phone: string | null };
export type ContactField = keyof ContactInput;
export type FieldErrors = Partial<Record<ContactField, string>>;

export type ContactWriteResult =
  | { ok: true; id: string }
  | { ok: false; kind: "invalid"; errors: FieldErrors }
  | { ok: false; kind: "duplicate"; field: IdentifierType; ownerId: string; ownerName: string }
  | { ok: false; kind: "conflict" }
  | { ok: false; kind: "not_found" };

const IDENTIFIER_KEY = "contact_identifiers_type_value_key";
export const CONTACTS_PAGE_SIZE = 25;

/** Server-side validation and normalization of the contact form. */
export function parseContactInput(raw: Record<ContactField, string>): { ok: true; input: ContactInput } | { ok: false; errors: FieldErrors } {
  const errors: FieldErrors = {};
  const name = requiredText(raw.displayName, "el nombre");
  const company = optionalText(raw.company);
  const email = normalizeEmail(raw.email);
  const phone = normalizePhone(raw.phone);
  if (!name.ok) errors.displayName = name.error;
  if (!company.ok) errors.company = company.error;
  if (!email.ok) errors.email = email.error;
  if (!phone.ok) errors.phone = phone.error;
  if (!name.ok || !company.ok || !email.ok || !phone.ok) return { ok: false, errors };
  return { ok: true, input: { displayName: name.value, company: company.value, email: email.value, phone: phone.value } };
}

async function findOwner(db: Db, type: IdentifierType, value: string) {
  const [row] = await db
    .select({ id: contacts.id, name: contacts.displayName })
    .from(contactIdentifiers)
    .innerJoin(contacts, eq(contacts.id, contactIdentifiers.contactId))
    .where(and(eq(contactIdentifiers.type, type), eq(contactIdentifiers.valueNormalized, value)))
    .limit(1);
  return row;
}

/** After a unique violation (possibly a race), reports which identifier is taken and by whom. */
async function duplicateOf(db: Db, input: ContactInput, self?: string): Promise<ContactWriteResult | undefined> {
  for (const type of ["email", "phone"] as const) {
    const value = input[type];
    if (!value) continue;
    const owner = await findOwner(db, type, value);
    if (owner && owner.id !== self) return { ok: false, kind: "duplicate", field: type, ownerId: owner.id, ownerName: owner.name };
  }
  return undefined;
}

export async function createContact(db: Db, input: ContactInput, actorId: string): Promise<ContactWriteResult> {
  const early = await duplicateOf(db, input);
  if (early) return early;
  try {
    const id = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(contacts)
        .values({ displayName: input.displayName, company: input.company, createdBy: actorId })
        .returning({ id: contacts.id });
      const identifiers = (["email", "phone"] as const).flatMap((type) =>
        input[type] ? [{ contactId: row.id, type, valueNormalized: input[type], isPrimary: true }] : [],
      );
      if (identifiers.length) await tx.insert(contactIdentifiers).values(identifiers);
      return row.id;
    });
    return { ok: true, id };
  } catch (err) {
    if (isUniqueViolation(err, IDENTIFIER_KEY)) return (await duplicateOf(db, input)) ?? { ok: false, kind: "conflict" };
    throw err;
  }
}

/** Optimistic concurrency: the row is locked and its version compared; the primary email and phone are replaced. */
export async function updateContact(db: Db, id: string, version: number, input: ContactInput): Promise<ContactWriteResult> {
  try {
    return await db.transaction(async (tx): Promise<ContactWriteResult> => {
      const [current] = await tx.select({ version: contacts.version }).from(contacts).where(eq(contacts.id, id)).for("update");
      if (!current) return { ok: false, kind: "not_found" };
      if (current.version !== version) return { ok: false, kind: "conflict" };
      await tx
        .update(contacts)
        .set({ displayName: input.displayName, company: input.company, version: version + 1, updatedAt: sql`now()` })
        .where(eq(contacts.id, id));
      for (const type of ["email", "phone"] as const) {
        const value = input[type];
        const [primary] = await tx
          .select({ id: contactIdentifiers.id, value: contactIdentifiers.valueNormalized })
          .from(contactIdentifiers)
          .where(and(eq(contactIdentifiers.contactId, id), eq(contactIdentifiers.type, type), eq(contactIdentifiers.isPrimary, true)));
        if (primary?.value === value) continue;
        // The app role has no UPDATE on identifiers: the old primary, and a secondary with the new value, are replaced.
        await tx
          .delete(contactIdentifiers)
          .where(
            and(
              eq(contactIdentifiers.contactId, id),
              eq(contactIdentifiers.type, type),
              value ? sql`(${contactIdentifiers.isPrimary} or ${contactIdentifiers.valueNormalized} = ${value})` : eq(contactIdentifiers.isPrimary, true),
            ),
          );
        if (value) await tx.insert(contactIdentifiers).values({ contactId: id, type, valueNormalized: value, isPrimary: true });
      }
      return { ok: true, id };
    });
  } catch (err) {
    if (isUniqueViolation(err, IDENTIFIER_KEY)) return (await duplicateOf(db, input, id)) ?? { ok: false, kind: "conflict" };
    throw err;
  }
}

export async function getContact(db: Db, id: string) {
  const [contact] = await db
    .select({
      id: contacts.id,
      displayName: contacts.displayName,
      company: contacts.company,
      version: contacts.version,
      createdAt: contacts.createdAt,
      createdByName: sql<string | null>`coalesce(${users.name}, ${users.email})`,
      externalAccountId: contacts.externalAccountId,
      signedUpAt: contacts.signedUpAt,
    })
    .from(contacts)
    .leftJoin(users, eq(users.id, contacts.createdBy))
    .where(eq(contacts.id, id));
  if (!contact) return undefined;
  const identifiers = await db
    .select({ type: contactIdentifiers.type, value: contactIdentifiers.valueNormalized, isPrimary: contactIdentifiers.isPrimary })
    .from(contactIdentifiers)
    .where(eq(contactIdentifiers.contactId, id))
    .orderBy(asc(contactIdentifiers.type), desc(contactIdentifiers.isPrimary), asc(contactIdentifiers.createdAt));
  const opps = await db
    .select({
      id: opportunities.id,
      title: opportunities.title,
      stage: opportunities.stage,
      ownerName: sql<string | null>`coalesce(${users.name}, ${users.email})`,
      createdAt: opportunities.createdAt,
    })
    .from(opportunities)
    .leftJoin(users, eq(users.id, opportunities.ownerUserId))
    .where(eq(opportunities.contactId, id))
    .orderBy(desc(opportunities.createdAt), desc(opportunities.id));
  // Sprint 009: every sale of the contact with the opportunity it was attributed to, if any (DC-12).
  const contactSales = await db
    .select({
      id: sales.id,
      externalSaleId: sales.externalSaleId,
      status: sales.status,
      amount: sales.amount,
      currency: sales.currency,
      occurredAt: sales.occurredAt,
      opportunityId: attributions.opportunityId,
      opportunityTitle: opportunities.title,
    })
    .from(sales)
    .leftJoin(attributions, eq(attributions.saleId, sales.id))
    .leftJoin(opportunities, eq(opportunities.id, attributions.opportunityId))
    .where(eq(sales.contactId, id))
    .orderBy(sql`${sales.occurredAt} desc nulls first`, desc(sales.receivedAt), desc(sales.id));
  const primary = (type: IdentifierType) => identifiers.find((i) => i.type === type && i.isPrimary)?.value ?? null;
  return { ...contact, identifiers, email: primary("email"), phone: primary("phone"), opportunities: opps, sales: contactSales };
}

const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Search helps people find a contact; it never identifies one automatically. Name and company match by substring;
 * email and phone match exactly on the normalized value (unique index).
 */
export async function listContacts(db: Db, { q = "", page = 1 }: { q?: string; page?: number }) {
  const term = q.trim().slice(0, 200);
  let filter = undefined;
  if (term) {
    const like = `%${escapeLike(term)}%`;
    const values = [normalizeEmail(term), normalizePhone(term)].flatMap((n) => (n.ok && n.value ? [n.value] : []));
    const byIdentifier = values.length
      ? sql`exists (select 1 from ${contactIdentifiers} ci where ci.contact_id = ${contacts.id} and ci.value_normalized in ${values})`
      : sql`false`;
    filter = sql`(${contacts.displayName} ilike ${like} or ${contacts.company} ilike ${like} or ${byIdentifier})`;
  }
  const primaryOf = (type: IdentifierType) =>
    sql<string | null>`(select ci.value_normalized from ${contactIdentifiers} ci where ci.contact_id = ${contacts.id} and ci.type = ${type} and ci.is_primary)`;
  const [{ total }] = await db.select({ total: count() }).from(contacts).where(filter);
  const current = Math.max(1, Math.min(page, Math.max(1, Math.ceil(total / CONTACTS_PAGE_SIZE))));
  const rows = await db
    .select({
      id: contacts.id,
      displayName: contacts.displayName,
      company: contacts.company,
      email: primaryOf("email"),
      phone: primaryOf("phone"),
      openOpportunities: sql<number>`(select count(*)::int from ${opportunities} o where o.contact_id = ${contacts.id} and o.stage in ${[...OPEN_STAGES]})`,
      // When the contact was created in the CRM (Sprint 014, T9), the column the list is already ordered by.
      createdAt: contacts.createdAt,
    })
    .from(contacts)
    .where(filter)
    .orderBy(desc(contacts.createdAt), desc(contacts.id))
    .limit(CONTACTS_PAGE_SIZE)
    .offset((current - 1) * CONTACTS_PAGE_SIZE);
  return { rows, total, page: current, pages: Math.max(1, Math.ceil(total / CONTACTS_PAGE_SIZE)) };
}

export async function contactExists(db: Db, id: string): Promise<boolean> {
  const [row] = await db.select({ id: contacts.id }).from(contacts).where(eq(contacts.id, id));
  return Boolean(row);
}
