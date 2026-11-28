// Cases of sprint-003.md §5.2.1 (phones) and AC-CON-01 (emails). Synthetic numbers only (55 0000 xxxx).
import { describe, expect, it } from "vitest";
import { normalizeEmail, normalizePhone, tidyText } from "./normalize";

describe("normalizePhone (R-19)", () => {
  it.each([
    ["5500001234", "+525500001234"],
    ["55 0000 1234", "+525500001234"],
    ["(55) 0000-1234", "+525500001234"],
    ["55.0000.1234", "+525500001234"],
    ["525500001234", "+525500001234"],
    ["+52 55 0000 1234", "+525500001234"],
    ["+52 1 55 0000 1234", "+525500001234"],
    ["+5215500001234", "+525500001234"],
    ["+1 415 555 0100", "+14155550100"],
    ["+44 20 7946 0000", "+442079460000"],
    ["+12345678", "+12345678"],
    ["+123456789012345", "+123456789012345"],
  ])("accepts %s → %s", (input, expected) => {
    expect(normalizePhone(input)).toEqual({ ok: true, value: expected });
  });

  it.each([
    "550000123",
    "55000012345",
    "5215500001234",
    "125500001234",
    "+52 55 0000 123",
    "+52 55 0000 12345",
    "+52 2 55 0000 1234",
    "+1234567",
    "+1234567890123456",
    "+0 555 0000 1234",
    "55-0000-12a4",
    "55 0000 1234 ext 2",
    "55+00001234",
    "++525500001234",
  ])("rejects %s", (input) => {
    expect(normalizePhone(input)).toMatchObject({ ok: false });
  });

  it.each(["", "   "])("treats %j as an empty field", (input) => {
    expect(normalizePhone(input)).toEqual({ ok: true, value: null });
  });
});

describe("normalizeEmail (AC-CON-01)", () => {
  it("trims and lowercases, so both spellings resolve to the same value", () => {
    expect(normalizeEmail("Ana@Example.com ")).toEqual(normalizeEmail("ana@example.com"));
    expect(normalizeEmail("  Ana.Ruiz+crm@Example.TEST ")).toEqual({ ok: true, value: "ana.ruiz+crm@example.test" });
  });

  it.each(["a@b@example.test", "ana ruiz@example.test", "ana@example .test", "@example.test", "ana@", "ana.example.test"])(
    "rejects %s",
    (input) => expect(normalizeEmail(input)).toMatchObject({ ok: false }),
  );

  it("accepts 254 characters and rejects 255", () => {
    const at = (n: number) => `${"a".repeat(n - "@example.test".length)}@example.test`;
    expect(normalizeEmail(at(254))).toMatchObject({ ok: true });
    expect(normalizeEmail(at(255))).toMatchObject({ ok: false });
  });

  it("treats an empty field as null", () => {
    expect(normalizeEmail("  ")).toEqual({ ok: true, value: null });
  });
});

describe("tidyText", () => {
  it("collapses whitespace without altering the name otherwise (names never identify, AC-CON-04)", () => {
    expect(tidyText("  Ana   Ruiz \n")).toBe("Ana Ruiz");
  });
});
