import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { getOpportunity } from "@/crm/opportunities";
import { isUuid } from "@/crm/rules";
import { getDb } from "@/db/client";
import { currentUser } from "../../../current-user";
import { updateTitleAction } from "../../actions";
import { TitleForm } from "../../title-form";

export const dynamic = "force-dynamic";

export default async function EditOpportunityPage({ params }: { params: Promise<{ id: string }> }) {
  await currentUser();
  const { id } = await params;
  const opportunity = isUuid(id) ? await getOpportunity(await getDb(), id) : undefined;
  if (!opportunity) notFound();
  return (
    <>
      <PageHeader title="Editar oportunidad" description={opportunity.contactName} />
      <TitleForm
        action={updateTitleAction}
        initialTitle={opportunity.title}
        submitLabel="Guardar cambios"
        cancelHref={`/app/oportunidades/${opportunity.id}`}
        hidden={{ id: opportunity.id, version: String(opportunity.version) }}
      />
    </>
  );
}
