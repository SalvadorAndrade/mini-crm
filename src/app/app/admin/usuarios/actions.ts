"use server";
// User administration actions (Sprint 012). requireAdmin() first: no session → /login, a `user` → 403. The domain
// functions check the actor again inside their transaction, and the browser never chooses who acts.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/auth/guards";
import { addAllowlistUser, setUserActive, type AdminWriteResult } from "@/auth/users";
import { getDb } from "@/db/client";

export type AddUserState = { email: string; role: string; error?: string; message?: string; added?: string };

const ADD_ERRORS: Record<Exclude<AdminWriteResult, { ok: true }>["kind"], string> = {
  invalid_email: "Escribe un correo válido.",
  invalid_role: "Elige un rol.",
  duplicate: "Ese correo ya está en la lista de usuarios.",
  forbidden: "Tu cuenta ya no tiene permiso para administrar usuarios.",
  not_found: "El usuario ya no existe.",
  self: "No puedes cambiar tu propia cuenta.",
  last_admin: "Debe quedar al menos un administrador activo.",
};

export async function addUserAction(_prev: AddUserState, form: FormData): Promise<AddUserState> {
  const admin = await requireAdmin();
  const email = String(form.get("email") ?? "").slice(0, 300);
  const role = String(form.get("role") ?? "");
  const result = await addAllowlistUser(await getDb(), admin.id, email, role);
  if (!result.ok) {
    const field = result.kind === "invalid_email" || result.kind === "duplicate";
    return { email, role, ...(field ? { error: ADD_ERRORS[result.kind] } : { message: ADD_ERRORS[result.kind] }) };
  }
  revalidatePath("/app/admin/usuarios");
  return { email: "", role: "user", added: email.trim().toLowerCase() };
}

/** Activate or deactivate; the outcome comes back as a fixed notice code (?aviso=…), never echoed from input. */
export async function setUserActiveAction(form: FormData) {
  const admin = await requireAdmin();
  const id = form.get("id");
  const active = form.get("active");
  if (typeof id !== "string" || (active !== "true" && active !== "false")) redirect("/app/admin/usuarios?aviso=invalido");
  const result = await setUserActive(await getDb(), admin.id, id, active === "true");
  const notice = result.ok ? (active === "true" ? "activado" : "desactivado") : result.kind;
  redirect(`/app/admin/usuarios?aviso=${notice}`);
}
