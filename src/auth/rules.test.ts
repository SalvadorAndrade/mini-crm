import { describe, expect, it } from "vitest";
import { decideAccess, decideLink, EMAIL_LINK_MAX_AGE_S, isFreshEmailLink, normalizeEmail, type AllowlistEntry, type AuthIdentity } from "./rules";

const NOW = 1_800_000_000;
const AUTH_ID = "6f1c2a4e-0000-4000-8000-000000000001";
const identity = (over: Partial<AuthIdentity> = {}): AuthIdentity => ({ id: AUTH_ID, email: "ana@example.test", emailConfirmed: true, tampered: false, ...over });
const entry = (over: Partial<AllowlistEntry> = {}): AllowlistEntry => ({
  id: "u1",
  email: "ana@example.test",
  authUserId: null,
  active: true,
  role: "user",
  name: null,
  ...over,
});
const emailLink = [{ method: "email/signup", timestamp: NOW - 60 }];

describe("normalizeEmail", () => {
  it("trims and lower-cases", () => expect(normalizeEmail("  Ana@Example.TEST ")).toBe("ana@example.test"));
});

describe("decideAccess", () => {
  it("lets in a confirmed identity linked to an active row", () => {
    expect(decideAccess(identity(), entry({ authUserId: AUTH_ID }))).toEqual({ ok: true, entry: entry({ authUserId: AUTH_ID }) });
  });
  it("rejects an unconfirmed email", () => expect(decideAccess(identity({ emailConfirmed: false }), entry())).toEqual({ ok: false, reason: "email_unverified" }));
  it("rejects an identity with no linked row (allowlisted by email only is not enough)", () => {
    expect(decideAccess(identity(), undefined)).toEqual({ ok: false, reason: "not_allowlisted" });
  });
  it("rejects an account a third party may have altered (pending email change, other identity or MFA factor)", () => {
    expect(decideAccess(identity({ tampered: true }), entry({ authUserId: AUTH_ID }))).toEqual({ ok: false, reason: "account_tampered" });
  });
  it("rejects an inactive row", () => expect(decideAccess(identity(), entry({ authUserId: AUTH_ID, active: false }))).toEqual({ ok: false, reason: "inactive" }));
});

describe("isFreshEmailLink", () => {
  it("accepts a recent email link (PKCE confirmation is recorded as email/signup, recovery as recovery)", () => {
    expect(isFreshEmailLink(emailLink, NOW)).toBe(true);
    expect(isFreshEmailLink([{ method: "recovery", timestamp: NOW }], NOW)).toBe(true);
    expect(isFreshEmailLink([{ method: "password", timestamp: NOW - 10 }, { method: "recovery", timestamp: NOW }], NOW)).toBe(true);
  });
  it("rejects a password session, an unknown method, a stale link, a future timestamp and a missing claim", () => {
    expect(isFreshEmailLink([{ method: "password", timestamp: NOW }], NOW)).toBe(false);
    expect(isFreshEmailLink([{ method: "otp", timestamp: NOW }], NOW)).toBe(false);
    expect(isFreshEmailLink([{ method: "email/signup", timestamp: NOW - EMAIL_LINK_MAX_AGE_S - 1 }], NOW)).toBe(false);
    expect(isFreshEmailLink([{ method: "recovery", timestamp: NOW + 3600 }], NOW)).toBe(false);
    expect(isFreshEmailLink(undefined, NOW)).toBe(false);
  });
});

describe("decideLink", () => {
  it("links an active, unlinked allowlist row from an email-link session", () => {
    expect(decideLink(identity(), emailLink, NOW, undefined, entry())).toEqual({ ok: true, entry: entry() });
  });
  it("blocks pre-registration takeover: a password session never links", () => {
    expect(decideLink(identity(), [{ method: "password", timestamp: NOW }], NOW, undefined, entry())).toEqual({ ok: false, reason: "not_email_link" });
  });
  it("never links an altered account, even from a fresh email link", () => {
    expect(decideLink(identity({ tampered: true }), emailLink, NOW, undefined, entry())).toEqual({ ok: false, reason: "account_tampered" });
  });
  it("is idempotent for the same Supabase user", () => {
    const linked = entry({ authUserId: AUTH_ID });
    expect(decideLink(identity(), emailLink, NOW, linked, linked)).toEqual({ ok: true, entry: linked });
  });
  it("is idempotent when a concurrent request links the row between the two lookups (double submit)", () => {
    const linked = entry({ authUserId: AUTH_ID });
    expect(decideLink(identity(), emailLink, NOW, undefined, linked)).toEqual({ ok: true, entry: linked });
    expect(decideLink(identity(), emailLink, NOW, undefined, entry({ authUserId: AUTH_ID, active: false }))).toEqual({ ok: false, reason: "inactive" });
  });
  it("never re-links an address already bound to another Supabase user", () => {
    expect(decideLink(identity(), emailLink, NOW, undefined, entry({ authUserId: "other" }))).toEqual({ ok: false, reason: "link_conflict" });
  });
  it("rejects addresses outside the allowlist, inactive rows and unconfirmed emails", () => {
    expect(decideLink(identity(), emailLink, NOW, undefined, undefined)).toEqual({ ok: false, reason: "not_allowlisted" });
    expect(decideLink(identity(), emailLink, NOW, undefined, entry({ active: false }))).toEqual({ ok: false, reason: "inactive" });
    expect(decideLink(identity({ emailConfirmed: false }), emailLink, NOW, undefined, entry())).toEqual({ ok: false, reason: "email_unverified" });
  });
});
