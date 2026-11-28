// Server-side authorization for every protected resource. Supabase Auth proves the identity; public.users decides access.
import { forbidden, redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { resolveAccess } from "./app-user";
import type { AuthIdentity } from "./rules";
import { createSupabaseServerClient } from "./supabase";

export type CurrentUser = { id: string; name: string | null; email: string; role: "admin" | "user" };

/** getUser() asks Supabase Auth on every call, so a logged-out or deleted session is rejected immediately. */
export async function getAuthIdentity(): Promise<AuthIdentity | null> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const { user } = data;
  return {
    id: user.id,
    email: user.email ?? null,
    emailConfirmed: Boolean(user.email_confirmed_at),
    tampered: Boolean(user.new_email) || (user.identities ?? []).some((i) => i.provider !== "email") || (user.factors ?? []).length > 0,
  };
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const identity = await getAuthIdentity();
  if (!identity) return null;
  const decision = await resolveAccess(await getDb(), identity);
  if (!decision.ok) return null;
  const { entry } = decision;
  return { id: entry.id, name: entry.name, email: entry.email, role: entry.role };
}

/** For pages: redirects to /login without a valid session or an active, linked allowlist row. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** For admin pages and actions (R-16): no session → /login; a signed-in `user` → 403 (forbidden.tsx). */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "admin") forbidden();
  return user;
}
