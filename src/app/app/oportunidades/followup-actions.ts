"use server";
// Follow-up actions of the opportunity detail (sprint-004.md §5.2). requireUser() first; ids, versions, types, texts and
// dates are validated on the server. On any failure the typed values come back so nothing is lost (D-004-6).
import { redirect } from "next/navigation";
import { requireUser } from "@/auth/guards";
import { parseLocalDateTime } from "@/crm/datetime";
import { addActivity, closeAsLost, NOT_FUTURE, reopen, setNextContact } from "@/crm/followups";
import type { OpportunityWriteResult } from "@/crm/opportunities";
import { BODY_MAX, isManualType, isUuid, parseVersion, REASON_MAX, requiredBody } from "@/crm/rules";
import { getDb } from "@/db/client";
import { messageFor, NOT_FOUND } from "./messages";

export type FollowupFormState = { values: Record<string, string>; errors?: Record<string, string>; message?: string };

const DATE_FORMAT = "Escribe una fecha y hora válidas.";
const text = (form: FormData, name: string) => String(form.get(name) ?? "").slice(0, 5000);

function target(form: FormData) {
  const id = form.get("id");
  const version = parseVersion(form.get("version"));
  return isUuid(id) && version !== null ? { id, version } : null;
}

/** Success → back to the detail page; a past date → error on the date field; anything else → message above the form. */
function outcome(result: OpportunityWriteResult, values: Record<string, string>, dateField?: string): FollowupFormState {
  if (result.ok) redirect(`/app/oportunidades/${result.id}`);
  if (result.kind === "invalid" && result.error === NOT_FUTURE && dateField) return { values, errors: { [dateField]: NOT_FUTURE } };
  return { values, message: messageFor(result) };
}

export async function addActivityAction(_prev: FollowupFormState, form: FormData): Promise<FollowupFormState> {
  const user = await requireUser();
  const values = { type: text(form, "type"), body: text(form, "body"), next: text(form, "next") };
  const where = target(form);
  if (!where) return { values, message: NOT_FOUND };
  const errors: Record<string, string> = {};
  if (!isManualType(values.type)) errors.type = "Elige el tipo de actividad.";
  const body = requiredBody(values.body, "qué pasó en el seguimiento", BODY_MAX);
  if (!body.ok) errors.body = body.error;
  const next = values.next.trim() ? parseLocalDateTime(values.next) : null;
  if (values.next.trim() && !next) errors.next = DATE_FORMAT;
  if (Object.keys(errors).length || !body.ok || !isManualType(values.type)) return { values, errors };
  const result = await addActivity(await getDb(), where.id, where.version, { type: values.type, body: body.value, nextContactAt: next }, user.id);
  return outcome(result, values, "next");
}

export async function nextContactAction(_prev: FollowupFormState, form: FormData): Promise<FollowupFormState> {
  const user = await requireUser();
  const values = { next: text(form, "next") };
  const where = target(form);
  if (!where) return { values, message: NOT_FOUND };
  const clear = form.get("quitar") === "1";
  const next = clear ? null : parseLocalDateTime(values.next);
  if (!clear && !next) return { values, errors: { next: values.next.trim() ? DATE_FORMAT : "Elige la fecha y hora del próximo contacto." } };
  return outcome(await setNextContact(await getDb(), where.id, where.version, next, user.id), values, "next");
}

export async function closeLostAction(_prev: FollowupFormState, form: FormData): Promise<FollowupFormState> {
  const user = await requireUser();
  const values = { reason: text(form, "reason") };
  const where = target(form);
  if (!where) return { values, message: NOT_FOUND };
  const reason = requiredBody(values.reason, "el motivo", REASON_MAX);
  if (!reason.ok) return { values, errors: { reason: reason.error } };
  return outcome(await closeAsLost(await getDb(), where.id, where.version, reason.value, user.id), values);
}

export async function reopenAction(_prev: FollowupFormState, form: FormData): Promise<FollowupFormState> {
  const user = await requireUser();
  const values = { note: text(form, "note") };
  const where = target(form);
  if (!where) return { values, message: NOT_FOUND };
  const note = requiredBody(values.note, "la nota de reapertura", BODY_MAX);
  if (!note.ok) return { values, errors: { note: note.error } };
  return outcome(await reopen(await getDb(), where.id, where.version, note.value, user.id), values);
}
