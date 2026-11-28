// Kanban card: title (link), contact, owner, next contact date with its follow-up badges (Sprint 004, computed in the
// same SQL query as the column) and an accessible stage selector with «Mover» (no drag and drop).
// Rendered by the client column, so it holds no server-only code; the move is a server action.
import Link from "next/link";
import { MoveIcon } from "@/components/icons";
import { FollowUpBadges } from "@/components/ui/followup-badge";
import { OwnerLabel } from "@/components/ui/owner-label";
import { SelectField } from "@/components/ui/select-field";
import { SubmitButton } from "@/components/ui/submit-button";
import { formatDateTime } from "@/crm/format";
import type { Card } from "@/crm/opportunities";
import { OPEN_STAGES, STAGE_LABELS } from "@/crm/rules";
import { moveStageAction } from "../oportunidades/actions";

const STAGE_OPTIONS = OPEN_STAGES.map((s) => ({ value: s, label: STAGE_LABELS[s] }));

export function OpportunityCard({ card, owner }: { card: Card; owner: string }) {
  return (
    <li data-opportunity-id={card.id} className="flex flex-col gap-2 rounded-control border border-line bg-surface shadow-card p-3">
      <Link href={`/app/oportunidades/${card.id}`} className="font-medium break-words text-brand-deep underline underline-offset-4">
        {card.title}
      </Link>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-sm">
        <dt className="text-muted">Contacto</dt>
        <dd className="truncate">{card.contactName}</dd>
        <dt className="text-muted">Resp.</dt>
        <dd className="min-w-0">
          <OwnerLabel name={card.ownerName} />
        </dd>
        <dt className="text-muted">Próxima</dt>
        <dd data-testid="card-next">{card.nextContactAt ? formatDateTime(new Date(card.nextContactAt)) : "Sin próxima fecha"}</dd>
        {card.source !== "manual" && (
          <>
            <dt className="text-muted">Origen</dt>
            <dd>Crisp</dd>
          </>
        )}
      </dl>
      <FollowUpBadges flags={{ overdue: card.overdue, abandoned: card.abandoned }} />
      <form action={moveStageAction} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="id" value={card.id} />
        <input type="hidden" name="version" value={card.version} />
        <input type="hidden" name="responsable" value={owner} />
        <SelectField
          label={`Etapa de ${card.title}`}
          hideLabel
          name="stage"
          id={`stage-${card.id}`}
          options={STAGE_OPTIONS}
          defaultValue={card.stage}
          className="min-w-32 flex-1"
        />
        <SubmitButton variant="secondary" className="px-3 text-sm">
          <MoveIcon className="size-4" />
          Mover
        </SubmitButton>
      </form>
    </li>
  );
}
