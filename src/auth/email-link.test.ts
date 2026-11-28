import { describe, expect, it } from "vitest";
import { emailLinkForward } from "./email-link";

describe("emailLinkForward (email link returned to the Site URL root)", () => {
  it("forwards the PKCE code or the error code, alone, to /auth/confirm", () => {
    expect(emailLinkForward({ code: "pkce-123" })).toBe("/auth/confirm?code=pkce-123");
    expect(emailLinkForward({ error: "access_denied", error_code: "otp_expired", error_description: "Email link is invalid or has expired" })).toBe(
      "/auth/confirm?error_code=otp_expired",
    );
    expect(emailLinkForward({ code: "a b&c", next: "https://evil.example", utm: "x" })).toBe("/auth/confirm?code=a+b%26c");
  });

  it("leaves a plain visit alone, and ignores repeated or empty parameters", () => {
    expect(emailLinkForward({})).toBeNull();
    expect(emailLinkForward({ next: "/app" })).toBeNull();
    expect(emailLinkForward({ code: "" })).toBeNull();
    expect(emailLinkForward({ code: ["a", "b"] })).toBeNull();
  });
});
