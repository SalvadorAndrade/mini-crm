// Signup effects (contratos §2, AC-SGN-01/02, ADR-003): one transaction records the event, resolves the contact, keeps
// the earliest signed_up_at and adds a system activity to the contact's open opportunities. No opportunity is created.
// signup:<external_account_id> is unique, so repetitions — sequential or concurrent — converge on the first row.
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Db } from "@/db/client";
import { activities, contacts, integrationEvents, opportunities } from "@/db/schema";
import { isUniqueViolation } from "@/crm/db-errors";
import { OPEN_STAGES } from "@/crm/rules";
import type { Tx } from "@/crm/opportunities";
import { resolveAccountContact } from "./account-identity";
import { minimizeSignupEvent, signupIdempotencyKey, type SignupEvent } from "./signup-payload";

export type SignupOutcome = { status: "processed" | "duplicate" | "needs_review"; event: string; contact: string };

async function storedEvent(tx: Tx, key: string): Promise<SignupOutcome | undefined> {
  const [row] = await tx
    .select({ id: integrationEvents.id, contact: integrationEvents.contactId })
    .from(integrationEvents)
    .where(and(eq(integrationEvents.source, "signup"), eq(integrationEvents.idempotencyKey, key)));
  return row?.contact ? { status: "duplicate", event: row.id, contact: row.contact } : undefined;
}

async function attempt(db: Db, event: SignupEvent, payloadSha256: string): Promise<SignupOutcome> {
  const key = signupIdempotencyKey(event);
  return db.transaction(async (tx): Promise<SignupOutcome> => {
    const seen = await storedEvent(tx, key);
    if (seen) return seen;
    const [inserted] = await tx
      .insert(integrationEvents)
      .values({ source: "signup", idempotencyKey: key, externalEventId: event.eventId, schemaVersion: event.schemaVersion, status: "processed", payloadMinimized: minimizeSignupEvent(event), payloadSha256 })
      .onConflictDoNothing({ target: [integrationEvents.source, integrationEvents.idempotencyKey] })
      .returning({ id: integrationEvents.id });
    if (!inserted) {
      const again = await storedEvent(tx, key);
      if (again) return again;
      throw new Error("signup: idempotency row without effects");
    }

    const contact = await resolveAccountContact(tx, { ...event.contact, externalAccountId: event.externalAccountId, source: "signup" });
    if (contact.owned) {
      const at = sql`${event.signedUpAt}::timestamptz`;
      await tx
        .update(contacts)
        .set({ signedUpAt: sql`least(coalesce(${contacts.signedUpAt}, ${at}), ${at})`, updatedAt: new Date() })
        .where(eq(contacts.id, contact.id));
      const open = await tx
        .select({ id: opportunities.id })
        .from(opportunities)
        .where(and(eq(opportunities.contactId, contact.id), inArray(opportunities.stage, [...OPEN_STAGES])));
      if (open.length) {
        await tx.insert(activities).values(open.map((o) => ({ opportunityId: o.id, kind: "system" as const, type: "signed_up" as const, metadata: { event_id: inserted.id, signed_up_at: event.signedUpAt } })));
      }
    }
    const status = contact.conflict ? "needs_review" : "processed";
    await tx
      .update(integrationEvents)
      .set({ contactId: contact.id, status, reviewReason: contact.conflict ? "identity_conflict" : null, processedAt: new Date() })
      .where(eq(integrationEvents.id, inserted.id));
    return { status, event: inserted.id, contact: contact.id };
  });
}

export async function processSignupEvent(db: Db, event: SignupEvent, payloadSha256: string): Promise<SignupOutcome> {
  try {
    return await attempt(db, event, payloadSha256);
  } catch (err) {
    // Lost a race on external_account_id or on an identifier: the retry sees the winner's committed rows.
    if (isUniqueViolation(err)) return attempt(db, event, payloadSha256);
    throw err;
  }
}
