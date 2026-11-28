"use client";
// Contact form for create and edit. Values survive a failed submit; errors sit next to each field; a duplicate
// identifier links to the contact that owns it (no merge, R-06).
import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";
import type { ContactFormState } from "./actions";

type Props = {
  action: (prev: ContactFormState, form: FormData) => Promise<ContactFormState>;
  initial: ContactFormState["values"];
  submitLabel: string;
  cancelHref: string;
  hidden?: Record<string, string>;
};

export function ContactForm({ action, initial, submitLabel, cancelHref, hidden = {} }: Props) {
  const [state, formAction] = useActionState(action, { values: initial });
  const { values, errors = {}, message, duplicate } = state;
  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-3 rounded-control border border-line bg-surface shadow-card p-4 sm:p-6" noValidate>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {message && <FormMessage tone="error">{message}</FormMessage>}
      {duplicate && (
        <FormMessage tone="error">
          {duplicate.field === "email" ? "Este correo" : "Este teléfono"} ya pertenece a otro contacto:{" "}
          <Link href={`/app/contactos/${duplicate.ownerId}`} className="font-medium text-brand-deep underline underline-offset-4">
            Ver contacto {duplicate.ownerName}
          </Link>
          . No se fusionan contactos automáticamente.
        </FormMessage>
      )}
      <TextField label="Nombre" name="displayName" defaultValue={values.displayName} error={errors.displayName} required maxLength={200} autoComplete="off" />
      <TextField label="Empresa" name="company" defaultValue={values.company} error={errors.company} maxLength={200} autoComplete="off" />
      <TextField
        label="Correo"
        name="email"
        type="email"
        defaultValue={values.email}
        error={errors.email}
        hint="Se guarda en minúsculas."
        autoComplete="off"
      />
      <TextField
        label="Teléfono"
        name="phone"
        type="tel"
        defaultValue={values.phone}
        error={errors.phone}
        hint="10 dígitos = México (+52) o el número con + y código de país."
        autoComplete="off"
      />
      <div className="flex flex-wrap items-center gap-3 pt-2">
        <SubmitButton>{submitLabel}</SubmitButton>
        <Link href={cancelHref} className="font-medium text-brand-deep underline underline-offset-4">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
