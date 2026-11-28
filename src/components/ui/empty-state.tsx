import { ClockIcon } from "@/components/icons";

export function EmptyState({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex items-start gap-3 rounded-control border border-dashed border-muted bg-surface p-4">
      <ClockIcon className="mt-0.5 size-5 shrink-0 text-muted" />
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-semibold">{title}</h2>
        <p className="text-muted">{children}</p>
      </div>
    </section>
  );
}
