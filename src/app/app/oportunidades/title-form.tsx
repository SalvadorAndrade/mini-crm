"use client";
// Opportunity form (create: title and optional owner; edit: title). Errors next to the field; conflicts as a message.
import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/ui/form-message";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextField } from "@/components/ui/text-field";
import type { TitleFormState } from "./actions";

type Props = {
  action: (prev: TitleFormState, form: FormData) => Promise<TitleFormState>;
  initialTitle: string;
  submitLabel: string;
  cancelHref: string;
  hidden: Record<string, string>;
  owners?: { value: string; label: string }[];
};

export function TitleForm({ action, initialTitle, submitLabel, cancelHref, hidden, owners }: Props) {
  const [state, formAction] = useActionState(action, { title: initialTitle });
  return (
    <form action={formAction} className="flex max-w-xl flex-col gap-3 rounded-control border border-line bg-surface shadow-card p-4 sm:p-6" noValidate>
      {Object.entries(hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      <TextField label="Título" name="title" defaultValue={state.title} error={state.error} required maxLength={200} autoComplete="off" />
      {owners && <SelectField label="Responsable" name="owner" options={owners} defaultValue="" />}
      <div className="flex flex-wrap items-center gap-3 pt-2">
        <SubmitButton>{submitLabel}</SubmitButton>
        <Link href={cancelHref} className="font-medium text-brand-deep underline underline-offset-4">
          Cancelar
        </Link>
      </div>
    </form>
  );
}
