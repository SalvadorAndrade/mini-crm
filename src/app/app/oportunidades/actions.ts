"use server";
// Opportunity actions. requireUser() first in each one; ids, versions, stages and owners are validated on the server.
import { redirect } from "next/navigation";
import { requireUser } from "@/auth/guards";
import { getDb } from "@/db/client";
import {
  assignOwner,
  createOpportunity,
  loadColumnPage,
  moveStage,
  ownerFilterParam,
  parseOwnerFilter,
  updateTitle,
  type ColumnPage,
  type OpportunityWriteResult,
} from "@/crm/opportunities";
import { isUuid, parseVersion, requiredText } from "@/crm/rules";
import { messageFor, NOT_FOUND } from "./messages";

export type TitleFormState = { title: string; error?: string; message?: string };

const ownerValue = (raw: FormDataEntryValue | null) => (typeof raw === "string" && raw ? raw : null);

export async function createOpportunityAction(_prev: TitleFormState, form: FormData): Promise<TitleFormState> {
  const user = await requireUser();
  const title = String(form.get("title") ?? "").slice(0, 1000);
  const contactId = form.get("contactId");
  if (!isUuid(contactId)) return { title, message: NOT_FOUND };
  const parsed = requiredText(title, "el título");
  if (!parsed.ok) return { title, error: parsed.error };
  const result = await createOpportunity(await getDb(), { contactId, title: parsed.value, ownerUserId: ownerValue(form.get("owner")) }, user.id);
  if (!result.ok) return { title, message: messageFor(result) };
  redirect(`/app/oportunidades/${result.id}`);
}

export async function updateTitleAction(_prev: TitleFormState, form: FormData): Promise<TitleFormState> {
  await requireUser();
  const title = String(form.get("title") ?? "").slice(0, 1000);
  const id = form.get("id");
  const version = parseVersion(form.get("version"));
  if (!isUuid(id) || version === null) return { title, message: NOT_FOUND };
  const parsed = requiredText(title, "el título");
  if (!parsed.ok) return { title, error: parsed.error };
  const result = await updateTitle(await getDb(), id, version, parsed.value);
  if (!result.ok) return { title, message: messageFor(result) };
  redirect(`/app/oportunidades/${id}`);
}

const NOTICE: Record<Exclude<OpportunityWriteResult, { ok: true }>["kind"], string> = {
  conflict: "conflicto",
  invalid: "invalido",
  closed: "cerrada",
  not_found: "no-existe",
};

/** Back to the pipeline (keeping the owner filter) or to the detail page; never to an arbitrary URL. */
function back(form: FormData, id: unknown, result: OpportunityWriteResult): never {
  const params = new URLSearchParams();
  if (!result.ok) params.set("aviso", NOTICE[result.kind]);
  if (form.get("volver") === "detalle" && isUuid(id)) redirect(`/app/oportunidades/${id}${params.size ? `?${params}` : ""}`);
  const owner = ownerFilterParam(parseOwnerFilter(form.get("responsable")));
  if (owner) params.set("responsable", owner);
  redirect(`/app/pipeline${params.size ? `?${params}` : ""}`);
}

export async function moveStageAction(form: FormData) {
  const user = await requireUser();
  const id = form.get("id");
  const version = parseVersion(form.get("version"));
  const result: OpportunityWriteResult =
    isUuid(id) && version !== null ? await moveStage(await getDb(), id, version, form.get("stage"), user.id) : { ok: false, kind: "not_found" };
  back(form, id, result);
}

export async function assignOwnerAction(form: FormData) {
  const user = await requireUser();
  const id = form.get("id");
  const version = parseVersion(form.get("version"));
  const result: OpportunityWriteResult =
    isUuid(id) && version !== null ? await assignOwner(await getDb(), id, version, ownerValue(form.get("owner")), user.id) : { ok: false, kind: "not_found" };
  back(form, id, result);
}

/** «Cargar más» of one Kanban column (keyset, sprint-003.md §3.2.1). */
export async function loadMoreAction(stage: string, owner: string, cursor: string): Promise<ColumnPage | null> {
  const user = await requireUser();
  const result = await loadColumnPage(await getDb(), { stage, filter: parseOwnerFilter(owner), cursor }, user.id);
  return result.ok ? result.page : null;
}
