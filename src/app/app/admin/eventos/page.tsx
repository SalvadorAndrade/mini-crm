// Eventos (Sprint 012, R-16): read-only list of `needs_review` integration events and the latest 50 rejected or failed
// deliveries. Admins only. No payloads, keys or hashes are shown, and nothing here resolves or reprocesses an event.
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/auth/guards";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Bar, SkeletonRegion, TableSkeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/crm/format";
import { FAILURE_LIMIT, recentFailures, REVIEW_LIMIT, REVIEW_REASON_LABELS, reviewEvents, SOURCE_LABELS, type ReviewEventRow } from "@/crm/integration-review";
import { getDb } from "@/db/client";
import { AdminTabs } from "../admin-tabs";

export const dynamic = "force-dynamic";

const LINK = "font-medium text-brand-deep underline underline-offset-4";

function Related({ row }: { row: ReviewEventRow }) {
  const links = [
    row.contactId && (
      <Link key="c" href={`/app/contactos/${row.contactId}`} className={LINK}>
        {row.contactName ?? "Contacto"}
      </Link>
    ),
    row.opportunityId && (
      <Link key="o" href={`/app/oportunidades/${row.opportunityId}`} className={LINK}>
        Oportunidad
      </Link>
    ),
    row.saleId && !row.contactId && <span key="s">Venta registrada</span>,
  ].filter(Boolean);
  return links.length ? <span className="flex flex-wrap gap-x-3 gap-y-1">{links}</span> : <span className="text-muted">—</span>;
}

const reasonLabel = (reason: string | null) => (reason ? (REVIEW_REASON_LABELS[reason] ?? reason) : "—");

const TABLE = "w-full border-collapse overflow-hidden rounded-control border border-line bg-surface shadow-card text-sm";
const TH = "p-2 font-semibold";

// T10: the two sections (heading, count, table) while the events are read. requireAdmin() runs first (403 for a user).
function EventsSkeleton() {
  return (
    <SkeletonRegion label="Cargando eventos" className="flex flex-col gap-8">
      {[0, 1].map((i) => (
        <div key={i} className="flex flex-col gap-3">
          <Bar className="h-6 w-56" />
          <Bar className="h-4 w-24" />
          <TableSkeleton columns={5} rows={4} />
        </div>
      ))}
    </SkeletonRegion>
  );
}

export default async function EventsPage() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="Eventos de integración" description="Consulta de solo lectura de lo que llegó de Crisp, signup y compras y requiere atención." />
      <AdminTabs current="eventos" />
      <Suspense fallback={<EventsSkeleton />}>
        <Sections />
      </Suspense>
    </>
  );
}

async function Sections() {
  const db = await getDb();
  const [review, failures] = await Promise.all([reviewEvents(db), recentFailures(db)]);

  return (
    <>

      <section aria-labelledby="revision" className="mb-8 flex flex-col gap-3">
        <h2 id="revision" className="text-lg font-semibold">
          Pendientes de revisión
        </h2>
        <p className="text-sm text-muted tabular-nums" data-testid="review-count">
          {review.total} {review.total === 1 ? "evento" : "eventos"}
          {review.total > REVIEW_LIMIT ? `; se muestran los ${REVIEW_LIMIT} más recientes` : ""}
        </p>
        {review.rows.length === 0 ? (
          <EmptyState title="Sin eventos por revisar">Ningún evento quedó pendiente de revisión.</EmptyState>
        ) : (
          <div tabIndex={0} role="region" aria-labelledby="revision" className="overflow-x-auto">
            <table className={TABLE} data-testid="review-table">
              <thead>
                <tr className="border-b border-line text-left">
                  <th scope="col" className={TH}>Recibido</th>
                  <th scope="col" className={TH}>Origen</th>
                  <th scope="col" className={TH}>Motivo</th>
                  <th scope="col" className={TH}>Relacionado</th>
                </tr>
              </thead>
              <tbody>
                {review.rows.map((row) => (
                  <tr key={row.id} className="border-b border-line last:border-0" data-event-id={row.id}>
                    <td className="p-2 tabular-nums">{formatDateTime(row.receivedAt)}</td>
                    <td className="p-2">{SOURCE_LABELS[row.source]}</td>
                    <td className="p-2">{reasonLabel(row.reviewReason)}</td>
                    <td className="p-2">
                      <Related row={row} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="fallos" className="flex flex-col gap-3">
        <h2 id="fallos" className="text-lg font-semibold">
          Entregas rechazadas o fallidas
        </h2>
        <p className="text-sm text-muted">Los {FAILURE_LIMIT} intentos más recientes. No se guarda el contenido de la petición.</p>
        {failures.length === 0 ? (
          <EmptyState title="Sin fallos">No hay entregas rechazadas ni fallidas.</EmptyState>
        ) : (
          <div tabIndex={0} role="region" aria-labelledby="fallos" className="overflow-x-auto">
            <table className={TABLE} data-testid="failures-table">
              <thead>
                <tr className="border-b border-line text-left">
                  <th scope="col" className={TH}>Fecha</th>
                  <th scope="col" className={TH}>Origen</th>
                  <th scope="col" className={TH}>HTTP</th>
                  <th scope="col" className={TH}>Código</th>
                </tr>
              </thead>
              <tbody>
                {failures.map((row) => (
                  <tr key={row.id} className="border-b border-line last:border-0">
                    <td className="p-2 tabular-nums">{formatDateTime(row.at)}</td>
                    <td className="p-2">{SOURCE_LABELS[row.source]}</td>
                    <td className="p-2 tabular-nums">{row.httpStatus}</td>
                    <td className="p-2 font-mono">{row.errorCode}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
