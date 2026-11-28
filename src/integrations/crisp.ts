// Crisp «Datos CRM» effects (DC-11, Esp. §6–§7, modelo-datos §6, ADR-003). One transaction records the event and its
// business effects; the unique keys (source, idempotency_key) and crisp_session_id make repetitions — sequential or
// concurrent — converge on the same rows. A unique violation from a concurrent writer rolls back and retries once.
import { and, asc, eq } from "drizzle-orm";
import type { Db } from "@/db/client";
import { activities, contactIdentifiers, contacts, integrationEvents, opportunities, users } from "@/db/schema";
import { isUniqueViolation } from "@/crm/db-errors";
import type { Tx } from "@/crm/opportunities";
import { crispIdempotencyKey, minimizeCrispEvent, type CrispEvent } from "./crisp-payload";

export type CrispOutcome = {
  status: "processed" | "duplicate" | "needs_review";
  event: string | null;
  contact: string;
  opportunity: string;
  stage: string;
};

const FALLBACK_NAME = "Contacto de Crisp";
const TITLE_MAX = 200;

async function ownerOf(tx: Tx, type: "email" | "phone", value: string | null): Promise<string | null> {
  if (!value) return null;
  const [row] = await tx
    .select({ id: contactIdentifiers.contactId })
    .from(contactIdentifiers)
    .where(and(eq(contactIdentifiers.type, type), eq(contactIdentifiers.valueNormalized, value)));
  return row?.id ?? null;
}

/** Active user with the operator's address, or none: an unknown operator leaves the opportunity unassigned. */
async function operatorUser(tx: Tx, email: string | null): Promise<string | null> {
  if (!email) return null;
  const [row] = await tx.select({ id: users.id }).from(users).where(and(eq(users.email, email), eq(users.active, true))).for("share");
  return row?.id ?? null;
}

async function linkedOpportunity(tx: Tx, sessionId: string) {
  const [opp] = await tx
    .select({ id: opportunities.id, contactId: opportunities.contactId, stage: opportunities.stage })
    .from(opportunities)
    .where(eq(opportunities.crispSessionId, sessionId));
  if (!opp) return undefined;
  // The event that created it, so a repetition returns the same ids as the first delivery.
  const [first] = await tx
    .select({ id: integrationEvents.id })
    .from(integrationEvents)
    .where(and(eq(integrationEvents.source, "crisp"), eq(integrationEvents.opportunityId, opp.id)))
    .orderBy(asc(integrationEvents.receivedAt))
    .limit(1);
  return { status: "duplicate" as const, event: first?.id ?? null, contact: opp.contactId, opportunity: opp.id, stage: opp.stage };
}

async function storedEvent(tx: Tx, key: string): Promise<CrispOutcome | undefined> {
  const [row] = await tx
    .select({ id: integrationEvents.id, contact: integrationEvents.contactId, opportunity: integrationEvents.opportunityId, stage: opportunities.stage })
    .from(integrationEvents)
    .innerJoin(opportunities, eq(opportunities.id, integrationEvents.opportunityId))
    .where(and(eq(integrationEvents.source, "crisp"), eq(integrationEvents.idempotencyKey, key)));
  return row && row.contact && row.opportunity
    ? { status: "duplicate", event: row.id, contact: row.contact, opportunity: row.opportunity, stage: row.stage }
    : undefined;
}

/**
 * Identity order for Crisp (Esp. §6): the conversation's opportunity (handled before), then email, then phone; never
 * by name. Identifiers pointing at different contacts keep the higher-priority match and flag the event for review;
 * nothing is merged or reassigned. Without a match a contact is created with the identifiers as primary.
 */
async function resolveContact(tx: Tx, event: CrispEvent): Promise<{ id: string; conflict: boolean }> {
  const { name, email, phone } = event.contact;
  // Only an explicit company from the extraction may fill the gap; existing contacts are never updated (D-005-5).
  const company = event.contact.company ?? (event.insights?.company?.basis === "explicit" ? event.insights.company.value.slice(0, 200) : null);
  const byEmail = await ownerOf(tx, "email", email);
  const byPhone = await ownerOf(tx, "phone", phone);
  const matched = byEmail ?? byPhone;
  if (matched) return { id: matched, conflict: Boolean(byEmail && byPhone && byEmail !== byPhone) };
  const [row] = await tx
    .insert(contacts)
    .values({ displayName: name ?? email ?? phone ?? FALLBACK_NAME, company })
    .returning({ id: contacts.id });
  const identifiers = (["email", "phone"] as const).flatMap((type) => {
    const value = event.contact[type];
    return value ? [{ contactId: row.id, type, valueNormalized: value, isPrimary: true, source: "crisp" }] : [];
  });
  if (identifiers.length) await tx.insert(contactIdentifiers).values(identifiers);
  return { id: row.id, conflict: false };
}

async function attempt(db: Db, event: CrispEvent, payloadSha256: string): Promise<CrispOutcome> {
  const key = crispIdempotencyKey(event);
  return db.transaction(async (tx): Promise<CrispOutcome> => {
    const seen = (await storedEvent(tx, key)) ?? (await linkedOpportunity(tx, event.sessionId));
    if (seen) return seen;
    const owner = await operatorUser(tx, event.operatorEmail);
    // A concurrent delivery of the same key waits here on the unique index and then sees the committed row.
    const [inserted] = await tx
      .insert(integrationEvents)
      .values({
        source: "crisp",
        idempotencyKey: key,
        externalEventId: event.eventId,
        schemaVersion: event.schemaVersion,
        status: "processed",
        payloadMinimized: minimizeCrispEvent(event, owner),
        payloadSha256,
      })
      .onConflictDoNothing({ target: [integrationEvents.source, integrationEvents.idempotencyKey] })
      .returning({ id: integrationEvents.id });
    if (!inserted) {
      const again = await storedEvent(tx, key);
      if (again) return again;
      throw new Error("crisp: idempotency row without effects");
    }

    const contact = await resolveContact(tx, event);
    const [contactRow] = await tx.select({ name: contacts.displayName }).from(contacts).where(eq(contacts.id, contact.id));
    const [opp] = await tx
      .insert(opportunities)
      .values({
        contactId: contact.id,
        title: `Crisp: ${contactRow.name}`.slice(0, TITLE_MAX).trim(),
        source: "crisp",
        crispSessionId: event.sessionId,
        crispWebsiteId: event.websiteId,
        crispInsights: event.insights,
        ownerUserId: owner,
      })
      .returning({ id: opportunities.id, stage: opportunities.stage });
    await tx.insert(activities).values({ opportunityId: opp.id, kind: "system", type: "created", metadata: { source: "crisp", event_id: inserted.id } });
    if (owner) {
      await tx.insert(activities).values({ opportunityId: opp.id, kind: "system", type: "owner_changed", metadata: { from_user_id: null, to_user_id: owner } });
    }
    const status = contact.conflict ? "needs_review" : "processed";
    await tx
      .update(integrationEvents)
      .set({ contactId: contact.id, opportunityId: opp.id, status, reviewReason: contact.conflict ? "identity_conflict" : null, processedAt: new Date() })
      .where(eq(integrationEvents.id, inserted.id));
    return { status, event: inserted.id, contact: contact.id, opportunity: opp.id, stage: opp.stage };
  });
}

export async function processCrispEvent(db: Db, event: CrispEvent, payloadSha256: string): Promise<CrispOutcome> {
  try {
    return await attempt(db, event, payloadSha256);
  } catch (err) {
    // Lost a race on crisp_session_id or on an identifier: the retry sees the winner's committed rows.
    if (isUniqueViolation(err)) return attempt(db, event, payloadSha256);
    throw err;
  }
}
