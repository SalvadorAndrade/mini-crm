// Dates are stored as instants (UTC) and shown in America/Mexico_City (R-04, presentation only).
const DATE_TIME = new Intl.DateTimeFormat("es-MX", {
  timeZone: "America/Mexico_City",
  day: "2-digit",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function formatDateTime(date: Date): string {
  return DATE_TIME.format(date);
}

const DATE = new Intl.DateTimeFormat("es-MX", { timeZone: "America/Mexico_City", day: "2-digit", month: "short", year: "numeric" });

export function formatDate(date: Date): string {
  return DATE.format(date);
}

const DAY_KEY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City", year: "numeric", month: "2-digit", day: "2-digit" });
const RELATIVE = new Intl.RelativeTimeFormat("es-MX", { numeric: "auto" });
const DAY_MS = 86_400_000;

/**
 * How long ago, in calendar days of Mexico City (Sprint 014, T9: «Registrado» of a contact): «hoy», «ayer», «hace 3
 * días», then whole weeks, months (30 days) and years (365 days). A date after `now` (clock skew) reads «hoy».
 */
export function formatAgo(date: Date, now: Date): string {
  const days = Math.round((Date.parse(DAY_KEY.format(now)) - Date.parse(DAY_KEY.format(date))) / DAY_MS);
  if (days <= 0) return RELATIVE.format(0, "day");
  if (days < 7) return RELATIVE.format(-days, "day");
  if (days < 30) return RELATIVE.format(-Math.floor(days / 7), "week");
  if (days < 365) return RELATIVE.format(-Math.floor(days / 30), "month");
  return RELATIVE.format(-Math.floor(days / 365), "year");
}

const DECIMAL = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1 });

/** Medians and averages of the dashboard: one decimal at most; «—» when there is no value (Sprint 011). */
export function formatDecimal(value: number | null): string {
  return value === null ? "—" : DECIMAL.format(value);
}

/** Decimal string and ISO 4217 code as stored in sales (D-007-6), without currency conversion (D-009-1, P-07). */
export function formatMoney(amount: string | null, currency: string | null): string {
  if (amount === null || currency === null) return "Sin importe";
  const value = Number(amount);
  if (!Number.isFinite(value)) return `${amount} ${currency}`;
  try {
    return new Intl.NumberFormat("es-MX", { style: "currency", currency, currencyDisplay: "code" }).format(value);
  } catch {
    return `${amount} ${currency}`;
  }
}
