// Signup and purchase contracts (contratos §2–§3): strict envelope, field names in errors, minimization and keys.
import { describe, expect, it } from "vitest";
import { minimizePurchaseEvent, parsePurchaseEvent, purchaseIdempotencyKey } from "./purchase-payload";
import { minimizeSignupEvent, parseSignupEvent, signupIdempotencyKey } from "./signup-payload";

const envelope = (eventType: string, data: Record<string, unknown>) => ({ schema_version: "1", event_type: eventType, source: "n8n", data });
const signup = (data: Record<string, unknown> = {}) => envelope("signup", { external_account_id: 123, signed_up_at: "2026-11-05T10:00:00-06:00", email: " Ana@Example.test ", phone: "55 1234 5678", ...data });
const purchase = (data: Record<string, unknown> = {}) => envelope("purchase", { sale_id: "v-1", status: "confirmed", amount: "10", currency: "MXN", external_account_id: "u-1", occurred_at: "2026-11-05T18:00:00Z", ...data });

describe("parseSignupEvent", () => {
  it("normalizes identifiers and instants, accepts numeric account ids and drops unknown fields", () => {
    const parsed = parseSignupEvent({ ...signup({ utm_source: "x", ip: "203.0.113.9" }), extra: 1 });
    expect(parsed).toEqual({
      ok: true,
      event: { schemaVersion: "1", eventId: null, externalAccountId: "123", signedUpAt: "2026-11-05T16:00:00.000Z", contact: { name: null, email: "ana@example.test", phone: "+525512345678", company: null }, sandbox: null, ignoredFields: [] },
    });
    expect(signupIdempotencyKey({ externalAccountId: "123" })).toBe("signup:123");
  });

  it("rejects contract errors by name, never by value", () => {
    expect(parseSignupEvent({ ...signup(), schema_version: "2" })).toEqual({ ok: false, error: { http: 422, code: "unsupported_schema_version" } });
    expect(parseSignupEvent({ ...signup(), event_type: "purchase" })).toEqual({ ok: false, error: { http: 422, code: "unsupported_event_type" } });
    expect(parseSignupEvent({ ...signup({ external_account_id: null, sandbox: "sí" }), source: "web" })).toEqual({
      ok: false,
      error: { http: 400, code: "invalid_payload", fields: ["source", "data.external_account_id", "data.sandbox"] },
    });
  });

  it("a malformed email is ignored by name and never blocks the signup; the minimized event has no values", () => {
    const parsed = parseSignupEvent(signup({ email: "no-es-correo", name: "[syn] Ana" }));
    if (!parsed.ok) throw new Error("expected ok");
    expect(parsed.event.ignoredFields).toEqual(["data.email"]);
    const stored = JSON.stringify(minimizeSignupEvent(parsed.event));
    for (const value of ["Ana", "no-es-correo", "5512345678"]) expect(stored).not.toContain(value);
  });
});

describe("parsePurchaseEvent", () => {
  it("normalizes the amount to two decimals and keeps an absent effective date as null", () => {
    const parsed = parsePurchaseEvent(purchase({ amount: "1500.5", occurred_at: undefined }));
    expect(parsed).toMatchObject({ ok: true, event: { amount: "1500.50", currency: "MXN", occurredAt: null, status: "confirmed" } });
    expect(purchaseIdempotencyKey({ saleId: "v-1", status: "confirmed" })).toBe("purchase:v-1:confirmed");
  });

  it("a missing amount, currency or date is accepted for the backend to classify; a declared currency is normalized (Sprint 014)", () => {
    expect(parsePurchaseEvent(purchase({ amount: undefined, currency: undefined, occurred_at: undefined }))).toMatchObject({ ok: true, event: { amount: null, currency: null, occurredAt: null, success: null } });
    expect(parsePurchaseEvent(purchase({ currency: " mxn " }))).toMatchObject({ ok: true, event: { currency: "MXN" } });
    expect(parsePurchaseEvent(purchase({ currency: "usd", success: false }))).toMatchObject({ ok: true, event: { currency: "USD", success: false } });
    expect(parsePurchaseEvent(purchase({ status: "pending_review", amount: undefined, currency: undefined })).ok).toBe(true);
  });

  it.each([
    [{ status: "refunded" }, ["data.status"]],
    [{ amount: 10 }, ["data.amount"]],
    [{ amount: "-1" }, ["data.amount"]],
    [{ currency: "MX" }, ["data.currency"]],
    [{ currency: 484 }, ["data.currency"]],
    [{ success: "false" }, ["data.success"]],
    [{ occurred_at: "2026-11-05" }, ["data.occurred_at"]],
    [{ sale_id: "" }, ["data.sale_id"]],
    [{ external_account_id: undefined }, ["data.external_account_id"]],
  ])("rejects %j", (data, fields) => {
    expect(parsePurchaseEvent(purchase(data))).toEqual({ ok: false, error: { http: 400, code: "invalid_payload", fields } });
  });

  it("the minimized event keeps statuses and ids, not the amount nor the email", () => {
    const parsed = parsePurchaseEvent(purchase({ amount: "777.77", email: "compra@example.test" }));
    if (!parsed.ok) throw new Error("expected ok");
    const stored = JSON.stringify(minimizePurchaseEvent(parsed.event, "won"));
    expect(stored).toContain('"attribution":"won"');
    for (const value of ["777", "compra@example.test"]) expect(stored).not.toContain(value);
  });
});
