// datetime-local in America/Mexico_City ↔ instants (D-004-10, AC-FUP-02 format part). Mexico City is UTC−6 all year.
import { describe, expect, it } from "vitest";
import { localDateTimeInDays, parseIsoInstant, parseLocalDateTime, toLocalInput } from "./datetime";
import { requiredBody } from "./rules";

describe("parseIsoInstant (Sprint 014: admin-captured occurred_at)", () => {
  it.each([
    ["2026-11-05T18:00:00Z", "2026-11-05T18:00:00.000Z"],
    ["2026-11-05T12:00:00-06:00", "2026-11-05T18:00:00.000Z"], // Mexico City offset
    ["2026-11-05T18:00Z", "2026-11-05T18:00:00.000Z"], // seconds optional
    ["2026-11-05T18:00:00.123456789+00:00", "2026-11-05T18:00:00.123Z"], // fraction truncated to ms
    ["2024-02-29T00:00:00Z", "2024-02-29T00:00:00.000Z"], // leap day
    ["2000-02-29T23:59:59Z", "2000-02-29T23:59:59.000Z"], // divisible by 400: leap
    ["2026-01-31T00:00:00Z", "2026-01-31T00:00:00.000Z"],
    ["2026-04-30T23:59:59+05:30", "2026-04-30T18:29:59.000Z"],
    ["2026-12-31T23:00:00-06:00", "2027-01-01T05:00:00.000Z"], // crosses the UTC year
    [" 2026-11-05T18:00:00Z ", "2026-11-05T18:00:00.000Z"], // trimmed
  ])("%s → %s", (raw, iso) => {
    expect(parseIsoInstant(raw)?.toISOString()).toBe(iso);
  });

  it.each([
    "2026-02-29T00:00:00Z", // 29 Feb of a common year (Date would give 1 March)
    "2100-02-29T00:00:00Z", // divisible by 100, not by 400: common year
    "2026-02-30T00:00:00Z", // Date would give 2 March
    "2026-02-31T12:00:00Z", // Date would give 3 March
    "2026-04-31T00:00:00-06:00", // 30-day month; Date would give 1 May
    "2026-06-31T00:00:00Z",
    "2026-11-31T00:00:00Z",
    "2026-00-10T00:00:00Z", // month 00
    "2026-13-01T00:00:00Z", // month 13
    "2026-11-00T00:00:00Z", // day 00
    "2026-11-32T00:00:00Z",
    "2026-11-05T24:00:00Z", // Date would give the next day
    "2026-11-05T23:60:00Z",
    "2026-11-05T23:59:60Z", // no leap seconds
    "2026-11-05T12:00:00+24:00", // offset hour
    "2026-11-05T12:00:00+05:60", // offset minute
    "2026-11-05T12:00:00", // no zone
    "2026-11-05T12:00:00+0600", // offset without colon
    "2026-11-05", // date only
    "2026-11-05 12:00:00Z", // space instead of T
    "1999-12-31T23:59:59Z", // outside 2000–2100
    "2101-01-01T00:00:00Z",
    "",
  ])("rejects %s", (raw) => {
    expect(parseIsoInstant(raw)).toBeNull();
  });

  it("rejects non-strings", () => {
    for (const raw of [undefined, null, 1762365600000, new Date(), {}]) expect(parseIsoInstant(raw)).toBeNull();
  });
});

describe("parseLocalDateTime", () => {
  it.each([
    ["2026-11-03T09:00", "2026-11-03T15:00:00.000Z"],
    ["2026-11-03T00:00", "2026-11-03T06:00:00.000Z"], // midnight
    ["2026-11-30T23:59", "2026-12-01T05:59:00.000Z"], // end of month crosses the UTC day and month
    ["2026-12-31T22:30", "2027-01-01T04:30:00.000Z"], // end of year
    ["2028-02-29T12:00", "2028-02-29T18:00:00.000Z"], // leap day
    ["2026-04-05T02:30", "2026-04-05T08:30:00.000Z"], // the old DST start: no gap since 2022
  ])("%s → %s", (local, iso) => {
    expect(parseLocalDateTime(local)?.toISOString()).toBe(iso);
  });

  it.each(["", "2026-11-03", "2026-11-03 09:00", "2026-11-03T9:00", "2026-13-01T10:00", "2026-02-30T10:00", "2027-02-29T10:00", "2026-11-03T24:00", "1999-12-31T10:00", "2101-01-01T00:00", "x", null, 5])(
    "rejects %s",
    (raw) => {
      expect(parseLocalDateTime(raw)).toBeNull();
    },
  );

  it("round-trips with toLocalInput", () => {
    for (const local of ["2026-11-03T09:00", "2026-12-31T23:59", "2027-01-01T00:00"]) expect(toLocalInput(parseLocalDateTime(local)!)).toBe(local);
  });
});

describe("localDateTimeInDays (Sprint 014, T6: 3, 5 and 7 day presets)", () => {
  it("adds calendar days to today in Mexico City, at the typed time or 10:00", () => {
    const now = new Date("2026-11-17T16:00:00Z"); // 10:00 of the 17th in Mexico City
    expect(localDateTimeInDays(3, now)).toBe("2026-11-20T10:00");
    expect(localDateTimeInDays(5, now, "16:30")).toBe("2026-11-22T16:30");
    expect(localDateTimeInDays(7, now, "nope")).toBe("2026-11-24T10:00");
  });
  it("uses the Mexico City date, not the UTC one, late in the evening", () => {
    const now = new Date("2026-11-18T05:30:00Z"); // 23:30 of the 17th in Mexico City, already the 18th in UTC
    expect(localDateTimeInDays(3, now)).toBe("2026-11-20T10:00");
  });
  it("crosses month and year ends, and the result is a valid local value", () => {
    expect(localDateTimeInDays(7, new Date("2026-12-28T18:00:00Z"))).toBe("2027-01-04T10:00");
    expect(localDateTimeInDays(3, new Date("2028-02-27T18:00:00Z"))).toBe("2028-03-01T10:00"); // leap year
    expect(parseLocalDateTime(localDateTimeInDays(5, new Date("2026-11-17T16:00:00Z")))).not.toBeNull();
  });
});

describe("requiredBody", () => {
  it("trims, keeps inner line breaks and enforces 1–max", () => {
    expect(requiredBody("  a\nb  ", "el texto", 10)).toEqual({ ok: true, value: "a\nb" });
    expect(requiredBody(" \n ", "el texto", 10)).toMatchObject({ ok: false });
    expect(requiredBody("x".repeat(11), "el texto", 10)).toMatchObject({ ok: false, error: "Usa como máximo 10 caracteres." });
    expect(requiredBody("x".repeat(10), "el texto", 10)).toMatchObject({ ok: true });
  });
});
