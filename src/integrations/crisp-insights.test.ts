// Validation of the optional AI extraction (source-system-api-catalog.md §6). Synthetic values only.
import { describe, expect, it } from "vitest";
import { FACT_MAX, parseInsights, SUMMARY_MAX } from "./crisp-insights";

const valid = (overrides: Record<string, unknown> = {}) => ({
  company: { value: "[syn] Empresa", basis: "explicit" },
  business_activity: { value: "Comercio minorista", basis: "inferred" },
  need: { value: "Recordatorios de pago", basis: "explicit" },
  service_interest: { value: "sms", basis: "explicit" },
  estimated_volume: { value: null, basis: null },
  summary: "  El prospecto   pide precios\u0007 de SMS.  ",
  missing_info: ["estimated_volume", "email", "email"],
  interest_level: { value: "alto", reason: "Pregunta por precio y plan." },
  ...overrides,
});

describe("parseInsights", () => {
  it("is absent without the block", () => {
    expect(parseInsights(undefined)).toEqual({ insights: null, ignored: false });
    expect(parseInsights(null)).toEqual({ insights: null, ignored: false });
  });

  it("normalizes a valid block: unknown facts → null, tidy text, unique missing_info", () => {
    expect(parseInsights({ ...valid(), extra: "x" })).toEqual({
      ignored: false,
      insights: {
        company: { value: "[syn] Empresa", basis: "explicit" },
        business_activity: { value: "Comercio minorista", basis: "inferred" },
        need: { value: "Recordatorios de pago", basis: "explicit" },
        service_interest: { value: "sms", basis: "explicit" },
        estimated_volume: null,
        summary: "El prospecto pide precios de SMS.",
        missing_info: ["estimated_volume", "email"],
        interest_level: { value: "alto", reason: "Pregunta por precio y plan." },
      },
    });
  });

  it("cuts long text instead of rejecting it", () => {
    const parsed = parseInsights(valid({ need: { value: "x".repeat(FACT_MAX + 50), basis: "explicit" }, summary: "y".repeat(SUMMARY_MAX + 50) }));
    expect(parsed.insights?.need?.value).toHaveLength(FACT_MAX);
    expect(parsed.insights?.summary).toHaveLength(SUMMARY_MAX);
  });

  it("an unknown interest level value of null means no level", () => {
    expect(parseInsights(valid({ interest_level: { value: null, reason: "Pocos mensajes" } })).insights?.interest_level).toBeNull();
  });

  it("an empty extraction is stored as absent", () => {
    const empty = { company: null, summary: null, missing_info: [], interest_level: null };
    expect(parseInsights(empty)).toEqual({ insights: null, ignored: false });
  });

  it.each([
    ["not an object", "texto"],
    ["array", []],
    ["value without basis", valid({ need: { value: "algo" } })],
    ["unknown basis", valid({ need: { value: "algo", basis: "guess" } })],
    ["service outside the list", valid({ service_interest: { value: "fax", basis: "explicit" } })],
    ["number as text", valid({ summary: 42 })],
    ["unknown interest level", valid({ interest_level: { value: "altísimo", reason: null } })],
    ["unknown missing field", valid({ missing_info: ["rfc"] })],
    ["missing_info not a list", valid({ missing_info: "email" })],
  ])("drops the whole block when invalid: %s", (_name, raw) => {
    expect(parseInsights(raw)).toEqual({ insights: null, ignored: true });
  });
});
