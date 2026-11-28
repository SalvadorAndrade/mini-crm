"use server";
// Server actions for sign-up, email links, login, password recovery, password setting and logout.
// Messages never reveal whether an address is allowlisted or registered.
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { checkLink, linkAuthUser } from "./app-user";
import { getAuthIdentity } from "./guards";
import { normalizeEmail, type AuthMethod } from "./rules";
import { createSupabaseServerClient, emailLinkRedirectUrl } from "./supabase";

const MIN_PASSWORD_LENGTH = 12;

function field(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

/** The password is chosen only after the email link proves ownership; sign-up sends a random, discarded one. */
function throwawayPassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return `${btoa(String.fromCharCode(...bytes))}aA1!`;
}

export async function signUpAction(form: FormData) {
  const email = normalizeEmail(field(form, "email"));
  if (email) {
    const supabase = await createSupabaseServerClient();
    // The Before User Created hook rejects addresses outside the allowlist; the outcome is not disclosed.
    const { error } = await supabase.auth.signUp({
      email,
      password: throwawayPassword(),
      options: { emailRedirectTo: emailLinkRedirectUrl() },
    });
    if (error) console.warn(`auth: signup_rejected status=${error.status ?? "?"}`);
  }
  redirect("/signup?sent=1");
}

export async function forgotPasswordAction(form: FormData) {
  const email = normalizeEmail(field(form, "email"));
  if (email) {
    const supabase = await createSupabaseServerClient();
    // The recovery link lands on /auth/confirm and then /set-password; same outcome for any address.
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: emailLinkRedirectUrl() });
    if (error) console.warn(`auth: recovery_failed status=${error.status ?? "?"}`);
  }
  redirect("/forgot-password?sent=1");
}

/**
 * Supabase verifies the email link and returns here with a PKCE `code`. It can only be exchanged together with the
 * code-verifier cookie stored when this browser asked for the link, so a code opened in another browser fails, and
 * within 5 minutes of the request (Supabase Auth flow state, `flow_state_expired`), whenever the link is clicked.
 * The address is already confirmed by then, so the way forward is a new link from /forgot-password.
 */
export async function confirmEmailLinkAction(form: FormData) {
  const code = field(form, "code");
  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) redirect("/set-password");
    console.warn(`auth: link_exchange_failed code=${error.code ?? "?"}`);
  }
  redirect("/forgot-password?error=link");
}

export async function loginAction(form: FormData) {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: normalizeEmail(field(form, "email")),
    password: field(form, "password"),
  });
  if (error) redirect("/login?error=1");
  redirect("/app");
}

export async function setPasswordAction(form: FormData) {
  const password = field(form, "password");
  if (password.length < MIN_PASSWORD_LENGTH) redirect("/set-password?error=length");
  const supabase = await createSupabaseServerClient();
  const identity = await getAuthIdentity();
  const { data: claims } = await supabase.auth.getClaims();
  if (!identity || !claims) redirect("/login");
  const amr = claims.claims.amr as AuthMethod[] | undefined;
  const db = await getDb();
  const deny = async (reason: string) => {
    console.warn(`auth: denied_${reason}`);
    await supabase.auth.signOut({ scope: "local" });
    redirect("/denied");
  };
  // Order matters: nothing is linked until the password is changed AND every other session (e.g. of someone who
  // pre-registered the address with their own password) is revoked. Any failure leaves the row unlinked.
  const preview = await checkLink(db, identity, amr);
  if (!preview.ok) await deny(preview.reason);
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/set-password?error=weak");
  const { error: revokeError } = await supabase.auth.signOut({ scope: "others" });
  if (revokeError) {
    console.warn("auth: revoke_others_failed");
    redirect("/set-password?error=retry");
  }
  const decision = await linkAuthUser(db, identity, amr);
  if (!decision.ok) await deny(decision.reason);
  redirect("/app");
}

export async function logoutAction() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/login");
}
