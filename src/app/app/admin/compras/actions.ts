"use server";
// Purchase review actions (Sprint 014, D-014-08/09). requireAdmin() first: no session → /login, a `user` → 403. The
// domain functions check the actor again inside their transaction; the browser sends only the sale, the captured values
// and the note, never who reviews or when. They return a fixed result code that «Compras por validar» turns into text.
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/auth/guards";
import { getDb } from "@/db/client";
import { parseLocalDateTime } from "@/crm/datetime";
import { confirmPendingSale, rejectPendingSale, type ReviewFailure } from "@/crm/sale-review";
import type { Attribution } from "@/integrations/purchase";

export type SaleReviewState = { result?: "confirmed" | "rejected" | ReviewFailure["kind"]; fields?: string[]; attribution?: Attribution };

const field = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v.slice(0, 2000) : undefined;
};

// The screen sends a datetime-local value in Mexico City; an ISO instant with zone passes through unchanged.
const instant = (v: string | undefined) => (v === undefined ? v : (parseLocalDateTime(v)?.toISOString() ?? v));

function revalidate(contact: string) {
  revalidatePath("/app");
  revalidatePath("/app/admin/compras");
  revalidatePath(`/app/contactos/${contact}`);
}

export async function confirmSaleAction(_prev: SaleReviewState, form: FormData): Promise<SaleReviewState> {
  const admin = await requireAdmin();
  const result = await confirmPendingSale(await getDb(), admin.id, field(form, "sale") ?? "", {
    amount: field(form, "amount"),
    occurredAt: instant(field(form, "occurred_at")),
    note: field(form, "note"),
  });
  if (!result.ok) return { result: result.kind, fields: result.fields };
  revalidate(result.contact);
  return { result: "confirmed", attribution: result.attribution };
}

export async function rejectSaleAction(_prev: SaleReviewState, form: FormData): Promise<SaleReviewState> {
  const admin = await requireAdmin();
  const result = await rejectPendingSale(await getDb(), admin.id, field(form, "sale") ?? "", field(form, "reason"));
  if (!result.ok) return { result: result.kind, fields: result.fields };
  revalidate(result.contact);
  return { result: "rejected" };
}
