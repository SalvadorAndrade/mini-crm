import { afterEach, describe, expect, it, vi } from "vitest";
import { emailLinkRedirectUrl } from "./supabase";

afterEach(() => vi.unstubAllEnvs());

describe("emailLinkRedirectUrl", () => {
  it("builds /auth/confirm from the configured origin", () => {
    vi.stubEnv("APP_URL", "https://crm.example.test");
    expect(emailLinkRedirectUrl()).toBe("https://crm.example.test/auth/confirm");
    vi.stubEnv("APP_URL", "https://crm.example.test/");
    expect(emailLinkRedirectUrl()).toBe("https://crm.example.test/auth/confirm");
    vi.stubEnv("APP_URL", "http://localhost:8787");
    expect(emailLinkRedirectUrl()).toBe("http://localhost:8787/auth/confirm");
  });
  it("local development: the loopback origin of the dev server", () => {
    vi.stubEnv("RENDER", undefined);
    vi.stubEnv("APP_URL", "http://localhost:3000");
    expect(emailLinkRedirectUrl()).toBe("http://localhost:3000/auth/confirm");
    vi.stubEnv("APP_URL", "http://127.0.0.1:3302");
    expect(emailLinkRedirectUrl()).toBe("http://127.0.0.1:3302/auth/confirm");
  });

  it("evaluation on Render: the public https origin, never loopback (the link would send people to localhost)", () => {
    vi.stubEnv("RENDER", "true");
    vi.stubEnv("APP_URL", "https://crm.example.test");
    expect(emailLinkRedirectUrl()).toBe("https://crm.example.test/auth/confirm");
    for (const value of ["http://localhost:3000", "http://127.0.0.1:3000", "https://localhost"]) {
      vi.stubEnv("APP_URL", value);
      expect(() => emailLinkRedirectUrl(), value).toThrow(/public origin on Render/);
    }
  });

  it("fails closed when APP_URL is missing, not absolute, plain http outside loopback or more than an origin", () => {
    for (const value of [undefined, "", "crm.example.test", "http://crm.example.test", "https://crm.example.test/app", "https://crm.example.test?x=1", "https://user@crm.example.test", "javascript:alert(1)"]) {
      vi.stubEnv("APP_URL", value);
      expect(() => emailLinkRedirectUrl(), String(value)).toThrow(/APP_URL/);
    }
  });
});
