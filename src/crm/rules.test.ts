import { describe, expect, it } from "vitest";
import { formatDateTime } from "./format";
import { isOpenStage, isUuid, optionalText, parseVersion, requiredText } from "./rules";

describe("stages (R-01, R-02, DC-13)", () => {
  it("only open stages are valid destinations for a user", () => {
    expect(["nueva", "contactada", "en_negociacion"].every(isOpenStage)).toBe(true);
    expect(isOpenStage("ganada")).toBe(false);
    expect(isOpenStage("perdida")).toBe(false);
    expect(isOpenStage("NUEVA")).toBe(false);
    expect(isOpenStage(undefined)).toBe(false);
  });
});

describe("form validation", () => {
  it("requires 1–200 characters after tidying", () => {
    expect(requiredText("  Plan   anual ", "el título")).toEqual({ ok: true, value: "Plan anual" });
    expect(requiredText("   ", "el título")).toEqual({ ok: false, error: "Escribe el título." });
    expect(requiredText("x".repeat(200), "el título")).toMatchObject({ ok: true });
    expect(requiredText("x".repeat(201), "el título")).toMatchObject({ ok: false });
  });

  it("optional text becomes null when empty", () => {
    expect(optionalText("  ")).toEqual({ ok: true, value: null });
    expect(optionalText("x".repeat(201))).toMatchObject({ ok: false });
  });

  it("parses versions and ids strictly", () => {
    expect(parseVersion("3")).toBe(3);
    expect(parseVersion("0")).toBeNull();
    expect(parseVersion("1.5")).toBeNull();
    expect(parseVersion(null)).toBeNull();
    expect(isUuid("6f1c2c8e-1b2a-4c3d-9e8f-0a1b2c3d4e5f")).toBe(true);
    expect(isUuid("6f1c2c8e' or 1=1 --")).toBe(false);
  });
});

describe("formatDateTime (America/Mexico_City)", () => {
  it("shows UTC instants in Mexico City time", () => {
    const text = formatDateTime(new Date("2026-11-02T16:15:00Z"));
    expect(text).toContain("10:15");
    expect(text).toContain("2026");
  });
});
