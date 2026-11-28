// `datetime-local` values are wall-clock times of America/Mexico_City (D-004-10); the database stores instants (UTC).
// Conversion with Intl only (no library and no fixed offset), so a future change of the zone rules is picked up.
export const ZONE = "America/Mexico_City";

const PARTS = new Intl.DateTimeFormat("en-US", {
  timeZone: ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** Wall-clock fields of an instant in Mexico City. */
function wallClock(instant: number) {
  const p = Object.fromEntries(PARTS.formatToParts(new Date(instant)).map((x) => [x.type, x.value]));
  return { year: +p.year, month: +p.month, day: +p.day, hour: +p.hour, minute: +p.minute, second: +p.second };
}

/** Offset (ms) of Mexico City at that instant: wall clock read as UTC minus the instant. */
function offsetAt(instant: number): number {
  const w = wallClock(instant);
  return Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second) - Math.floor(instant / 1000) * 1000;
}

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

/**
 * "YYYY-MM-DDTHH:MM" in Mexico City → instant. Rejects malformed or impossible values and years outside 2000–2100.
 * Whether the instant is in the future is decided by PostgreSQL in the write transaction, not here.
 */
export function parseLocalDateTime(raw: unknown): Date | null {
  if (typeof raw !== "string") return null;
  const m = LOCAL.exec(raw.trim());
  if (!m) return null;
  const [year, month, day, hour, minute] = m.slice(1).map(Number);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || hour > 23 || minute > 59) return null;
  const asUtc = Date.UTC(year, month - 1, day, hour, minute);
  if (new Date(asUtc).getUTCDate() !== day) return null; // 31 of a 30-day month, 29 Feb of a common year
  let instant = asUtc - offsetAt(asUtc);
  instant = asUtc - offsetAt(instant); // second pass in case the guess crossed an offset change
  const w = wallClock(instant);
  if (w.year !== year || w.month !== month || w.day !== day || w.hour !== hour || w.minute !== minute) return null;
  return new Date(instant);
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(?:Z|([+-])(\d{2}):(\d{2}))$/;

/**
 * Strict ISO-8601 instant with an explicit zone (Z or ±HH:MM) → Date. Every field is checked before building the
 * instant, because Date parsing silently normalizes impossible values (30 February → 2 March, 24:00 → next day).
 * Rejects month 00/13, a day beyond the month (leap years included), hour > 23, minute or second > 59, an offset beyond
 * ±23:59, and years outside 2000–2100 as parseLocalDateTime does. Whether it is in the future is the caller's rule.
 */
export function parseIsoInstant(raw: unknown): Date | null {
  if (typeof raw !== "string") return null;
  const m = ISO.exec(raw.trim());
  if (!m) return null;
  const [year, month, day, hour, minute] = m.slice(1, 6).map(Number);
  const second = m[6] ? Number(m[6]) : 0;
  const ms = m[7] ? Number(m[7].slice(0, 3).padEnd(3, "0")) : 0;
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) return null;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate(); // day 0 of the next month: leap years included
  if (day > daysInMonth) return null;
  let offsetMinutes = 0;
  if (m[8]) {
    const [oh, om] = [Number(m[9]), Number(m[10])];
    if (oh > 23 || om > 59) return null;
    offsetMinutes = (m[8] === "-" ? -1 : 1) * (oh * 60 + om);
  }
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second, ms) - offsetMinutes * 60_000);
}

/** Instant → "YYYY-MM-DDTHH:MM" in Mexico City, for the value of a `datetime-local` input. */
export function toLocalInput(date: Date): string {
  const w = wallClock(date.getTime());
  const two = (n: number) => String(n).padStart(2, "0");
  return `${w.year}-${two(w.month)}-${two(w.day)}T${two(w.hour)}:${two(w.minute)}`;
}

export const PRESET_DEFAULT_TIME = "10:00";
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Date presets of the follow-up forms (Sprint 014, T6): the calendar day `days` after today in Mexico City, at `time`
 * ("HH:MM", the one already typed in the field) or PRESET_DEFAULT_TIME. Calendar days, not 24-hour blocks, so the
 * result is the same date whatever the hour of the click.
 */
export function localDateTimeInDays(days: number, now: Date, time?: string): string {
  const w = wallClock(now.getTime());
  const day = new Date(Date.UTC(w.year, w.month - 1, w.day + days));
  return `${day.toISOString().slice(0, 10)}T${time && TIME.test(time) ? time : PRESET_DEFAULT_TIME}`;
}
