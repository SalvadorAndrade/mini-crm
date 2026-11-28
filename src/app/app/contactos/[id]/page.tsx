// Contact detail: data, every identifier (primary marked), its opportunities and its signup and sales (Sprint 009); the
// main action creates an opportunity.
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertIcon, ArrowLeftIcon, PlusIcon } from "@/components/icons";
import { buttonClasses } from "@/components/ui/button";
import { OwnerLabel } from "@/components/ui/owner-label";
import { PageHeader } from "@/components/ui/page-header";
import { StatusBadge } from "@/components/ui/status-badge";
import { getContact } from "@/crm/contacts";
import { formatDateTime, formatMoney } from "@/crm/format";
import { isUuid } from "@/crm/rules";
import { getDb } from "@/db/client";
import { currentUser } from "../../current-user";

export const dynamic = "force-dynamic";

const TYPE_LABEL = { email: "Correo", phone: "Teléfono" } as const;
const SALE_STATUS = { confirmed: "Confirmada", pending_review: "Pendiente de revisión", rejected: "Rechazada" } as const;

export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  await currentUser();
  const { id } = await params;
  const contact = isUuid(id) ? await getContact(await getDb(), id) : undefined;
  if (!contact) notFound();

  return (
    <>
      <Link href="/app/contactos" className="mb-3 inline-flex items-center gap-1 font-medium text-brand-deep underline underline-offset-4">
        <ArrowLeftIcon className="size-4" />
        Contactos
      </Link>
      <PageHeader title={contact.displayName} description={contact.company ?? undefined}>
        <div className="mt-3 flex flex-wrap gap-3">
          <Link href={`/app/oportunidades/nueva?contacto=${contact.id}`} className={buttonClasses("primary")}>
            <PlusIcon className="size-5" />
            Nueva oportunidad
          </Link>
          <Link href={`/app/contactos/${contact.id}/editar`} className={buttonClasses("ghost")}>
            Editar
          </Link>
        </div>
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-2">
        <section aria-labelledby="datos" className="rounded-control border border-line bg-surface shadow-card p-4">
          <h2 id="datos" className="mb-3 text-lg font-semibold">Datos</h2>
          {/* break-words: a long name or a creator shown by email must wrap inside the column at 375 px. */}
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 [&>dd]:break-words">
            <dt className="text-muted">Nombre</dt>
            <dd>{contact.displayName}</dd>
            <dt className="text-muted">Empresa</dt>
            <dd>{contact.company ?? "—"}</dd>
            <dt className="text-muted">Creado por</dt>
            <dd>{contact.createdByName ?? "—"}</dd>
            <dt className="text-muted">Creado</dt>
            <dd>{formatDateTime(contact.createdAt)}</dd>
          </dl>
        </section>

        <section aria-labelledby="identificadores" className="rounded-control border border-line bg-surface shadow-card p-4">
          <h2 id="identificadores" className="mb-3 text-lg font-semibold">Identificadores</h2>
          {contact.identifiers.length === 0 ? (
            <p className="flex items-start gap-2 text-ink">
              <AlertIcon className="mt-0.5 size-5 shrink-0" />
              Sin correo ni teléfono: no se podrá identificar en integraciones.
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {contact.identifiers.map((i) => (
                <li key={`${i.type}:${i.value}`} className="flex flex-wrap items-baseline gap-x-2">
                  <span className="text-muted">{TYPE_LABEL[i.type]}</span>
                  <span className="break-all tabular-nums">{i.value}</span>
                  {i.isPrimary && <span className="text-sm text-muted">(principal)</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section aria-labelledby="oportunidades" className="mt-4 rounded-control border border-line bg-surface shadow-card p-4">
        <h2 id="oportunidades" className="mb-3 text-lg font-semibold">Oportunidades</h2>
        {contact.opportunities.length === 0 ? (
          <p className="text-muted">Este contacto no tiene oportunidades.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {contact.opportunities.map((o) => (
              <li key={o.id} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:gap-3">
                <Link href={`/app/oportunidades/${o.id}`} className="font-medium text-brand-deep underline underline-offset-4 sm:flex-1">
                  {o.title}
                </Link>
                <StatusBadge stage={o.stage} />
                <span className="text-sm">
                  <OwnerLabel name={o.ownerName} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="compras" className="mt-4 rounded-control border border-line bg-surface shadow-card p-4">
        <h2 id="compras" className="mb-3 text-lg font-semibold">Alta y compras</h2>
        <dl className="mb-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
          <dt className="text-muted">Alta en el sistema de origen</dt>
          <dd data-testid="signed-up">{contact.signedUpAt ? formatDateTime(contact.signedUpAt) : "Sin alta registrada"}</dd>
          <dt className="text-muted">Cuenta del sistema de origen</dt>
          <dd className="break-all">{contact.externalAccountId ?? "—"}</dd>
        </dl>
        {contact.sales.length === 0 ? (
          <p className="text-muted">Sin compras registradas.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {contact.sales.map((s) => (
              <li key={s.id} data-sale-id={s.externalSaleId} className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:gap-3">
                <span className="font-medium tabular-nums sm:w-40">{formatMoney(s.amount, s.currency)}</span>
                <span className="text-sm sm:w-44">{s.occurredAt ? formatDateTime(s.occurredAt) : "Sin fecha de compra"}</span>
                <span className="text-sm">{s.status === "confirmed" && !s.occurredAt ? "Pendiente de revisión" : SALE_STATUS[s.status]}</span>
                <span className="text-sm sm:flex-1 sm:text-right">
                  {s.opportunityId ? (
                    <Link href={`/app/oportunidades/${s.opportunityId}`} className="text-brand-deep underline underline-offset-4">
                      {s.opportunityTitle}
                    </Link>
                  ) : (
                    <span className="text-muted">Sin atribución</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
