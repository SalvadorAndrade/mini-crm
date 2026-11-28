// Follow-up state badges (Sprint 014, T8): Vencida red with an alert, Abandonada grey with an archive box, Pendiente blue
// with a clock; «Sin próxima fecha» has a dashed border and no tint. Text + icon, so colour is never the only cue. An
// opportunity can carry two of them (vencida and abandonada). The rules behind each state are unchanged.
import { AbandonedIcon, OverdueIcon, PendingIcon, UnscheduledIcon } from "@/components/icons";
import { Badge, type Tone } from "./badge";

type Variant = "vencida" | "abandonada" | "pendiente" | "sin-fecha";

const STYLE: Record<Variant, { label: string; icon: typeof OverdueIcon; tone: Tone }> = {
  vencida: { label: "Vencida", icon: OverdueIcon, tone: "error" },
  abandonada: { label: "Abandonada", icon: AbandonedIcon, tone: "muted" },
  pendiente: { label: "Pendiente", icon: PendingIcon, tone: "info" },
  "sin-fecha": { label: "Sin próxima fecha", icon: UnscheduledIcon, tone: "none" },
};

export function FollowUpBadge({ variant }: { variant: Variant }) {
  const { label, icon, tone } = STYLE[variant];
  return (
    <Badge tone={tone} icon={icon} data-followup={variant}>
      {label}
    </Badge>
  );
}

/** Badges for a set of flags, in a fixed order. */
export function FollowUpBadges({ flags }: { flags: { overdue?: boolean; abandoned?: boolean; pending?: boolean; unscheduled?: boolean } }) {
  const variants: Variant[] = [];
  if (flags.overdue) variants.push("vencida");
  if (flags.pending) variants.push("pendiente");
  if (flags.unscheduled) variants.push("sin-fecha");
  if (flags.abandoned) variants.push("abandonada");
  if (variants.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {variants.map((v) => (
        <FollowUpBadge key={v} variant={v} />
      ))}
    </span>
  );
}
