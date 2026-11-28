// New opportunity, always from a contact (sprint-003.md §3.1): it starts in «Nueva» (R-01).
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon } from "@/components/icons";
import { PageHeader } from "@/components/ui/page-header";
import { getContact } from "@/crm/contacts";
import { listOwners } from "@/crm/opportunities";
import { isUuid } from "@/crm/rules";
import { getDb } from "@/db/client";
import { currentUser } from "../../current-user";
import { createOpportunityAction } from "../actions";
import { ownerOptions } from "../owner-options";
import { TitleForm } from "../title-form";

export const dynamic = "force-dynamic";

export default async function NewOpportunityPage({ searchParams }: { searchParams: Promise<{ contacto?: string | string[] }> }) {
  const user = await currentUser();
  const { contacto } = await searchParams;
  const db = await getDb();
  const contact = isUuid(contacto) ? await getContact(db, contacto) : undefined;
  if (!contact) notFound();
  return (
    <>
      <Link href={`/app/contactos/${contact.id}`} className="mb-3 inline-flex items-center gap-1 font-medium text-brand-deep underline underline-offset-4">
        <ArrowLeftIcon className="size-4" />
        {contact.displayName}
      </Link>
      <PageHeader title="Nueva oportunidad" description={`Para ${contact.displayName}. Empieza en la etapa «Nueva».`} />
      <TitleForm
        action={createOpportunityAction}
        initialTitle=""
        submitLabel="Crear oportunidad"
        cancelHref={`/app/contactos/${contact.id}`}
        hidden={{ contactId: contact.id }}
        owners={ownerOptions(await listOwners(db), user)}
      />
    </>
  );
}
