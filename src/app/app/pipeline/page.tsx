// Pipeline: open stages as Kanban columns (R-01), owner filter, first 50 per column with real totals and «Cargar más»;
// below them, the latest ganada opportunities with their purchase (Sprint 009, D-009-4).
import Link from "next/link";
import { Suspense } from "react";
import { FilterIcon, PlusIcon } from "@/components/icons";
import { buttonClasses } from "@/components/ui/button";
import { FormMessage } from "@/components/ui/form-message";
import { PageHeader } from "@/components/ui/page-header";
import { SelectField } from "@/components/ui/select-field";
import { Bar, SkeletonRegion } from "@/components/ui/skeleton";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDateTime, formatMoney } from "@/crm/format";
import { listOwners, ownerFilterParam, parseOwnerFilter, pipelineBoard, recentWon } from "@/crm/opportunities";
import { OPEN_STAGES } from "@/crm/rules";
import { getDb } from "@/db/client";
import { currentUser } from "../current-user";
import { NOTICES } from "../oportunidades/notices";
import { PipelineColumn } from "./pipeline-column";

export const dynamic = "force-dynamic";

type Search = Promise<{ responsable?: string | string[]; aviso?: string | string[] }>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

// T10: the filter and the three columns of cards (title, contact, badges, move form) while the board loads.
function PipelineSkeleton() {
  return (
    <SkeletonRegion label="Cargando pipeline" className="flex flex-col gap-4">
      <div className="my-4 flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex flex-col gap-1 sm:w-72">
          <Bar className="h-5 w-28" />
          <Bar className="h-10 w-full" />
        </div>
        <Bar className="h-10 w-24" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {[0, 1, 2].map((column) => (
          <div key={column} className="flex flex-col gap-3">
            <Bar className="h-6 w-36" />
            {[0, 1, 2].map((card) => (
              <div key={card} className="flex flex-col gap-2 rounded-control border border-line bg-surface p-3">
                <Bar className="h-4 w-3/4" />
                <Bar className="h-3 w-1/2" />
                <Bar className="h-5 w-24" />
                <div className="flex gap-2">
                  <Bar className="h-9 flex-1" />
                  <Bar className="h-9 w-20" />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

export default async function PipelinePage({ searchParams }: { searchParams: Search }) {
  await currentUser();
  const sp = await searchParams;
  return (
    <>
      <PageHeader title="Pipeline" description="Oportunidades abiertas por etapa.">
        <div className="mt-3">
          <Link href="/app/contactos?elegir=oportunidad" className={buttonClasses("primary")}>
            <PlusIcon className="size-5" />
            Nueva oportunidad
          </Link>
        </div>
      </PageHeader>
      {/* Keyed by the filter, so changing it shows the skeleton instead of the previous board. */}
      <Suspense key={one(sp.responsable) ?? ""} fallback={<PipelineSkeleton />}>
        <Board sp={sp} />
      </Suspense>
    </>
  );
}

async function Board({ sp }: { sp: Awaited<Search> }) {
  const user = await currentUser();
  const filter = parseOwnerFilter(one(sp.responsable));
  const owner = ownerFilterParam(filter) ?? "";
  const aviso = one(sp.aviso);
  const db = await getDb();
  const [board, owners, won] = await Promise.all([pipelineBoard(db, filter, user.id), listOwners(db), recentWon(db, filter, user.id)]);
  const options = [
    { value: "", label: "Todos" },
    { value: "yo", label: "Mis oportunidades" },
    { value: "sin", label: "Sin asignar" },
    ...owners.filter((o) => o.id !== user.id).map((o) => ({ value: o.id, label: o.name ?? o.id })),
  ];

  return (
    <>
      {aviso && NOTICES[aviso] && <FormMessage tone="error">{NOTICES[aviso]}</FormMessage>}
      <form method="get" className="my-4 flex flex-col gap-2 sm:flex-row sm:items-end">
        <SelectField label="Responsable" name="responsable" options={options} defaultValue={owner} className="sm:w-72" />
        <button type="submit" className={buttonClasses("secondary")}>
          <FilterIcon className="size-4" />
          Filtrar
        </button>
      </form>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {OPEN_STAGES.map((stage) => {
          const page = board[stage];
          // Re-keyed by its data so that the column resets after a move or a filter change.
          const key = `${stage}|${owner}|${page.total}|${page.nextCursor ?? ""}|${page.cards[0]?.id ?? ""}:${page.cards[0]?.version ?? ""}`;
          return <PipelineColumn key={key} stage={stage} owner={owner} initial={page} />;
        })}
      </div>
      <section aria-labelledby="ganadas" className="mt-6 rounded-control border border-line bg-surface shadow-card p-4">
        <h2 id="ganadas" className="mb-3 text-lg font-semibold">Ganadas recientes</h2>
        {won.length === 0 ? (
          <p className="text-muted">Todavía no hay oportunidades ganadas.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {won.map((w) => (
              <li key={w.id} data-won-id={w.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:gap-3">
                <Link href={`/app/oportunidades/${w.id}`} className="font-medium break-words text-brand-deep underline underline-offset-4 sm:flex-1">
                  {w.title}
                </Link>
                <span className="text-sm text-muted">{w.contactName}</span>
                <span className="text-sm tabular-nums">{formatMoney(w.amount, w.currency)}</span>
                <span className="text-sm">{w.wonAt ? formatDateTime(w.wonAt) : "—"}</span>
                <StatusBadge stage="ganada" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
