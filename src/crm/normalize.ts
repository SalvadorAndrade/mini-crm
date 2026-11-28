// Normalization of contact data (sprint-003.md §5.2, R-06, R-19). Pure functions without dependencies; PostgreSQL
// CHECK constraints repeat the essential rules as a safety net. Names are tidied but never used to identify anyone.

export type Normalized = { ok: true; value: string | null } | { ok: false; error: string };

export const EMAIL_ERROR = "Escribe un correo válido, por ejemplo nombre@empresa.com.";
export const PHONE_ERROR = "Escribe 10 dígitos o el número con + y código de país.";

const EMAIL_MAX = 254;

/** Trimmed and lower case; exactly one @ with text on both sides, no whitespace, at most 254 characters. Empty → null. */
export function normalizeEmail(raw: string): Normalized {
  const value = raw.trim().toLowerCase();
  if (!value) return { ok: true, value: null };
  if (value.length > EMAIL_MAX || !/^[^\s@]+@[^\s@]+$/.test(value)) return { ok: false, error: EMAIL_ERROR };
  return { ok: true, value };
}

/**
 * E.164 with the Mexican rules of R-19: 10 digits → +52; 12 digits starting with 52 → +; +52 1 + 10 digits drops only
 * the old mobile 1; other +numbers are kept when they are E.164. Anything else is rejected. Empty → null.
 */
export function normalizePhone(raw: string): Normalized {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, value: null };
  const match = /^(\+?)(\d+)$/.exec(trimmed.replace(/[\s.()-]/g, ""));
  if (!match) return { ok: false, error: PHONE_ERROR };
  const [, plus, digits] = match;
  if (!plus) {
    if (digits.length === 10) return { ok: true, value: `+52${digits}` };
    if (digits.length === 12 && digits.startsWith("52")) return { ok: true, value: `+${digits}` };
    return { ok: false, error: PHONE_ERROR };
  }
  if (digits.startsWith("52")) {
    const national = digits.slice(2);
    if (national.length === 10) return { ok: true, value: `+52${national}` };
    if (national.length === 11 && national.startsWith("1")) return { ok: true, value: `+52${national.slice(1)}` };
    return { ok: false, error: PHONE_ERROR };
  }
  if (/^[1-9]\d{7,14}$/.test(digits)) return { ok: true, value: `+${digits}` };
  return { ok: false, error: PHONE_ERROR };
}

/** Trims and collapses inner whitespace. */
export function tidyText(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}
