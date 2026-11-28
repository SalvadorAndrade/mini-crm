// Seguimientos (sprint-004.md §3.2; PRD-RF-007, R-17): vencidas, abandonadas, pendientes y sin programar, computed at
// query time in PostgreSQL with one reference instant for the whole page. Tabs are links; «Todos» is the default
// owner filter (D-004-7) so unassigned opportunities are never hidden. The lists overlap by design.
import Link from "next/link";
import { Suspense } from "react";
import { FilterIcon } from "@/components/icons";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FollowUpBadges } from "@/components/ui/followup-badge";
import { OwnerLabel } from "@/components/ui/owner-label";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { SelectField } from "@/components/ui/select-field";
import { Bar, SkeletonRegion, TableSkeleton } from "@/components/ui/skeleton";
import { TabLinks } from "@/components/ui/tab-links";
import { formatDateTime } from "@/crm/format";
import { isFollowupView, referenceInstant, type FollowupView } from "@/crm/followup-rules";
import { followupCounts, followupList, type FollowupRow } from "@/crm/followups";
import { listOwners, ownerFilterParam, parseOwnerFilter } from "@/crm/opportunities";
import { getDb } from "@/db/client";
import { currentUser } from "../current-user";

export const dynamic = "force-dynamic";

type Search = Promise<{ vista?: string | string[]; responsable?: string | string[]; pagina?: string | string[] }>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const VIEWS: { view: FollowupView; label: string; empty: string }[] = [
  { view: "vencidas", label: "Vencidas", empty: "No hay oportunidades vencidas." },
  { view: "abandonadas", label: "Abandonadas", empty: "No hay oportunidades abandonadas." },
  { view: "pendientes", label: "Pendientes", empty: "No hay oportunidades pendientes." },
  { view: "sin-programar", label: "Sin programar", empty: "Todas las oportunidades abiertas tienen próxima fecha." },
];

const dateOrDash = (d: Date | null) => (d ? formatDateTime(d) : "—");

function Row({ row }: { row: FollowupRow }) {
  return (
    <tr className="border-b border-line last:border-0" data-opportunity-id={row.id}>
      <td className="p-2">
        <Link href={`/app/oportunidades/${row.id}`} className="font-medium break-words text-brand-deep underline underline-offset-4">
          {row.title}
        </Link>
      </td>
      <td className="p-2">{row.contactName}</td>
      <td className="p-2">
        <OwnerLabel name={row.ownerName} />
      </td>
      <td className="p-2 tabular-nums">{dateOrDash(row.nextContactAt)}</td>
      <td className="p-2 tabular-nums">{dateOrDash(row.lastFollowupAt)}</td>
      <td className="p-2">
        <FollowUpBadges flags={row} />
      </td>
    </tr>
  );
}

// T10: the filter, the four list tabs and the table while the lists are computed.
function FollowupsSkeleton() {
  return (
    <SkeletonRegion label="Cargando seguimientos" className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex flex-col gap-1 sm:w-72">
          <Bar className="h-5 w-28" />
          <Bar className="h-10 w-full" />
        </div>
        <Bar className="h-10 w-24" />
      </div>
      <div className="flex gap-4 border-b border-line pb-2">
        {[0, 1, 2, 3].map((i) => (
          <Bar key={i} className="h-5 w-24" />
        ))}
      </div>
      <TableSkeleton columns={6} />
    </SkeletonRegion>
  );
}

export default async function FollowupsPage({ searchParams }: { searchParams: Search }) {
  await currentUser();
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="Seguimientos" description="Oportunidades abiertas que necesitan atención, calculadas al momento de consultar." />
      {/* Keyed by list, filter and page, so each change shows the skeleton instead of the previous list. */}
      <Suspense key={`${one(sp.vista) ?? ""}|${one(sp.responsable) ?? ""}|${one(sp.pagina) ?? ""}`} fallback={<FollowupsSkeleton />}>
        <Lists sp={sp} />
      </Suspense>
    </>
  );
}

async function Lists({ sp }: { sp: Awaited<Search> }) {
  const user = await currentUser();
  const rawView = one(sp.vista);
  const view: FollowupView = isFollowupView(rawView) ? rawView : "vencidas";
  const filter = parseOwnerFilter(one(sp.responsable));
  const owner = ownerFilterParam(filter) ?? "";
  const db = await getDb();
  const now = await referenceInstant(db);
  const [counts, list, owners] = await Promise.all([
    followupCounts(db, filter, user.id, now),
    followupList(db, { view, filter, page: Number.parseInt(one(sp.pagina) ?? "", 10) || 1 }, user.id, now),
    listOwners(db),
  ]);
  const href = (v: FollowupView, page?: number) =>
    `/app/seguimientos?${new URLSearchParams({ vista: v, ...(owner ? { responsable: owner } : {}), ...(page && page > 1 ? { pagina: String(page) } : {}) })}`;
  const options = [
    { value: "", label: "Todos" },
    { value: "yo", label: "Mis oportunidades" },
    { value: "sin", label: "Sin asignar" },
    ...owners.filter((o) => o.id !== user.id).map((o) => ({ value: o.id, label: o.name ?? o.id })),
  ];
  const current = VIEWS.find((v) => v.view === view)!;

  return (
    <>
      <form method="get" className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end">
        <input type="hidden" name="vista" value={view} />
        <SelectField label="Responsable" name="responsable" options={options} defaultValue={owner} className="sm:w-72" />
        <button type="submit" className={buttonClasses("secondary")}>
          <FilterIcon className="size-4" />
          Filtrar
        </button>
      </form>
      <TabLinks label="Listas de seguimiento" tabs={VIEWS.map((v) => ({ href: href(v.view), label: v.label, count: counts[v.view], current: v.view === view }))} />
      <p className="mb-3 text-sm text-muted">Una oportunidad puede aparecer en más de una lista.</p>

      <section aria-labelledby="lista">
        <h2 id="lista" className="sr-only">
          {current.label}
        </h2>
        {list.rows.length === 0 ? (
          <EmptyState title={current.label}>{current.empty}</EmptyState>
        ) : (
          <>
            <p className="mb-2 text-sm text-muted tabular-nums" aria-live="polite" data-testid="followup-count">
              {list.total} {list.total === 1 ? "oportunidad" : "oportunidades"}
            </p>
            <table className="hidden w-full border-collapse overflow-hidden rounded-control border border-line bg-surface shadow-card text-sm xl:table">
              <thead>
                <tr className="border-b border-line text-left">
                  <th scope="col" className="p-2 font-semibold">Oportunidad</th>
                  <th scope="col" className="p-2 font-semibold">Contacto</th>
                  <th scope="col" className="p-2 font-semibold">Responsable</th>
                  <th scope="col" className="p-2 font-semibold">Próxima fecha</th>
                  <th scope="col" className="p-2 font-semibold">Últ. seguimiento</th>
                  <th scope="col" className="p-2 font-semibold">Estado</th>
                </tr>
              </thead>
              <tbody>
                {list.rows.map((row) => (
                  <Row key={row.id} row={row} />
                ))}
              </tbody>
            </table>
            <ul className="flex flex-col gap-2 xl:hidden">
              {list.rows.map((row) => (
                <li key={row.id} data-opportunity-id={row.id} className="flex flex-col gap-1 rounded-control border border-line bg-surface shadow-card p-3 text-sm">
                  <Link href={`/app/oportunidades/${row.id}`} className="font-medium break-words text-brand-deep underline underline-offset-4">
                    {row.title}
                  </Link>
                  <span>{row.contactName}</span>
                  <OwnerLabel name={row.ownerName} />
                  <span className="text-muted">
                    Próxima: {dateOrDash(row.nextContactAt)} · Últ. seguimiento: {dateOrDash(row.lastFollowupAt)}
                  </span>
                  <FollowUpBadges flags={row} />
                </li>
              ))}
            </ul>
            <Pagination page={list.page} pages={list.pages} hrefFor={(p) => href(view, p)} />
          </>
        )}
      </section>
    </>
  );
}
