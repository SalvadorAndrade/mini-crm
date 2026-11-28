// Contacts list: server-side search and pagination (25 per page). Search helps find; it never identifies (R-06).
import Link from "next/link";
import { Suspense } from "react";
import { PlusIcon, SearchIcon } from "@/components/icons";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FormMessage } from "@/components/ui/form-message";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";
import { Bar, SkeletonRegion, TableSkeleton } from "@/components/ui/skeleton";
import { TextField } from "@/components/ui/text-field";
import { listContacts } from "@/crm/contacts";
import { formatAgo, formatDate } from "@/crm/format";
import { getDb } from "@/db/client";
import { currentUser } from "../current-user";

export const dynamic = "force-dynamic";

type Search = Promise<{ q?: string | string[]; pagina?: string | string[]; elegir?: string | string[] }>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

function phoneLabel(value: string | null) {
  return value ?? "—";
}

/** “Registered” (Sprint 014, T9): when the contact was created in the CRM, not its latest activity or source-system registration. Shows the date and elapsed time in Mexico City. */
function Registered({ at, now }: { at: Date; now: Date }) {
  return (
    <>
      <time dateTime={at.toISOString()} className="tabular-nums">
        {formatDate(at)}
      </time>
      <span className="block text-muted">{formatAgo(at, now)}</span>
    </>
  );
}

export default async function ContactsPage({ searchParams }: { searchParams: Search }) {
  await currentUser();
  const sp = await searchParams;
  const q = one(sp.q).slice(0, 200);
  const choosing = one(sp.elegir) === "oportunidad";
  const page = Number.parseInt(one(sp.pagina), 10) || 1;
  const hrefFor = (p: number) => `/app/contactos?${new URLSearchParams({ ...(q ? { q } : {}), ...(choosing ? { elegir: "oportunidad" } : {}), pagina: String(p) })}`;

  return (
    <>
      <PageHeader title="Contactos" description="Personas y empresas con sus correos y teléfonos normalizados.">
        <div className="mt-3">
          <Link href="/app/contactos/nuevo" className={buttonClasses("primary")}>
            <PlusIcon className="size-5" />
            Nuevo contacto
          </Link>
        </div>
      </PageHeader>
      {choosing && <FormMessage tone="status">Busca o crea el contacto de la oportunidad y usa «Nueva oportunidad» en su ficha.</FormMessage>}
      <form role="search" method="get" className="my-4 flex flex-col gap-2 sm:flex-row sm:items-end">
        {choosing && <input type="hidden" name="elegir" value="oportunidad" />}
        <TextField label="Buscar" name="q" type="search" defaultValue={q} hint="Nombre, empresa, correo o teléfono completos." className="sm:w-96" />
        <button type="submit" className={buttonClasses("secondary", "sm:mb-7")}>
          <SearchIcon className="size-4" />
          Buscar
        </button>
      </form>

      {/* Keyed by search and page, so each change shows the skeleton instead of the previous results. */}
      <Suspense key={`${q}|${page}`} fallback={<ContactsSkeleton />}>
        <Results q={q} requested={page} hrefFor={hrefFor} />
      </Suspense>
    </>
  );
}

// T10: the count line and the table (cards below md) while the contacts are read.
function ContactsSkeleton() {
  return (
    <SkeletonRegion label="Cargando contactos" className="flex flex-col gap-2">
      <Bar className="h-4 w-56" />
      <TableSkeleton columns={6} />
    </SkeletonRegion>
  );
}

async function Results({ q, requested, hrefFor }: { q: string; requested: number; hrefFor: (p: number) => string }) {
  const { rows, total, page, pages } = await listContacts(await getDb(), { q, page: requested });
  const now = new Date();
  return (
    <>
      {rows.length === 0 ? (
        <EmptyState title={q ? "Sin resultados" : "Todavía no hay contactos"}>
          {q ? "No hay contactos que coincidan con la búsqueda." : "Crea el primero con «Nuevo contacto»."}
        </EmptyState>
      ) : (
        <>
          <p className="mb-2 text-sm text-muted" aria-live="polite">
            {total} {total === 1 ? "contacto" : "contactos"}, del más reciente al más antiguo. «Registrado» es la fecha de alta en el CRM.
          </p>
          <table className="hidden w-full border-collapse overflow-hidden rounded-control border border-line bg-surface shadow-card text-sm md:table">
            <thead>
              <tr className="border-b border-line text-left">
                <th scope="col" className="p-2 font-semibold">Nombre</th>
                <th scope="col" className="p-2 font-semibold">Empresa</th>
                <th scope="col" className="p-2 font-semibold">Correo</th>
                <th scope="col" className="p-2 font-semibold">Teléfono</th>
                <th scope="col" className="p-2 text-right font-semibold">Oportunidades abiertas</th>
                <th scope="col" className="p-2 font-semibold">Registrado</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b border-line last:border-0">
                  <td className="p-2">
                    <Link href={`/app/contactos/${c.id}`} className="font-medium text-brand-deep underline underline-offset-4">
                      {c.displayName}
                    </Link>
                  </td>
                  <td className="p-2">{c.company ?? "—"}</td>
                  <td className="p-2 break-all">{c.email ?? "—"}</td>
                  <td className="p-2 tabular-nums">{phoneLabel(c.phone)}</td>
                  <td className="p-2 text-right tabular-nums">{c.openOpportunities}</td>
                  <td className="p-2 whitespace-nowrap" data-registered>
                    <Registered at={c.createdAt} now={now} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="flex flex-col gap-2 md:hidden">
            {rows.map((c) => (
              <li key={c.id} className="rounded-control border border-line bg-surface shadow-card p-3 text-sm">
                <Link href={`/app/contactos/${c.id}`} className="font-medium text-brand-deep underline underline-offset-4">
                  {c.displayName}
                </Link>
                <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 text-muted">
                  <dt>Empresa</dt>
                  <dd className="text-ink">{c.company ?? "—"}</dd>
                  <dt>Correo</dt>
                  <dd className="break-all text-ink">{c.email ?? "—"}</dd>
                  <dt>Teléfono</dt>
                  <dd className="text-ink tabular-nums">{phoneLabel(c.phone)}</dd>
                  <dt>Abiertas</dt>
                  <dd className="text-ink tabular-nums">{c.openOpportunities}</dd>
                  <dt>Registrado</dt>
                  <dd className="text-ink">
                    <Registered at={c.createdAt} now={now} />
                  </dd>
                </dl>
              </li>
            ))}
          </ul>
          <Pagination page={page} pages={pages} hrefFor={hrefFor} />
        </>
      )}
    </>
  );
}
