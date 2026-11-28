// Pipeline rules of Sprint 003 (R-01, R-02 open part, DC-13) and form validation shared by the server actions.
import { tidyText } from "./normalize";

export const OPEN_STAGES = ["nueva", "contactada", "en_negociacion"] as const;
export type OpenStage = (typeof OPEN_STAGES)[number];

export const STAGE_LABELS: Record<OpenStage | "ganada" | "perdida", string> = {
  nueva: "Nueva",
  contactada: "Contactada",
  en_negociacion: "En negociación",
  ganada: "Ganada",
  perdida: "Perdida",
};

/** Users move opportunities only between open stages; ganada is set by the system (DC-13), perdida arrives in 004. */
export function isOpenStage(value: unknown): value is OpenStage {
  return typeof value === "string" && (OPEN_STAGES as readonly string[]).includes(value);
}

export const TEXT_MAX = 200;

/** Required text (title, contact name): tidied, 1–200 characters. */
export function requiredText(raw: string, label: string): { ok: true; value: string } | { ok: false; error: string } {
  const value = tidyText(raw);
  if (!value) return { ok: false, error: `Escribe ${label}.` };
  if (value.length > TEXT_MAX) return { ok: false, error: `Usa como máximo ${TEXT_MAX} caracteres.` };
  return { ok: true, value };
}

/** Optional text (company): tidied, empty → null, at most 200 characters. */
export function optionalText(raw: string): { ok: true; value: string | null } | { ok: false; error: string } {
  const value = tidyText(raw);
  if (value.length > TEXT_MAX) return { ok: false, error: `Usa como máximo ${TEXT_MAX} caracteres.` };
  return { ok: true, value: value || null };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** Positive integer from a hidden form field (optimistic concurrency version). */
export function parseVersion(raw: unknown): number | null {
  if (typeof raw !== "string" || !/^[1-9]\d{0,9}$/.test(raw)) return null;
  return Number(raw);
}

// ---- Follow-ups (Sprint 004, sprint-004.md §5.1–§5.2) ------------------------------------------------------------

export const MANUAL_TYPES = ["nota", "llamada", "correo", "mensaje", "reunion", "otra"] as const;
export type ManualType = (typeof MANUAL_TYPES)[number];
export const MANUAL_TYPE_LABELS: Record<ManualType, string> = {
  nota: "Nota",
  llamada: "Llamada",
  correo: "Correo",
  mensaje: "Mensaje",
  reunion: "Reunión",
  otra: "Otra",
};

export function isManualType(value: unknown): value is ManualType {
  return typeof value === "string" && (MANUAL_TYPES as readonly string[]).includes(value);
}

export const BODY_MAX = 2000;
export const REASON_MAX = 500;

/** Free text of an activity, a loss reason or a reopening note: trimmed (line breaks inside are kept), 1–max characters. */
export function requiredBody(raw: string, label: string, max: number): { ok: true; value: string } | { ok: false; error: string } {
  const value = raw.trim();
  if (!value) return { ok: false, error: `Escribe ${label}.` };
  if (value.length > max) return { ok: false, error: `Usa como máximo ${max} caracteres.` };
  return { ok: true, value };
}
