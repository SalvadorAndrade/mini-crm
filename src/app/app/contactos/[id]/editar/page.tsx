import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { getContact } from "@/crm/contacts";
import { isUuid } from "@/crm/rules";
import { getDb } from "@/db/client";
import { currentUser } from "../../../current-user";
import { updateContactAction } from "../../actions";
import { ContactForm } from "../../contact-form";

export const dynamic = "force-dynamic";

export default async function EditContactPage({ params }: { params: Promise<{ id: string }> }) {
  await currentUser();
  const { id } = await params;
  const contact = isUuid(id) ? await getContact(await getDb(), id) : undefined;
  if (!contact) notFound();
  return (
    <>
      <PageHeader title="Editar contacto" description={contact.displayName} />
      <ContactForm
        action={updateContactAction}
        initial={{ displayName: contact.displayName, company: contact.company ?? "", email: contact.email ?? "", phone: contact.phone ?? "" }}
        submitLabel="Guardar cambios"
        cancelHref={`/app/contactos/${contact.id}`}
        hidden={{ id: contact.id, version: String(contact.version) }}
      />
    </>
  );
}
