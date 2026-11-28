// Inicio: the dashboard (sprint-011.md). Operation is the current follow-up state; conversion uses the cohort of
// opportunities created in the period; purchases use confirmed sales dated in the period. All figures come from
// PostgreSQL with one reference instant; empty periods show explicit empty states, never invented numbers.
import { ROLE_LABEL } from "@/auth/role-label";
import { AbandonedIcon, DurationIcon, FollowUpCountIcon, OpportunitiesIcon, OverdueIcon, PendingIcon, RateIcon, UnassignedIcon, WonIcon } from "@/components/icons";
import { MetricCard } from "@/components/ui/metric-card";
import { Bar, MetricSkeleton, SkeletonRegion } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { TabLinks } from "@/components/ui/tab-links";
import { getDashboard, parsePeriod, PERIODS, type Period, type SaleClass } from "@/crm/dashboard";
import { referenceInstant } from "@/crm/followup-rules";
import { formatDateTime, formatDecimal, formatMoney } from "@/crm/format";
import { getDb } from "@/db/client";
import Link from "next/link";
import { Suspense } from "react";
import { currentUser } from "./current-user";

export const dynamic = "force-dynamic";

const PERIOD_LABEL: Record<Period, string> = { "7d": "Últimos 7 días", "30d": "Últimos 30 días", mes: "Mes en curso", todo: "Todo" };
const SALE_LABEL: Record<SaleClass, string> = {
  atribuida: "Atribuidas a una oportunidad",
  sin_atribucion: "Atribuibles sin atribución",
  no_atribuible: "No atribuibles",
  total: "Total confirmadas",
};
const SALE_ORDER: SaleClass[] = ["atribuida", "sin_atribucion", "no_atribuible", "total"];

type Search = Promise<{ periodo?: string | string[] }>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

// T10: the same blocks as the page (four operation cards, the period tabs, three conversion cards, the purchases table
// and two time cards), without figures, while PostgreSQL computes the indicators.
function DashboardSkeleton() {
  return (
    <SkeletonRegion label="Cargando indicadores" className="flex flex-col gap-8">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <MetricSkeleton key={i} />
        ))}
      </div>
      <div className="flex gap-4 border-b border-line pb-2">
        {[0, 1, 2, 3].map((i) => (
          <Bar key={i} className="h-5 w-24" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <MetricSkeleton key={i} />
        ))}
      </div>
      <Bar className="h-40 w-full" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <MetricSkeleton />
        <MetricSkeleton />
      </div>
    </SkeletonRegion>
  );
}

export default async function AppHome({ searchParams }: { searchParams: Search }) {
  const user = await currentUser();
  const period = parsePeriod(one((await searchParams).periodo));
  return (
    <>
      <PageHeader title="Inicio" description="Resumen operativo y comercial calculado sobre los datos registrados.">
        <p data-testid="current-user" className="text-sm text-muted">
          Sesión iniciada: {user.name ?? user.email} ({ROLE_LABEL[user.role]})
        </p>
      </PageHeader>
      {/* Keyed by period, so a tab change shows the skeleton instead of the previous period's figures. */}
      <Suspense key={period} fallback={<DashboardSkeleton />}>
        <Indicators period={period} isAdmin={user.role === "admin"} />
      </Suspense>
    </>
  );
}

async function Indicators({ period, isAdmin }: { period: Period; isAdmin: boolean }) {
  const db = await getDb();
  const now = await referenceInstant(db);
  const { cohort, sales, pendingPurchases, times, operation } = await getDashboard(db, period, now);
  const range = cohort.periodStart ? `del ${formatDateTime(cohort.periodStart)} a ahora` : "todo el historial";
  const rate = cohort.generated > 0 ? `${formatDecimal((cohort.converted / cohort.generated) * 100)} %` : "—";
  const salesRows = SALE_ORDER.flatMap((c) => sales.filter((s) => s.class === c));

  return (
    <>
      <section aria-labelledby="operacion" className="mb-8">
        <h2 id="operacion" className="mb-1 text-lg font-semibold">
          Operación
        </h2>
        <p className="mb-3 text-sm text-muted">Oportunidades abiertas en este momento. Cada indicador abre su lista.</p>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard icon={OverdueIcon} title="Vencidas" value={operation.vencidas} detail="Próxima fecha ya pasada" href="/app/seguimientos?vista=vencidas" emptyNote="" />
          <MetricCard icon={PendingIcon} title="Pendientes" value={operation.pendientes} detail="Próxima fecha programada, aún no vencida" href="/app/seguimientos?vista=pendientes" emptyNote="" />
          <MetricCard icon={AbandonedIcon} title="Abandonadas" value={operation.abandonadas} detail="14 días o más sin seguimiento" href="/app/seguimientos?vista=abandonadas" emptyNote="" />
          <MetricCard icon={UnassignedIcon} title="Sin responsable" value={operation.sinResponsable} detail="Sin usuario asignado" href="/app/pipeline?responsable=sin" emptyNote="" />
        </ul>
      </section>

      <TabLinks label="Periodo" tabs={PERIODS.map((p) => ({ href: p === "30d" ? "/app" : `/app?periodo=${p}`, label: PERIOD_LABEL[p], current: p === period }))} />

      <section aria-labelledby="conversion" className="mb-8">
        <h2 id="conversion" className="mb-1 text-lg font-semibold">
          Conversión
        </h2>
        <p className="mb-3 text-sm text-muted" data-testid="cohort-range">
          Oportunidades creadas {range} y cuántas de ellas tienen una compra confirmada atribuida.
        </p>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <MetricCard icon={OpportunitiesIcon} title="Oportunidades generadas" value={cohort.generated} detail={`Manual ${cohort.manual} · Crisp ${cohort.crisp}`} emptyNote="" />
          <MetricCard
            icon={WonIcon}
            title="Oportunidades convertidas"
            value={cohort.converted}
            detail={`Ganadas ${cohort.won} · Perdidas con compra ${cohort.lostWithPurchase}`}
            emptyNote=""
          />
          <MetricCard icon={RateIcon} title="Tasa de conversión" value={rate} detail="Convertidas ÷ generadas" emptyNote="" />
        </ul>
      </section>

      <section aria-labelledby="compras" className="mb-6">
        <h2 id="compras" className="mb-1 text-lg font-semibold">
          Compras
        </h2>
        <p className="mb-3 text-sm text-muted">Compras confirmadas con fecha de compra {range}. Los importes se muestran por moneda.</p>
        {salesRows.length === 0 ? (
          <p className="mb-4 rounded-control border border-line bg-surface shadow-card p-4 text-muted">Sin compras confirmadas en el periodo.</p>
        ) : (
          // Focusable and named so that keyboard users can scroll it on narrow screens (axe scrollable-region-focusable).
          <div tabIndex={0} role="region" aria-labelledby="tabla-compras" className="mb-4 overflow-x-auto rounded-control border border-line bg-surface shadow-card">
            <table className="w-full border-collapse text-sm" data-testid="sales-table">
              <caption id="tabla-compras" className="sr-only">
                Compras confirmadas por clase y moneda
              </caption>
              <thead>
                <tr className="border-b border-line text-left">
                  <th scope="col" className="p-2 font-semibold">Clase</th>
                  <th scope="col" className="p-2 font-semibold">Moneda</th>
                  <th scope="col" className="p-2 text-right font-semibold">Compras</th>
                  <th scope="col" className="p-2 text-right font-semibold">Importe</th>
                </tr>
              </thead>
              <tbody>
                {salesRows.map((s) => (
                  <tr key={`${s.class}:${s.currency}`} data-sale-class={s.class} className={`border-b border-line last:border-0 ${s.class === "total" ? "font-semibold" : ""}`}>
                    <th scope="row" className="p-2 text-left font-normal">{SALE_LABEL[s.class]}</th>
                    <td className="p-2">{s.currency}</td>
                    <td className="p-2 text-right tabular-nums">{s.count}</td>
                    <td className="p-2 text-right tabular-nums">{formatMoney(s.total, s.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {/* AC-DSH-04: pending purchases are shown apart, never added to the confirmed sales or the conversion. Only an
            admin can resolve them, so only an admin gets the link. */}
        <p className="mb-4 rounded-control border border-line bg-surface shadow-card p-4 text-sm" data-testid="pending-purchases">
          <span className="font-semibold">
            Compras por validar: <span className="tabular-nums" data-pending-count>{pendingPurchases}</span>
          </span>
          <span className="text-muted"> · pendientes de revisión en este momento; no se suman a las compras confirmadas ni a la conversión.</span>
          {isAdmin && pendingPurchases > 0 && (
            <>
              {" "}
              <Link href="/app/admin/compras" className="font-medium text-brand-deep underline underline-offset-4">
                Revisarlas
              </Link>
            </>
          )}
        </p>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <MetricCard
            icon={DurationIcon}
            title="Tiempo desde la primera oportunidad registrada hasta la compra"
            value={times.purchases ? `${formatDecimal(times.daysMedian)} días` : undefined}
            detail={`Mediana · promedio ${formatDecimal(times.daysAverage)} días · ${times.purchases} compras atribuidas`}
            emptyNote="Sin compras atribuidas en el periodo."
          />
          <MetricCard
            icon={FollowUpCountIcon}
            title="Seguimientos hasta convertir"
            value={times.purchases ? formatDecimal(times.followupsMedian) : undefined}
            detail={`Mediana · promedio ${formatDecimal(times.followupsAverage)} · actividades manuales antes de la compra`}
            emptyNote="Sin compras atribuidas en el periodo."
          />
        </ul>
      </section>
    </>
  );
}
