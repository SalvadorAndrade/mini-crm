// Opportunity detail: summary, follow-up block (Sprint 004), stage and owner forms (optimistic concurrency via the
// hidden version), activity registration, closing and reopening, the attributed purchase (Sprint 009) and the history.
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, AssignIcon, MoveIcon } from "@/components/icons";
import { ActivityTimeline } from "@/components/ui/activity-timeline";
import { FollowUpBadges } from "@/components/ui/followup-badge";
import { buttonClasses } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { PageHeader } from "@/components/ui/page-header";
import { SelectField } from "@/components/ui/select-field";
import { StatusBadge } from "@/components/ui/status-badge";
import { SubmitButton } from "@/components/ui/submit-button";
import { toLocalInput } from "@/crm/datetime";
import { formatDateTime, formatMoney } from "@/crm/format";
import { getOpportunity, listOwners } from "@/crm/opportunities";
import { isOpenStage, isUuid, OPEN_STAGES, STAGE_LABELS } from "@/crm/rules";
import { getDb } from "@/db/client";
import { currentUser } from "../../current-user";
import { assignOwnerAction, moveStageAction } from "../actions";
import { NOTICES } from "../notices";
import { CrispPanel } from "./crisp-panel";
import { ActivityForm, CloseLostForm, NextContactForm, ReopenForm } from "./followup-forms";
import { ownerOptions } from "../owner-options";

export const dynamic = "force-dynamic";

const STAGE_OPTIONS = OPEN_STAGES.map((s) => ({ value: s, label: STAGE_LABELS[s] }));

export default async function OpportunityPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ aviso?: string }> }) {
  const user = await currentUser();
  const { id } = await params;
  const { aviso } = await searchParams;
  const db = await getDb();
  const opportunity = isUuid(id) ? await getOpportunity(db, id) : undefined;
  if (!opportunity) notFound();
  const open = isOpenStage(opportunity.stage);
  const target = { id: opportunity.id, version: opportunity.version };
  const hidden = (
    <>
      <input type="hidden" name="id" value={opportunity.id} />
      <input type="hidden" name="version" value={opportunity.version} />
      <input type="hidden" name="volver" value="detalle" />
    </>
  );

  return (
    <>
      <Link href="/app/pipeline" className="mb-3 inline-flex items-center gap-1 font-medium text-brand-deep underline underline-offset-4">
        <ArrowLeftIcon className="size-4" />
        Pipeline
      </Link>
      <PageHeader title={opportunity.title}>
        <dl className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          <div className="flex gap-1">
            <dt className="text-muted">Contacto:</dt>
            <dd>
              <Link href={`/app/contactos/${opportunity.contactId}`} className="font-medium text-brand-deep underline underline-offset-4">
                {opportunity.contactName}
              </Link>
            </dd>
          </div>
          <div className="flex gap-1">
            <dt className="text-muted">Origen:</dt>
            <dd>{opportunity.source === "crisp" ? "Crisp" : "Manual"}</dd>
          </div>
          <div className="flex gap-1">
            <dt className="text-muted">Creada:</dt>
            <dd>{formatDateTime(opportunity.createdAt)}</dd>
          </div>
          <div className="flex items-center gap-1">
            <dt className="text-muted">Etapa:</dt>
            <dd>
              <StatusBadge stage={opportunity.stage} />
            </dd>
          </div>
        </dl>
        {opportunity.stage === "perdida" && opportunity.lostAt && (
          <p className="mt-2 text-sm">
            <span className="text-muted">Cerrada como perdida el {formatDateTime(opportunity.lostAt)}. Motivo: </span>
            <span className="break-words whitespace-pre-line">{opportunity.lostReason}</span>
          </p>
        )}
        {opportunity.stage === "ganada" && opportunity.wonAt && <p className="mt-2 text-sm text-muted">Ganada el {formatDateTime(opportunity.wonAt)}. Es definitiva.</p>}
        {opportunity.stage === "perdida" && opportunity.hasPurchase && <p className="mt-2 text-sm text-muted">Tiene una compra atribuida: no se puede reabrir.</p>}
        {open && (
          <div className="mt-3">
            <Link href={`/app/oportunidades/${opportunity.id}/editar`} className={buttonClasses("ghost")}>
              Editar
            </Link>
          </div>
        )}
      </PageHeader>

      {aviso && NOTICES[aviso] && <FormMessage tone="error">{NOTICES[aviso]}</FormMessage>}

      {opportunity.purchase && (
        <section aria-labelledby="compra" className="mt-4 rounded-control border border-success bg-surface p-4">
          <h2 id="compra" className="mb-3 text-lg font-semibold">
            Compra atribuida
          </h2>
          <dl className="grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
            <dt className="text-muted">Importe:</dt>
            <dd className="font-medium tabular-nums" data-testid="purchase-amount">
              {formatMoney(opportunity.purchase.amount, opportunity.purchase.currency)}
            </dd>
            <dt className="text-muted">Fecha de compra:</dt>
            <dd>{opportunity.purchase.occurredAt ? formatDateTime(opportunity.purchase.occurredAt) : "Sin fecha"}</dd>
            <dt className="text-muted">ID de venta:</dt>
            <dd className="break-all">{opportunity.purchase.externalSaleId}</dd>
          </dl>
          {opportunity.stage === "perdida" && <p className="mt-2 text-sm text-muted">La compra cuenta como conversión; la oportunidad sigue perdida.</p>}
        </section>
      )}

      {opportunity.crispSessionId && <CrispPanel sessionId={opportunity.crispSessionId} websiteId={opportunity.crispWebsiteId} insights={opportunity.crispInsights} />}

      {open && (
        <section aria-labelledby="seguimiento" className="mt-4 flex flex-col gap-3 rounded-control border border-line bg-surface shadow-card p-4">
          <h2 id="seguimiento" className="text-lg font-semibold">
            Seguimiento
          </h2>
          <dl className="grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
            <dt className="text-muted">Próxima fecha:</dt>
            <dd className="flex flex-wrap items-center gap-2" data-testid="next-contact">
              {opportunity.nextContactAt ? `${formatDateTime(opportunity.nextContactAt)} (Ciudad de México)` : "Sin próxima fecha"}
              <FollowUpBadges flags={opportunity} />
            </dd>
            <dt className="text-muted">Último seguimiento:</dt>
            <dd data-testid="last-followup">{opportunity.lastFollowupAt ? formatDateTime(opportunity.lastFollowupAt) : "Sin seguimientos todavía"}</dd>
          </dl>
          <NextContactForm key={opportunity.version} target={target} current={opportunity.nextContactAt ? toLocalInput(opportunity.nextContactAt) : ""} />
        </section>
      )}

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        {open && (
          <form action={moveStageAction} className="flex flex-col gap-3 rounded-control border border-line bg-surface shadow-card p-4">
            {hidden}
            <SelectField label="Etapa" name="stage" id="detail-stage" options={STAGE_OPTIONS} defaultValue={opportunity.stage} />
            <SubmitButton variant="secondary" className="self-start">
              <MoveIcon className="size-4" />
              Mover
            </SubmitButton>
          </form>
        )}
        {open && (
          <form action={assignOwnerAction} className="flex flex-col gap-3 rounded-control border border-line bg-surface shadow-card p-4">
            {hidden}
            <SelectField label="Responsable" name="owner" id="detail-owner" options={ownerOptions(await listOwners(db), user, { id: opportunity.ownerUserId, name: opportunity.ownerName })} defaultValue={opportunity.ownerUserId ?? ""} />
            <SubmitButton variant="secondary" className="self-start">
              <AssignIcon className="size-4" />
              Asignar
            </SubmitButton>
          </form>
        )}
      </div>

      <div className="mt-4">
        {open && <ActivityForm key={opportunity.version} target={target} />}
        {opportunity.stage === "perdida" && !opportunity.hasPurchase && <ReopenForm key={opportunity.version} target={target} />}
      </div>

      <section aria-labelledby="historial" className="mt-6 rounded-control border border-line bg-surface shadow-card p-4">
        <h2 id="historial" className="mb-4 text-lg font-semibold">Historial</h2>
        <ActivityTimeline items={opportunity.history} userNames={opportunity.userNames} />
      </section>

      {open && (
        <div className="mt-4">
          <CloseLostForm key={opportunity.version} target={target} />
        </div>
      )}
    </>
  );
}
