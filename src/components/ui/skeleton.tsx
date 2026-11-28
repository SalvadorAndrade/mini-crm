// Loading placeholders (Sprint 014, T10). Each page streams its data inside <Suspense> after its own access check, so a
// skeleton never shows protected content and a `user` still gets the 403 status on admin pages (a route loading.tsx
// would send the 200 before the check). The bars only reproduce the shape of the real blocks; they hold no data.
export const BAR = "block rounded-control bg-line motion-safe:animate-pulse";

export function Bar({ className = "" }: { className?: string }) {
  return <span aria-hidden="true" className={`${BAR} ${className}`.trim()} />;
}

/** The announced region: one status for the whole placeholder, with a name saying what is loading. */
export function SkeletonRegion({ label, className = "", children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-label={label} aria-busy="true" className={className} data-skeleton>
      {children}
    </div>
  );
}

/** A table as the lists draw it (header row and body rows), and its stacked cards below `md`. */
export function TableSkeleton({ columns, rows = 6 }: { columns: number; rows?: number }) {
  const cells = Array.from({ length: columns }, (_, i) => i);
  return (
    <>
      <div className="hidden overflow-hidden rounded-control border border-line bg-surface md:block">
        <div className="flex gap-4 border-b border-line p-3">
          {cells.map((c) => (
            <Bar key={c} className="h-4 flex-1" />
          ))}
        </div>
        {Array.from({ length: rows }, (_, r) => (
          <div key={r} className="flex gap-4 border-b border-line p-3 last:border-0">
            {cells.map((c) => (
              <Bar key={c} className={`h-4 flex-1 ${c === 0 ? "max-w-48" : ""}`} />
            ))}
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-2 md:hidden">
        {Array.from({ length: Math.min(rows, 4) }, (_, r) => (
          <div key={r} className="flex flex-col gap-2 rounded-control border border-line bg-surface p-3">
            <Bar className="h-4 w-40" />
            <Bar className="h-3 w-56" />
            <Bar className="h-3 w-32" />
          </div>
        ))}
      </div>
    </>
  );
}

/** A metric card as MetricCard draws it: icon and title, value, detail. */
export function MetricSkeleton() {
  return (
    <div className="flex flex-col gap-3 rounded-control border border-line bg-surface p-4">
      <div className="flex items-center gap-2">
        <Bar className="size-7" />
        <Bar className="h-4 w-32" />
      </div>
      <Bar className="h-8 w-16" />
      <Bar className="h-3 w-40" />
    </div>
  );
}
