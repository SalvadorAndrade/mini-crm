// State badge (Sprint 014, T8; Salvador: border + icon + soft background). The text names the state and an icon repeats
// it, so colour is never the only cue. The tone colours the border and a 10 % tint of the same token as background —
// no new colour values; text and icon stay in ink, which keeps 4.5:1 on every tint.
import type { ComponentType } from "react";

export type Tone = "error" | "muted" | "success" | "info" | "ink" | "brand" | "warning" | "none";

// Full class names (Tailwind only generates what it can read in the source).
const TONE: Record<Tone, string> = {
  error: "border-error bg-error/10",
  muted: "border-muted bg-muted/10",
  success: "border-success bg-success/10",
  info: "border-info bg-info/10",
  ink: "border-ink bg-ink/10",
  brand: "border-brand bg-brand/10",
  warning: "border-warning bg-warning/10",
  none: "border-dashed border-muted bg-surface",
};

type Props = { tone: Tone; icon: ComponentType<{ className?: string }>; children: React.ReactNode } & Omit<React.ComponentProps<"span">, "children">;

export function Badge({ tone, icon: Icon, children, className = "", ...rest }: Props) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-control border px-2 py-0.5 text-sm font-medium whitespace-nowrap text-ink ${TONE[tone]} ${className}`.trim()} {...rest}>
      <Icon className="size-4 shrink-0" />
      {children}
    </span>
  );
}
