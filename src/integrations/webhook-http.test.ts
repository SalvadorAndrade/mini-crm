// Transport and bearer authentication of the webhooks (contratos §0). Synthetic secrets only.
import { describe, expect, it } from "vitest";
import { bearerMatches, isJsonContentType, isSecretConfigured, MAX_BODY_BYTES, parseJsonBody, readCappedBody } from "./webhook-http";

const SECRET = "a".repeat(64);

describe("bearerMatches", () => {
  it("accepts only the exact bearer token", () => {
    expect(bearerMatches(`Bearer ${SECRET}`, SECRET)).toBe(true);
    for (const header of [null, "", SECRET, `bearer ${SECRET}`, `Bearer ${SECRET}x`, `Bearer ${SECRET.slice(1)}`, `Basic ${SECRET}`, `Bearer  ${SECRET}`]) {
      expect(bearerMatches(header, SECRET)).toBe(false);
    }
  });
});

describe("isSecretConfigured", () => {
  it("requires a token of at least 32 random bytes", () => {
    expect(isSecretConfigured(undefined)).toBe(false);
    expect(isSecretConfigured("short")).toBe(false);
    expect(isSecretConfigured(SECRET)).toBe(true);
  });
});

describe("isJsonContentType", () => {
  it("accepts application/json in UTF-8 only", () => {
    expect(isJsonContentType("application/json")).toBe(true);
    expect(isJsonContentType("application/json; charset=UTF-8")).toBe(true);
    expect(isJsonContentType("application/json; charset=latin1")).toBe(false);
    expect(isJsonContentType("text/plain")).toBe(false);
    expect(isJsonContentType(null)).toBe(false);
  });
});

describe("readCappedBody and parseJsonBody", () => {
  const post = (body: string, headers: Record<string, string> = {}) =>
    new Request("http://localhost/api/webhooks/crisp", { method: "POST", body, headers });

  it("reads up to 64 KiB and rejects more, also when Content-Length lies", async () => {
    expect(await readCappedBody(post("x".repeat(MAX_BODY_BYTES)))).toMatchObject({ ok: true });
    expect(await readCappedBody(post("x".repeat(MAX_BODY_BYTES + 1)))).toMatchObject({ ok: false, error: { http: 413 } });
    expect(await readCappedBody(post("{}", { "content-length": String(MAX_BODY_BYTES + 1) }))).toMatchObject({ ok: false, error: { http: 413 } });
  });

  it("rejects invalid UTF-8 and invalid JSON without echoing them", () => {
    expect(parseJsonBody(new Uint8Array([0x7b, 0xff, 0x7d]))).toEqual({ ok: false, error: { http: 400, code: "invalid_payload", fields: [] } });
    expect(parseJsonBody(new TextEncoder().encode("{nope"))).toMatchObject({ ok: false });
    expect(parseJsonBody(new TextEncoder().encode('{"a":1}'))).toEqual({ ok: true, value: { a: 1 } });
  });
});
