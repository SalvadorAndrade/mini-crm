// Stage badge (Sprint 014, T8): text + icon + tone. Ganada is green with a trophy and Perdida dark grey with a crossed
// circle; the open stages keep the colours they had. Stages and their rules are unchanged.
import { ContactedIcon, LostIcon, NegotiationIcon, NewIcon, WonIcon } from "@/components/icons";
import { STAGE_LABELS } from "@/crm/rules";
import { Badge, type Tone } from "./badge";

type Stage = keyof typeof STAGE_LABELS;

const STYLE: Record<Stage, { icon: typeof NewIcon; tone: Tone }> = {
  nueva: { icon: NewIcon, tone: "info" },
  contactada: { icon: ContactedIcon, tone: "brand" },
  en_negociacion: { icon: NegotiationIcon, tone: "warning" },
  ganada: { icon: WonIcon, tone: "success" },
  perdida: { icon: LostIcon, tone: "ink" },
};

export function StatusBadge({ stage }: { stage: Stage }) {
  const { icon, tone } = STYLE[stage];
  return (
    <Badge tone={tone} icon={icon} data-stage={stage}>
      {STAGE_LABELS[stage]}
    </Badge>
  );
}
