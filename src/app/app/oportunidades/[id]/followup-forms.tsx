"use client";
// Follow-up forms of the opportunity detail (sprint-004.md §3.3). Each keeps what was typed after an error or a
// conflict (D-004-6); errors sit next to their field and other outcomes above the form.
import { useActionState } from "react";
import { LostIcon, PlusIcon, ScheduleIcon } from "@/components/icons";
import { DateTimeField } from "@/components/ui/date-time-field";
import { FormMessage } from "@/components/ui/form-message";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextAreaField } from "@/components/ui/text-area-field";
import { MANUAL_TYPE_LABELS, MANUAL_TYPES } from "@/crm/rules";
import { addActivityAction, closeLostAction, nextContactAction, reopenAction, type FollowupFormState } from "../followup-actions";

type Target = { id: string; version: number };

function Hidden({ id, version }: Target) {
  return (
    <>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="version" value={version} />
    </>
  );
}

// Quick presets of the next date (Sprint 014, T6): calendar days after today in Mexico City.
const NEXT_PRESETS = [3, 5, 7] as const;
const TYPE_OPTIONS = MANUAL_TYPES.map((t) => ({ value: t, label: MANUAL_TYPE_LABELS[t] }));
const BOX = "flex flex-col gap-3 rounded-control border border-line bg-surface shadow-card p-4";

export function ActivityForm({ target }: { target: Target }) {
  const [state, action] = useActionState<FollowupFormState, FormData>(addActivityAction, { values: { type: "llamada", body: "", next: "" } });
  return (
    <form action={action} className={BOX} noValidate aria-labelledby="registrar-actividad">
      <h2 id="registrar-actividad" className="text-lg font-semibold">
        Registrar actividad
      </h2>
      <Hidden {...target} />
      {state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      <SelectField label="Tipo" name="type" id="activity-type" options={TYPE_OPTIONS} defaultValue={state.values.type} error={state.errors?.type} className="sm:max-w-60" />
      <TextAreaField label="Descripción" name="body" id="activity-body" defaultValue={state.values.body} error={state.errors?.body} required maxLength={2000} />
      <DateTimeField label="Próxima fecha (opcional)" name="next" id="activity-next" defaultValue={state.values.next} error={state.errors?.next} presets={NEXT_PRESETS} className="sm:max-w-72" />
      <SubmitButton className="self-start">
        <PlusIcon className="size-4" />
        Registrar
      </SubmitButton>
    </form>
  );
}

export function NextContactForm({ target, current }: { target: Target; current: string }) {
  const [state, action] = useActionState<FollowupFormState, FormData>(nextContactAction, { values: { next: current } });
  return (
    <form action={action} className="flex flex-col gap-3" noValidate>
      <Hidden {...target} />
      {state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <DateTimeField label="Próxima fecha" name="next" id="next-contact" defaultValue={state.values.next} error={state.errors?.next} presets={NEXT_PRESETS} className="sm:w-72" />
        <div className="flex flex-wrap gap-2 sm:pt-7">
          <SubmitButton variant="secondary">
            <ScheduleIcon className="size-4" />
            Guardar fecha
          </SubmitButton>
          {current && (
            <button type="submit" name="quitar" value="1" formNoValidate className="rounded-control px-3 py-2 font-medium text-brand-deep underline underline-offset-4">
              Quitar fecha
            </button>
          )}
        </div>
      </div>
    </form>
  );
}

export function CloseLostForm({ target }: { target: Target }) {
  const [state, action] = useActionState<FollowupFormState, FormData>(closeLostAction, { values: { reason: "" } });
  return (
    <details className="rounded-control border border-line bg-surface shadow-card p-4" open={Boolean(state.message || state.errors)}>
      <summary className="cursor-pointer font-medium text-ink">Cerrar como perdida</summary>
      <form action={action} className="mt-3 flex flex-col gap-3" noValidate>
        <Hidden {...target} />
        {state.message && <FormMessage tone="error">{state.message}</FormMessage>}
        <TextAreaField label="Motivo" name="reason" id="lost-reason" rows={2} defaultValue={state.values.reason} error={state.errors?.reason} required maxLength={500} />
        <SubmitButton variant="secondary" className="self-start">
          <LostIcon className="size-4" />
          Cerrar como perdida
        </SubmitButton>
      </form>
    </details>
  );
}

export function ReopenForm({ target }: { target: Target }) {
  const [state, action] = useActionState<FollowupFormState, FormData>(reopenAction, { values: { note: "" } });
  return (
    <form action={action} className={BOX} noValidate aria-labelledby="reabrir">
      <h2 id="reabrir" className="text-lg font-semibold">
        Reabrir
      </h2>
      <Hidden {...target} />
      {state.message && <FormMessage tone="error">{state.message}</FormMessage>}
      <TextAreaField label="Nota de reapertura" name="note" id="reopen-note" hint="Vuelve a la etapa Contactada." defaultValue={state.values.note} error={state.errors?.note} required maxLength={2000} />
      <SubmitButton className="self-start">Reabrir</SubmitButton>
    </form>
  );
}
