// Contract of the signup event (contratos §2, sprint-007.md). Pure validation and minimization: utm_*, ip, useragent,
// fb, affil and any other unknown field are ignored and never persisted.
import { FieldReader, invalidPayload, readCommon, readEnvelope } from "./event-fields";
import type { WebhookError } from "./webhook-http";

export type SignupEvent = {
  schemaVersion: "1";
  eventId: string | null;
  externalAccountId: string;
  signedUpAt: string; // canonical UTC ISO-8601
  contact: { name: string | null; email: string | null; phone: string | null; company: string | null };
  sandbox: boolean | null;
  ignoredFields: string[];
};

export function parseSignupEvent(body: unknown): { ok: true; event: SignupEvent } | { ok: false; error: WebhookError } {
  const envelope = readEnvelope(body, "signup");
  if (!envelope.ok) return envelope;
  const { data = {} } = envelope;
  const r = new FieldReader();
  const { eventId } = readCommon(r, envelope.body, envelope.data);
  const externalAccountId = r.opaque(data.external_account_id, "data.external_account_id", true, 100);
  const signedUpAt = r.instant(data.signed_up_at, "data.signed_up_at", true);
  const contact = {
    name: r.text(data.name, "data.name"),
    email: r.email(data.email, "data.email"),
    phone: r.phone(data.phone, "data.phone"),
    company: r.text(data.company, "data.company"),
  };
  const sandbox = r.flag(data.sandbox, "data.sandbox");
  if (r.bad.length || !externalAccountId || !signedUpAt) return invalidPayload(r.bad);
  return { ok: true, event: { schemaVersion: "1", eventId, externalAccountId, signedUpAt, contact, sandbox, ignoredFields: r.ignored } };
}

/** signup:<external_account_id> (contratos §2): a later signup of the same account is a duplicate. */
export const signupIdempotencyKey = (event: Pick<SignupEvent, "externalAccountId">) => `signup:${event.externalAccountId}`;

/** What integration_events keeps: ids, instants and which contact fields arrived, never their values. */
export function minimizeSignupEvent(event: SignupEvent): Record<string, unknown> {
  return {
    event_id: event.eventId,
    external_account_id: event.externalAccountId,
    signed_up_at: event.signedUpAt,
    contact_fields: (["name", "email", "phone", "company"] as const).filter((f) => event.contact[f] !== null),
    sandbox: event.sandbox,
    ignored_fields: event.ignoredFields,
  };
}
