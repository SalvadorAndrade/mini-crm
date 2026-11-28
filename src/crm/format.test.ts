// Amounts as stored in sales (D-007-6) shown with their ISO code and no currency conversion (D-009-1).
import { describe, expect, it } from "vitest";
import { formatAgo, formatDate, formatMoney } from "./format";

const plain = (s: string) => s.replace(/\s/g, " ");

describe("formatMoney", () => {
  it("formats the decimal string with its currency code", () => {
    expect(plain(formatMoney("1500.50", "MXN"))).toBe("MXN 1,500.50");
    expect(plain(formatMoney("99.90", "USD"))).toBe("USD 99.90");
    expect(plain(formatMoney("0.00", "MXN"))).toBe("MXN 0.00");
  });

  it("has a text for a sale without amount and falls back for an unknown code", () => {
    expect(formatMoney(null, null)).toBe("Sin importe");
    expect(formatMoney("10.00", null)).toBe("Sin importe");
    expect(plain(formatMoney("10.00", "ZZZ"))).toContain("10.00");
  });
});

describe("formatAgo and formatDate (Sprint 014, T9: «Registrado» in Mexico City)", () => {
  // 2026-11-17 10:00 in Mexico City (UTC−6).
  const now = new Date("2026-11-17T16:00:00Z");
  it("counts calendar days in Mexico City, not 24-hour blocks", () => {
    expect(formatAgo(new Date("2026-11-17T06:00:00Z"), now)).toBe("hoy"); // 00:00 local, same day
    expect(formatAgo(new Date("2026-11-17T05:59:59Z"), now)).toBe("ayer"); // 23:59:59 local of the 16th
    expect(formatAgo(new Date("2026-11-14T12:00:00Z"), now)).toBe("hace 3 días");
  });
  it("then weeks, months and years; a future instant reads «hoy»", () => {
    expect(formatAgo(new Date("2026-11-03T12:00:00Z"), now)).toBe("hace 2 semanas");
    expect(formatAgo(new Date("2026-09-01T12:00:00Z"), now)).toBe("hace 2 meses");
    expect(formatAgo(new Date("2024-11-01T12:00:00Z"), now)).toBe("hace 2 años");
    expect(formatAgo(new Date("2026-11-18T12:00:00Z"), now)).toBe("hoy");
  });
  it("formats the date in Mexico City", () => {
    expect(plain(formatDate(new Date("2026-11-17T05:59:59Z")))).toBe(plain(formatDate(new Date("2026-11-16T12:00:00Z"))));
    expect(formatDate(new Date("2026-11-17T16:00:00Z"))).toMatch(/17/);
  });
});
