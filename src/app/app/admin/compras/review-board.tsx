"use client";
// «Compras por validar» (Sprint 014, Tarea 4): one card per pending sale with two explicit steps — open «Confirmar» or
// «Rechazar», then submit. The board keeps the last result while the server re-renders the list without the resolved
// sale. Double submits are stopped by the disabled button and, server side, by the conditional update (conflict).
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";
import { CheckIcon, RejectIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { DateTimeField } from "@/components/ui/date-time-field";
import { EmptyState } from "@/components/ui/empty-state";
import { FormMessage } from "@/components/ui/form-message";
import { SubmitButton } from "@/components/ui/submit-button";
import { TextAreaField } from "@/components/ui/text-area-field";
import { TextField } from "@/components/ui/text-field";
import { confirmSaleAction, rejectSaleAction, type SaleReviewState } from "./actions";

/** A pending sale as the page serializes it: dates as ISO strings, labels already resolved on the server. */
export type PendingCard = {
  id: string;
  externalSaleId: string;
  contactId: string;
  contactName: string;
  amountLabel: string;
  needsAmount: boolean;
  occurredLabel: string | null;
  receivedLabel: string;
  category: string | null;
  isAutocharge: boolean;
  reasons: string[];
};

type Notice = { tone: "error" | "status"; text: string };

const CONFIRMED_TEXT: Record<NonNullable<SaleReviewState["attribution"]>, string> = {
  won: "Compra confirmada y atribuida: la oportunidad pasó a Ganada.",
  closed_kept: "Compra confirmada y atribuida a una oportunidad cerrada, que conserva su etapa.",
  none: "Compra confirmada. El contacto no tenía una oportunidad elegible, así que no se atribuyó.",
  pending_review: "Compra confirmada.",
};

const FAILURE_TEXT: Record<string, string> = {
  conflict: "Esta compra ya se resolvió (quizá desde otra sesión). La lista se actualizó.",
  not_found: "Esta compra ya no existe. La lista se actualizó.",
  forbidden: "Tu cuenta ya no tiene permiso para revisar compras.",
};

const FIELD_TEXT: Record<string, string> = {
  amount: "Captura el importe en MXN, con hasta 2 decimales.",
  occurred_at: "Captura una fecha válida que no esté en el futuro.",
  note: "Describe la evidencia (hasta 1000 caracteres): es obligatoria al capturar importe o fecha.",
  reason: "Escribe el motivo del rechazo (hasta 1000 caracteres).",
};

const fieldError = (state: SaleReviewState, name: string) => (state.fields?.includes(name) ? FIELD_TEXT[name] : undefined);

function ConfirmForm({ sale, onDone, onCancel }: { sale: PendingCard; onDone: (n: Notice) => void; onCancel: () => void }) {
  const needsDate = sale.occurredLabel === null;
  const capture = sale.needsAmount || needsDate;
  const [state, action] = useActionState(async (prev: SaleReviewState, form: FormData) => {
    const next = await confirmSaleAction(prev, form);
    if (next.result === "confirmed") onDone({ tone: "status", text: `${sale.contactName}: ${CONFIRMED_TEXT[next.attribution ?? "pending_review"]}` });
    else if (next.result && next.result !== "invalid") onDone({ tone: "error", text: FAILURE_TEXT[next.result] ?? "No se pudo confirmar la compra." });
    return next;
  }, {});
  return (
    <form action={action} className="flex flex-col gap-3 border-t border-line pt-3" noValidate>
      <input type="hidden" name="sale" value={sale.id} />
      <p className="text-sm">
        Se registrará como venta confirmada y se atribuirá a la oportunidad elegible del contacto, si existe.
        {capture && " Captura solo datos que puedas comprobar y describe de dónde salen."}
      </p>
      {state.result === "invalid" && <FormMessage tone="error">Revisa los campos marcados.</FormMessage>}
      {sale.needsAmount && <TextField id={`${sale.id}-amount`} label="Importe (MXN)" name="amount" inputMode="decimal" required error={fieldError(state, "amount")} />}
      {needsDate && <DateTimeField id={`${sale.id}-occurred`} label="Fecha efectiva de compra" name="occurred_at" required error={fieldError(state, "occurred_at")} />}
      <TextAreaField
        id={`${sale.id}-note`}
        label={capture ? "Evidencia" : "Nota (opcional)"}
        name="note"
        maxLength={1000}
        required={capture}
        hint={capture ? "Por ejemplo: comprobante de pago o registro de la venta en el sistema de origen." : undefined}
        error={fieldError(state, "note")}
      />
      <div className="flex flex-wrap gap-2">
        <SubmitButton>
          <CheckIcon className="size-4" />
          Confirmar compra
        </SubmitButton>
        <Button variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function RejectForm({ sale, onDone, onCancel }: { sale: PendingCard; onDone: (n: Notice) => void; onCancel: () => void }) {
  const [state, action] = useActionState(async (prev: SaleReviewState, form: FormData) => {
    const next = await rejectSaleAction(prev, form);
    if (next.result === "rejected") onDone({ tone: "status", text: `${sale.contactName}: compra rechazada. No cuenta como venta.` });
    else if (next.result && next.result !== "invalid") onDone({ tone: "error", text: FAILURE_TEXT[next.result] ?? "No se pudo rechazar la compra." });
    return next;
  }, {});
  return (
    <form action={action} className="flex flex-col gap-3 border-t border-line pt-3" noValidate>
      <input type="hidden" name="sale" value={sale.id} />
      <p className="text-sm">El rechazo es definitivo: la compra no contará como venta ni se atribuirá.</p>
      <TextAreaField id={`${sale.id}-reason`} label="Motivo del rechazo" name="reason" maxLength={1000} required error={fieldError(state, "reason")} />
      <div className="flex flex-wrap gap-2">
        <SubmitButton variant="secondary">
          <RejectIcon className="size-4" />
          Rechazar compra
        </SubmitButton>
        <Button variant="ghost" onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function SaleCard({ sale, onDone }: { sale: PendingCard; onDone: (n: Notice) => void }) {
  const [step, setStep] = useState<"confirm" | "reject" | null>(null);
  const headingId = `${sale.id}-title`;
  return (
    <li className="flex flex-col gap-3 rounded-control border border-line bg-surface shadow-card p-4" data-sale-id={sale.externalSaleId}>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
        <h3 id={headingId} className="text-base font-semibold">
          <Link href={`/app/contactos/${sale.contactId}`} className="text-brand-deep underline underline-offset-4">
            {sale.contactName}
          </Link>
        </h3>
        <span className="font-semibold tabular-nums" data-testid="pending-amount">
          {sale.amountLabel}
        </span>
      </div>
      <ul className="flex flex-wrap gap-2" aria-label="Motivos de revisión">
        {sale.reasons.map((r) => (
          <li key={r} className="rounded-control border border-warning bg-surface px-2 py-0.5 text-sm font-medium">
            {r}
          </li>
        ))}
      </ul>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted">Fecha de compra</dt>
        <dd className="tabular-nums">{sale.occurredLabel ?? "Sin fecha"}</dd>
        <dt className="text-muted">Recibida</dt>
        <dd className="tabular-nums">{sale.receivedLabel}</dd>
        <dt className="text-muted">Categoría</dt>
        <dd>
          {sale.category ?? "—"}
          {sale.isAutocharge && " · recarga automática"}
        </dd>
        <dt className="text-muted">Venta</dt>
        <dd className="break-all font-mono">{sale.externalSaleId}</dd>
      </dl>
      {step === null && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setStep("confirm")} aria-describedby={headingId}>
            Confirmar…
          </Button>
          <Button variant="secondary" onClick={() => setStep("reject")} aria-describedby={headingId}>
            Rechazar…
          </Button>
        </div>
      )}
      {step === "confirm" && <ConfirmForm sale={sale} onDone={onDone} onCancel={() => setStep(null)} />}
      {step === "reject" && <RejectForm sale={sale} onDone={onDone} onCancel={() => setStep(null)} />}
    </li>
  );
}

export function ReviewBoard({ sales }: { sales: PendingCard[] }) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const router = useRouter();
  // A conflict or a vanished sale means the list is stale: fetch it again so the card goes away.
  const done = (n: Notice) => {
    setNotice(n);
    if (n.tone === "error") router.refresh();
  };
  return (
    <div className="flex flex-col gap-3">
      {notice && <FormMessage tone={notice.tone}>{notice.text}</FormMessage>}
      {sales.length === 0 ? (
        <EmptyState title="Sin compras por validar">Ninguna compra espera revisión. Las nuevas aparecerán aquí al llegar del sistema de origen.</EmptyState>
      ) : (
        <ul className="flex flex-col gap-3" data-testid="pending-sales">
          {sales.map((sale) => (
            <SaleCard key={sale.id} sale={sale} onDone={done} />
          ))}
        </ul>
      )}
    </div>
  );
}
