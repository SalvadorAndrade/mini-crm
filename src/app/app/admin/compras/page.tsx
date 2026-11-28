// Compras por validar (Sprint 014, Tarea 4): the sales in pending_review, oldest first, with their reasons, and the
// latest resolutions. Admins only. Confirming and rejecting go through the existing server actions (actions.ts).
import Link from "next/link";
import { Suspense } from "react";
import { requireAdmin } from "@/auth/guards";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { formatDateTime, formatMoney } from "@/crm/format";
import { PENDING_LIMIT, PENDING_REASON_LABELS, pendingSales, RESOLVED_LIMIT, recentlyResolved } from "@/crm/purchase-review";
import { getDb } from "@/db/client";
import { DOMAIN_CURRENCY } from "@/integrations/purchase-payload";
import { AdminTabs } from "../admin-tabs";
import { ReviewBoard, type PendingCard } from "./review-board";

export const dynamic = "force-dynamic";

const TABLE = "w-full border-collapse overflow-hidden rounded-control border border-line bg-surface shadow-card text-sm";
const TH = "p-2 font-semibold";
const RESOLUTION = { confirmed: "Confirmada", rejected: "Rechazada" } as const;

// Skeleton of the two sections while the server reads the sales: the same blocks, no figures. Only the data streams:
// requireAdmin() runs before anything is sent, so a `user` still gets a 403 status (a route loading.tsx would not).
function Skeleton() {
  const bar = "rounded-control bg-line motion-safe:animate-pulse";
  return (
    <div role="status" aria-label="Cargando compras por validar" className="flex flex-col gap-3">
      <div className={`h-6 w-40 ${bar}`} />
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex flex-col gap-3 rounded-control border border-line bg-surface p-4">
          <div className={`h-5 w-48 ${bar}`} />
          <div className={`h-4 w-32 ${bar}`} />
          <div className={`h-16 w-full ${bar}`} />
        </div>
      ))}
    </div>
  );
}

export default async function PurchaseReviewPage() {
  await requireAdmin();
  return (
    <>
      <PageHeader title="Compras por validar" description="Compras que llegaron del sistema de origen y no cuentan como venta hasta que un administrador las confirme o rechace." />
      <AdminTabs current="compras" />
      <Suspense fallback={<Skeleton />}>
        <Sections />
      </Suspense>
    </>
  );
}

async function Sections() {
  const db = await getDb();
  const [pending, resolved] = await Promise.all([pendingSales(db), recentlyResolved(db)]);
  const cards: PendingCard[] = pending.rows.map((s) => ({
    id: s.id,
    externalSaleId: s.externalSaleId,
    contactId: s.contactId,
    contactName: s.contactName,
    amountLabel: formatMoney(s.amount, s.currency),
    // Only MXN is confirmed as is; a missing amount or another currency is captured in MXN (D-014-13/14).
    needsAmount: s.amount === null || (s.currency !== null && s.currency !== DOMAIN_CURRENCY),
    occurredLabel: s.occurredAt ? formatDateTime(s.occurredAt) : null,
    receivedLabel: formatDateTime(s.receivedAt),
    category: s.category,
    isAutocharge: s.isAutocharge === true,
    reasons: s.reasons.map((r) => PENDING_REASON_LABELS[r]),
  }));

  return (
    <>
      <section aria-labelledby="pendientes" className="mb-8 flex flex-col gap-3">
        <h2 id="pendientes" className="text-lg font-semibold">
          Pendientes
        </h2>
        <p className="text-sm text-muted tabular-nums" data-testid="pending-count">
          {pending.total} {pending.total === 1 ? "compra" : "compras"}
          {pending.total > PENDING_LIMIT ? `; se muestran las ${PENDING_LIMIT} más antiguas` : ""}
        </p>
        <ReviewBoard sales={cards} />
      </section>

      <section aria-labelledby="resueltas" className="flex flex-col gap-3">
        <h2 id="resueltas" className="text-lg font-semibold">
          Resueltas recientemente
        </h2>
        <p className="text-sm text-muted">Las {RESOLVED_LIMIT} revisiones más recientes, con quién y cuándo las resolvió.</p>
        {resolved.length === 0 ? (
          <EmptyState title="Sin revisiones">Todavía no se ha confirmado ni rechazado ninguna compra.</EmptyState>
        ) : (
          <div tabIndex={0} role="region" aria-labelledby="resueltas" className="overflow-x-auto">
            <table className={TABLE} data-testid="resolved-table">
              <thead>
                <tr className="border-b border-line text-left">
                  <th scope="col" className={TH}>Resuelta</th>
                  <th scope="col" className={TH}>Contacto</th>
                  <th scope="col" className={TH}>Importe</th>
                  <th scope="col" className={TH}>Resultado</th>
                  <th scope="col" className={TH}>Por</th>
                  <th scope="col" className={TH}>Nota o motivo</th>
                </tr>
              </thead>
              <tbody>
                {resolved.map((row) => (
                  <tr key={row.id} className="border-b border-line align-top last:border-0">
                    <td className="p-2 whitespace-nowrap tabular-nums">{formatDateTime(row.reviewedAt)}</td>
                    <td className="p-2">
                      <Link href={`/app/contactos/${row.contactId}`} className="font-medium text-brand-deep underline underline-offset-4">
                        {row.contactName}
                      </Link>
                    </td>
                    <td className="p-2 whitespace-nowrap tabular-nums">{formatMoney(row.amount, row.currency)}</td>
                    <td className="p-2">{RESOLUTION[row.status]}</td>
                    <td className="p-2 break-all">{row.reviewer}</td>
                    <td className="p-2 min-w-48">{row.note ?? "—"}</td>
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
