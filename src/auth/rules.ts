// Access rules for email + password sign-in through Supabase Auth (DC-05 rev. 2). Pure functions: no I/O, no runtime APIs.

/**
 * Identity verified by Supabase Auth (getUser), reduced to what the CRM decides on. `tampered` flags changes a third
 * party could have made while holding a pre-registered account: a pending email change, a non-email identity or an
 * MFA factor. The CRM uses none of them, so any of them blocks linking and access.
 */
export type AuthIdentity = { id: string; email: string | null; emailConfirmed: boolean; tampered: boolean };

/** Allowlist row in public.users. Role and active flag are assigned only by the backend or an administrator. */
export type AllowlistEntry = {
  id: string;
  email: string;
  authUserId: string | null;
  active: boolean;
  role: "admin" | "user";
  name: string | null;
};

export type DenyReason = "email_unverified" | "account_tampered" | "not_allowlisted" | "inactive" | "not_email_link" | "link_conflict";

export type AccessDecision = { ok: true; entry: AllowlistEntry } | { ok: false; reason: DenyReason };

/** Authentication methods recorded in the Supabase JWT `amr` claim. */
export type AuthMethod = { method: string; timestamp: number };

// A link from the confirmation or recovery email proves ownership of the address; a password login does not.
// With the default templates and PKCE, Supabase Auth records them as `email/signup` and `recovery` (verified locally,
// docs/operations/poc-a8-default-email-pkce.md).
const EMAIL_LINK_METHODS = new Set(["email/signup", "recovery"]);
export const EMAIL_LINK_MAX_AGE_S = 15 * 60;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Every protected request: only a confirmed identity already linked to an active allowlist row gets in. */
export function decideAccess(identity: AuthIdentity, byAuthId: AllowlistEntry | undefined): AccessDecision {
  if (!identity.emailConfirmed) return { ok: false, reason: "email_unverified" };
  if (identity.tampered) return { ok: false, reason: "account_tampered" };
  if (!byAuthId) return { ok: false, reason: "not_allowlisted" };
  return byAuthId.active ? { ok: true, entry: byAuthId } : { ok: false, reason: "inactive" };
}

/** True when the session comes from an email link (sign-up confirmation or recovery) opened recently. */
export function isFreshEmailLink(amr: readonly AuthMethod[] | undefined, nowS: number, maxAgeS = EMAIL_LINK_MAX_AGE_S): boolean {
  return (amr ?? []).some((m) => EMAIL_LINK_METHODS.has(m.method) && nowS - m.timestamp <= maxAgeS && m.timestamp <= nowS + 60);
}

/**
 * Linking happens only when the owner sets a password from the email link. This closes pre-registration takeover:
 * someone who signed up an allowlisted address with their own password never gets an email-link session.
 */
export function decideLink(
  identity: AuthIdentity,
  amr: readonly AuthMethod[] | undefined,
  nowS: number,
  byAuthId: AllowlistEntry | undefined,
  byEmail: AllowlistEntry | undefined,
): AccessDecision {
  if (!identity.emailConfirmed || !identity.email) return { ok: false, reason: "email_unverified" };
  if (identity.tampered) return { ok: false, reason: "account_tampered" };
  if (!isFreshEmailLink(amr, nowS)) return { ok: false, reason: "not_email_link" };
  if (byAuthId) return byAuthId.active ? { ok: true, entry: byAuthId } : { ok: false, reason: "inactive" };
  if (!byEmail) return { ok: false, reason: "not_allowlisted" };
  // The address is already linked to another Supabase user (e.g. the Auth user was deleted and recreated). Linked to this
  // same user means a concurrent request linked it between the two lookups (double submit): not a conflict.
  if (byEmail.authUserId !== null && byEmail.authUserId !== identity.id) return { ok: false, reason: "link_conflict" };
  return byEmail.active ? { ok: true, entry: byEmail } : { ok: false, reason: "inactive" };
}
