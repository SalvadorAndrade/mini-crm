// Messages for the outcome of an opportunity write, shared by the server actions (fixed texts, nothing echoed).
import type { OpportunityWriteResult } from "@/crm/opportunities";

export const NOT_FOUND = "La oportunidad o el contacto ya no existen.";
export const CLOSED_MESSAGE = "Esta oportunidad está cerrada y no admite cambios; si es una perdida, reábrela primero.";

export function messageFor(result: Exclude<OpportunityWriteResult, { ok: true }>): string {
  if (result.kind === "invalid") return result.error;
  if (result.kind === "conflict") return "Otra persona cambió esta oportunidad. Recarga la página para ver los datos actuales e inténtalo de nuevo.";
  if (result.kind === "closed") return CLOSED_MESSAGE;
  return NOT_FOUND;
}
