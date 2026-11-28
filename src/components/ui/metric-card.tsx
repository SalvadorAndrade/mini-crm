// Dashboard indicator. Without data it shows an explicit empty state, never a number (S002-AC-06). Since Sprint 011 the
// value may be preformatted text, with an optional detail line and a link to the list behind it. Sprint 014 (T7): an
// optional icon next to the title identifies the indicator at a glance; it is decorative, the title names it.
import Link from "next/link";
import type { ComponentType, ReactNode } from "react";

type Props = { title: string; value?: number | string; emptyNote: string; detail?: ReactNode; href?: string; icon?: ComponentType<{ className?: string }> };

export function MetricCard({ title, value, emptyNote, detail, href, icon: Icon }: Props) {
  const empty = value === undefined;
  return (
    <li className="flex flex-col gap-2 rounded-control border border-line bg-surface shadow-card p-4" data-empty={empty} data-metric={title}>
      <h3 className="flex items-start gap-2 text-base font-semibold">
        {Icon && (
          <span className="mt-0.5 inline-flex size-7 shrink-0 items-center justify-center rounded-control bg-brand/10 text-brand-deep">
            <Icon className="size-4" />
          </span>
        )}
        {href ? (
          <Link href={href} className="text-brand-deep underline underline-offset-4">
            {title}
          </Link>
        ) : (
          <span>{title}</span>
        )}
      </h3>
      {empty ? (
        <>
          <p data-metric-value className="text-3xl font-semibold text-muted tabular-nums">
            <span aria-hidden="true">—</span>
            <span className="sr-only">Sin datos todavía</span>
          </p>
          <p className="text-sm text-muted">{emptyNote}</p>
        </>
      ) : (
        <>
          <p data-metric-value className="text-3xl font-semibold text-ink-strong tabular-nums">
            {value}
          </p>
          {detail && <p className="text-sm text-muted">{detail}</p>}
        </>
      )}
    </li>
  );
}
