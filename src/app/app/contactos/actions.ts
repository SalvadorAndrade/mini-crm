"use server";
// Contact form actions. requireUser() first: without a valid session nothing is read or written.
import { redirect } from "next/navigation";
import { requireUser } from "@/auth/guards";
import { getDb } from "@/db/client";
import { createContact, parseContactInput, updateContact, type ContactField, type ContactWriteResult, type FieldErrors } from "@/crm/contacts";
import { isUuid, parseVersion } from "@/crm/rules";

export type ContactFormState = {
  values: Record<ContactField, string>;
  errors?: FieldErrors;
  message?: string;
  duplicate?: { field: "email" | "phone"; ownerId: string; ownerName: string };
};

const FIELDS: ContactField[] = ["displayName", "company", "email", "phone"];
const CONFLICT = "Otra persona cambió este contacto. Recarga la página para ver los datos actuales e inténtalo de nuevo.";

function readValues(form: FormData): Record<ContactField, string> {
  return Object.fromEntries(FIELDS.map((f) => [f, String(form.get(f) ?? "").slice(0, 1000)])) as Record<ContactField, string>;
}

function failure(values: ContactFormState["values"], result: Exclude<ContactWriteResult, { ok: true }>): ContactFormState {
  if (result.kind === "invalid") return { values, errors: result.errors };
  if (result.kind === "duplicate") {
    const label = result.field === "email" ? "Este correo" : "Este teléfono";
    return {
      values,
      errors: { [result.field]: `${label} ya pertenece a otro contacto.` },
      duplicate: { field: result.field, ownerId: result.ownerId, ownerName: result.ownerName },
    };
  }
  if (result.kind === "conflict") return { values, message: CONFLICT };
  return { values, message: "El contacto ya no existe." };
}

export async function createContactAction(_prev: ContactFormState, form: FormData): Promise<ContactFormState> {
  const user = await requireUser();
  const values = readValues(form);
  const parsed = parseContactInput(values);
  if (!parsed.ok) return { values, errors: parsed.errors };
  const result = await createContact(await getDb(), parsed.input, user.id);
  if (!result.ok) return failure(values, result);
  redirect(`/app/contactos/${result.id}`);
}

export async function updateContactAction(_prev: ContactFormState, form: FormData): Promise<ContactFormState> {
  await requireUser();
  const values = readValues(form);
  const id = form.get("id");
  const version = parseVersion(form.get("version"));
  if (!isUuid(id) || version === null) return { values, message: "No se pudo identificar el contacto. Recarga la página." };
  const parsed = parseContactInput(values);
  if (!parsed.ok) return { values, errors: parsed.errors };
  const result = await updateContact(await getDb(), id, version, parsed.input);
  if (!result.ok) return failure(values, result);
  redirect(`/app/contactos/${id}`);
}
