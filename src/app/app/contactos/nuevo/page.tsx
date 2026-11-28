import { PageHeader } from "@/components/ui/page-header";
import { currentUser } from "../../current-user";
import { createContactAction } from "../actions";
import { ContactForm } from "../contact-form";

export const dynamic = "force-dynamic";

export default async function NewContactPage() {
  await currentUser();
  return (
    <>
      <PageHeader title="Nuevo contacto" description="Correo y teléfono son opcionales; si existen, deben ser únicos." />
      <ContactForm action={createContactAction} initial={{ displayName: "", company: "", email: "", phone: "" }} submitLabel="Guardar" cancelHref="/app/contactos" />
    </>
  );
}
