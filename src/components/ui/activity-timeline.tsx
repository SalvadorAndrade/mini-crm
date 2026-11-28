// Vertical history of an opportunity, newest first: system activities and manual follow-ups (Sprint 004) with author,
// date and their text (follow-up, loss reason or reopening note). Dates in metadata are ISO instants.
import { formatDateTime } from "@/crm/format";
import { MANUAL_TYPE_LABELS, STAGE_LABELS, type ManualType } from "@/crm/rules";

export type TimelineItem = {
  id: string;
  kind: "manual" | "system";
  type: string;
  body: string | null;
  metadata: Record<string, string | null>;
  occurredAt: Date;
  actorName: string | null;
};

const stage = (value: string | null) => (value && value in STAGE_LABELS ? STAGE_LABELS[value as keyof typeof STAGE_LABELS] : "—");
const when = (value: string | null | undefined) => (value ? formatDateTime(new Date(value)) : "");

const MANUAL_VERB: Record<ManualType, string> = {
  nota: "registró una nota",
  llamada: "registró una llamada",
  correo: "registró un correo",
  mensaje: "registró un mensaje",
  reunion: "registró una reunión",
  otra: "registró una actividad",
};

function describe(item: TimelineItem, names: Record<string, string>): string {
  const actor = item.actorName ?? "El sistema";
  const name = (id: string | null) => (id ? (names[id] ?? "un usuario") : "");
  const { metadata: m } = item;
  if (item.kind === "manual") {
    const verb = MANUAL_VERB[item.type as ManualType] ?? "registró una actividad";
    return m.next_contact_to ? `${actor} ${verb} y fijó la próxima fecha a ${when(m.next_contact_to)}` : `${actor} ${verb}`;
  }
  switch (item.type) {
    case "created":
      return `${actor} creó la oportunidad (origen: ${m.source === "crisp" ? "Crisp" : "manual"})`;
    case "stage_changed":
      return `${actor} cambió la etapa de ${stage(m.from)} a ${stage(m.to)}`;
    case "next_contact_changed":
      if (!m.to) return `${actor} quitó la próxima fecha`;
      return m.from ? `${actor} cambió la próxima fecha a ${when(m.to)}` : `${actor} fijó la próxima fecha a ${when(m.to)}`;
    case "closed_lost":
      return `${actor} cerró la oportunidad como perdida`;
    case "reopened":
      return `${actor} reabrió la oportunidad en ${stage(m.to)}`;
    case "signed_up":
      return `${actor} registró el alta del contacto en el sistema de origen (${when(m.signed_up_at)})`;
    case "purchase_attributed":
      return `${actor} atribuyó una compra del ${when(m.occurred_at)}`;
    default:
      if (!m.to_user_id) return `${actor} dejó la oportunidad sin asignar (antes: ${name(m.from_user_id)})`;
      if (!m.from_user_id) return `${actor} asignó a ${name(m.to_user_id)}`;
      return `${actor} reasignó de ${name(m.from_user_id)} a ${name(m.to_user_id)}`;
  }
}

const BODY_LABEL: Record<string, string> = { closed_lost: "Motivo", reopened: "Nota" };

export function ActivityTimeline({ items, userNames }: { items: TimelineItem[]; userNames: Record<string, string> }) {
  if (items.length === 0) return <p className="text-muted">Sin actividad todavía.</p>;
  return (
    <ol className="relative flex flex-col gap-4 border-l-2 border-line pl-5">
      {items.map((item) => (
        <li key={item.id} className="relative" data-activity-type={item.type} data-activity-kind={item.kind}>
          <span aria-hidden="true" className="absolute top-1.5 -left-[27px] size-3 rounded-full border-2 border-brand-deep bg-surface" />
          <p className="text-sm text-muted">
            <time dateTime={item.occurredAt.toISOString()}>{formatDateTime(item.occurredAt)}</time>
            {item.kind === "manual" && <> · {MANUAL_TYPE_LABELS[item.type as ManualType] ?? "Actividad"}</>}
          </p>
          <p>{describe(item, userNames)}</p>
          {item.body && (
            <p className="mt-1 border-l-2 border-line pl-3 break-words whitespace-pre-line text-ink">
              {BODY_LABEL[item.type] && <span className="font-medium">{BODY_LABEL[item.type]}: </span>}
              {item.body}
            </p>
          )}
        </li>
      ))}
    </ol>
  );
}
