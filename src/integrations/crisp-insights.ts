// Optional AI extraction attached by n8n to the Crisp event (source-system-api-catalog.md §6). The CRM validates it again:
// closed enumerations, a basis for every value, bounded text. An invalid block is dropped whole and named in
// ignored_fields, so the extraction can never block the opportunity (same rule as D-005-3).
import { tidyText } from "@/crm/normalize";

export const INSIGHT_FACTS = ["company", "business_activity", "need", "service_interest", "estimated_volume"] as const;
export const MISSING_INFO = [...INSIGHT_FACTS, "email", "phone"] as const;
export const SERVICE_INTERESTS = ["sms", "whatsapp", "email", "voz", "otro"] as const;
export const INTEREST_LEVELS = ["alto", "medio", "bajo"] as const;
export const BASES = ["explicit", "inferred"] as const;

type FactName = (typeof INSIGHT_FACTS)[number];
export type InsightFact = { value: string; basis: (typeof BASES)[number] } | null;
export type CrispInsights = Record<FactName, InsightFact> & {
  summary: string | null;
  missing_info: (typeof MISSING_INFO)[number][];
  interest_level: { value: (typeof INTEREST_LEVELS)[number]; reason: string | null } | null;
};

export const FACT_MAX = 500;
export const SUMMARY_MAX = 2000;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const includes = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === "string" && (list as readonly string[]).includes(v);

class Invalid extends Error {}

/** Free text without control characters, collapsed and cut to max; empty → null; anything but a string is invalid. */
function text(value: unknown, max: number): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") throw new Invalid();
  return tidyText(value.replace(/\p{Cc}/gu, " ")).slice(0, max).trim() || null;
}

function fact(name: FactName, raw: unknown): InsightFact {
  if (raw === undefined || raw === null) return null;
  if (!isObject(raw)) throw new Invalid();
  const value = text(raw.value, FACT_MAX);
  if (value === null) return null;
  if (!includes(BASES, raw.basis)) throw new Invalid();
  if (name === "service_interest" && !includes(SERVICE_INTERESTS, value)) throw new Invalid();
  return { value, basis: raw.basis };
}

/** undefined/null → absent; valid → normalized; invalid → dropped (the caller names data.insights in ignored_fields). */
export function parseInsights(raw: unknown): { insights: CrispInsights | null; ignored: boolean } {
  if (raw === undefined || raw === null) return { insights: null, ignored: false };
  try {
    if (!isObject(raw)) throw new Invalid();
    const facts = Object.fromEntries(INSIGHT_FACTS.map((name) => [name, fact(name, raw[name])])) as Record<FactName, InsightFact>;
    const missing = raw.missing_info ?? [];
    if (!Array.isArray(missing) || !missing.every((m) => includes(MISSING_INFO, m))) throw new Invalid();
    let interest: CrispInsights["interest_level"] = null;
    if (raw.interest_level !== undefined && raw.interest_level !== null) {
      if (!isObject(raw.interest_level)) throw new Invalid();
      const level = raw.interest_level.value;
      if (level !== null && level !== undefined && !includes(INTEREST_LEVELS, level)) throw new Invalid();
      interest = includes(INTEREST_LEVELS, level) ? { value: level, reason: text(raw.interest_level.reason, FACT_MAX) } : null;
    }
    const insights: CrispInsights = {
      ...facts,
      summary: text(raw.summary, SUMMARY_MAX),
      missing_info: [...new Set(missing as CrispInsights["missing_info"])],
      interest_level: interest,
    };
    const empty = INSIGHT_FACTS.every((n) => !insights[n]) && !insights.summary && !insights.interest_level && !insights.missing_info.length;
    return { insights: empty ? null : insights, ignored: false };
  } catch (err) {
    if (err instanceof Invalid) return { insights: null, ignored: true };
    throw err;
  }
}
