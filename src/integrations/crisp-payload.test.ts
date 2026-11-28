// Contract validation, idempotency key and minimization of the Crisp event (contratos §1). Synthetic values only.
import { describe, expect, it } from "vitest";
import { crispIdempotencyKey, minimizeCrispEvent, parseCrispEvent } from "./crisp-payload";

const valid = (overrides: Record<string, unknown> = {}, data: Record<string, unknown> = {}) => ({
  schema_version: "1",
  event_type: "crisp.crm_info",
  occurred_at: "2026-11-04T10:00:00-06:00",
  source: "n8n",
  data: {
    crisp: { session_id: "syn-t1-session_1", website_id: "syn-site" },
    operator: { email: "Agente@Example.test" },
    contact: { name: "  [syn]   Cliente  ", email: " Cliente@Example.TEST ", phone: "55 1234 5678", company: "[syn] Empresa" },
    enrichment: { status: "not_found" },
    ...data,
  },
  ...overrides,
});

describe("parseCrispEvent", () => {
  it("normalizes a valid event and ignores unknown fields", () => {
    const result = parseCrispEvent({ ...valid(), extra: "x", data: { ...valid().data, messages: ["hola"] } });
    expect(result).toEqual({
      ok: true,
      event: {
        schemaVersion: "1",
        eventId: null,
        occurredAt: "2026-11-04T16:00:00.000Z",
        sessionId: "syn-t1-session_1",
        websiteId: "syn-site",
        operatorEmail: "agente@example.test",
        contact: { name: "[syn] Cliente", email: "cliente@example.test", phone: "+525512345678", company: "[syn] Empresa" },
        enrichment: { status: "not_found", externalAccountId: null },
        insights: null,
        processing: null,
        ignoredFields: [],
      },
    });
  });

  it("rejects a missing session_id with the field name only (400)", () => {
    const result = parseCrispEvent(valid({}, { crisp: { website_id: "syn-site" } }));
    expect(result).toEqual({ ok: false, error: { http: 400, code: "invalid_payload", fields: ["data.crisp.session_id"] } });
  });

  it.each([
    [{ schema_version: "2" }, 422, "unsupported_schema_version"],
    [{ event_type: "signup" }, 422, "unsupported_event_type"],
    [{ schema_version: undefined }, 400, "invalid_payload"],
    [{ occurred_at: "2026-11-04 10:00" }, 400, "invalid_payload"],
    [{ occurred_at: "2026-11-04T10:00:00" }, 400, "invalid_payload"],
    [{ source: "crisp" }, 400, "invalid_payload"],
    [{ data: "x" }, 400, "invalid_payload"],
  ])("rejects %j", (overrides, http, code) => {
    const result = parseCrispEvent(valid(overrides));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toMatchObject({ http, code });
  });

  it("requires a known enrichment status", () => {
    const result = parseCrispEvent(valid({}, { enrichment: { status: "maybe" } }));
    expect(result).toMatchObject({ ok: false, error: { fields: ["data.enrichment.status"] } });
  });

  it("rejects wrong types but drops malformed identifiers without blocking the event", () => {
    expect(parseCrispEvent(valid({}, { contact: { name: 42 } }))).toMatchObject({ ok: false, error: { fields: ["data.contact.name"] } });
    const result = parseCrispEvent(valid({}, { contact: { email: "no-es-correo", phone: "123" } }));
    expect(result).toMatchObject({ ok: true, event: { contact: { email: null, phone: null }, ignoredFields: ["data.contact.email", "data.contact.phone"] } });
  });

  it("keeps external_account_id only when the enrichment found the user (L3)", () => {
    const found = parseCrispEvent(valid({}, { enrichment: { status: "found", external_account_id: "syn-42" } }));
    expect(found).toMatchObject({ ok: true, event: { enrichment: { status: "found", externalAccountId: "syn-42" } } });
    const error = parseCrispEvent(valid({}, { enrichment: { status: "error", external_account_id: "syn-42" } }));
    expect(error).toMatchObject({ ok: true, event: { enrichment: { status: "error", externalAccountId: null }, ignoredFields: ["data.enrichment.external_account_id"] } });
  });

  it("keeps valid insights and drops invalid ones without blocking the event", () => {
    const insights = { need: { value: "[syn] Recordatorios", basis: "explicit" }, missing_info: ["email"], interest_level: { value: "medio", reason: null } };
    expect(parseCrispEvent(valid({}, { insights }))).toMatchObject({ ok: true, event: { insights: { need: { value: "[syn] Recordatorios" } }, ignoredFields: [] } });
    const bad = parseCrispEvent(valid({}, { insights: { need: { value: "x", basis: "guess" } } }));
    expect(bad).toMatchObject({ ok: true, event: { insights: null, ignoredFields: ["data.insights"] } });
  });

  it("keeps n8n diagnostics (statuses only) and drops invalid ones without blocking the event", () => {
    const ok = parseCrispEvent(valid({}, { processing: { insights_status: "error", crisp_errors: ["messages", "messages"] } }));
    expect(ok).toMatchObject({ ok: true, event: { processing: { insightsStatus: "error", crispErrors: ["messages"] }, ignoredFields: [] } });
    for (const processing of [{ insights_status: "maybe" }, { insights_status: "ok", crisp_errors: ["core"] }, "ok"]) {
      expect(parseCrispEvent(valid({}, { processing }))).toMatchObject({ ok: true, event: { processing: null, ignoredFields: ["data.processing"] } });
    }
  });

  it("never echoes values in errors", () => {
    const result = parseCrispEvent(valid({ occurred_at: "secret-value" }, { crisp: { session_id: "" } }));
    expect(JSON.stringify(result)).not.toContain("secret-value");
  });
});

describe("crispIdempotencyKey", () => {
  it("prefers event_id, otherwise session and canonical instant", () => {
    expect(crispIdempotencyKey({ eventId: "syn-evt-1", sessionId: "s", occurredAt: "x" })).toBe("syn-evt-1");
    const a = parseCrispEvent(valid({ occurred_at: "2026-11-04T10:00:00-06:00" }));
    const b = parseCrispEvent(valid({ occurred_at: "2026-11-04T16:00:00.000Z" }));
    if (!a.ok || !b.ok) throw new Error("expected valid events");
    expect(crispIdempotencyKey(a.event)).toBe("crisp:syn-t1-session_1:2026-11-04T16:00:00.000Z");
    expect(crispIdempotencyKey(b.event)).toBe(crispIdempotencyKey(a.event));
  });
});

describe("minimizeCrispEvent", () => {
  it("records whether insights came, never their text", () => {
    const parsed = parseCrispEvent(valid({}, { insights: { summary: "[syn] resumen privado" } }));
    if (!parsed.ok) throw new Error("expected a valid event");
    const stored = JSON.stringify(minimizeCrispEvent(parsed.event, null));
    expect(stored).not.toContain("resumen privado");
    expect(JSON.parse(stored)).toMatchObject({ insights: true, processing: null });
  });

  it("keeps ids and statuses, never contact values", () => {
    const parsed = parseCrispEvent(valid());
    if (!parsed.ok) throw new Error("expected a valid event");
    const stored = JSON.stringify(minimizeCrispEvent(parsed.event, "user-1"));
    for (const personal of ["Cliente", "cliente@example.test", "+525512345678", "Empresa", "agente@example.test"]) expect(stored).not.toContain(personal);
    expect(JSON.parse(stored)).toMatchObject({ session_id: "syn-t1-session_1", operator_user_id: "user-1", contact_fields: ["name", "email", "phone", "company"], insights: false });
  });
});
