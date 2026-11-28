// Tabs as plain links (no JavaScript): the current one carries aria-current="page" and a heavier border, not only colour.
import Link from "next/link";

export function TabLinks({ label, tabs }: { label: string; tabs: { href: string; label: string; count?: number; current: boolean }[] }) {
  return (
    <nav aria-label={label} className="mb-3 flex flex-wrap gap-2">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.current ? "page" : undefined}
          className={`inline-flex items-center gap-1 rounded-control border px-3 py-1.5 text-sm font-medium ${
            tab.current ? "border-2 border-brand-deep bg-surface text-ink" : "border-line bg-surface text-brand-deep underline underline-offset-4"
          }`}
        >
          {tab.label}
          {tab.count !== undefined && <span className="tabular-nums">({tab.count})</span>}
        </Link>
      ))}
    </nav>
  );
}
