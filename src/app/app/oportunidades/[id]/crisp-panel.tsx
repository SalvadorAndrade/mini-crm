// Crisp block of the opportunity detail (ux-ui-language «link Crisp si existe»; source-system-api-catalog.md §6): the link to
// the original conversation and the snapshot extracted by n8n + OpenAI. Inferred values are labelled in text, not color.
import type { CrispInsights, InsightFact } from "@/integrations/crisp-insights";

const FACT_LABELS = {
  company: "Empresa",
  business_activity: "Giro",
  need: "Necesidad",
  service_interest: "Servicio de interés",
  estimated_volume: "Volumen estimado",
} as const;
const MISSING_LABELS: Record<CrispInsights["missing_info"][number], string> = {
  ...FACT_LABELS,
  email: "Correo",
  phone: "Teléfono",
};
const SERVICE_LABELS: Record<string, string> = { sms: "SMS", whatsapp: "WhatsApp", email: "Correo", voz: "Voz", otro: "Otro" };
const LEVEL_LABELS = { alto: "Alto", medio: "Medio", bajo: "Bajo" } as const;

/** Crisp inbox address of a conversation (format of the Crisp web app; the ids are opaque and encoded). */
export function crispConversationUrl(websiteId: string, sessionId: string): string {
  return `https://app.crisp.chat/website/${encodeURIComponent(websiteId)}/inbox/${encodeURIComponent(sessionId)}/`;
}

function Fact({ name, fact }: { name: keyof typeof FACT_LABELS; fact: InsightFact }) {
  if (!fact) return null;
  const value = name === "service_interest" ? (SERVICE_LABELS[fact.value] ?? fact.value) : fact.value;
  return (
    <>
      <dt className="text-muted">{FACT_LABELS[name]}:</dt>
      <dd className="break-words">
        {value}
        {fact.basis === "inferred" && <span className="text-muted"> (inferido)</span>}
      </dd>
    </>
  );
}

export function CrispPanel({ sessionId, websiteId, insights }: { sessionId: string; websiteId: string | null; insights: CrispInsights | null }) {
  return (
    <section aria-labelledby="crisp" className="mt-4 flex flex-col gap-3 rounded-control border border-line bg-surface shadow-card p-4" data-testid="crisp-panel">
      <h2 id="crisp" className="text-lg font-semibold">
        Conversación de Crisp
      </h2>
      <p className="text-sm">
        {websiteId ? (
          <a href={crispConversationUrl(websiteId, sessionId)} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-deep underline underline-offset-4">
            Abrir la conversación en Crisp
          </a>
        ) : (
          <span className="text-muted">Conversación </span>
        )}
        <span className="ml-1 font-mono text-muted">{sessionId}</span>
      </p>
      {insights ? (
        <>
          {insights.summary && <p className="text-sm break-words whitespace-pre-line">{insights.summary}</p>}
          <dl className="grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[auto_minmax(0,1fr)]">
            {(Object.keys(FACT_LABELS) as (keyof typeof FACT_LABELS)[]).map((name) => (
              <Fact key={name} name={name} fact={insights[name]} />
            ))}
            <dt className="text-muted">Interés comercial:</dt>
            <dd className="break-words">
              {insights.interest_level ? LEVEL_LABELS[insights.interest_level.value] : "Sin datos suficientes"}
              {insights.interest_level?.reason && <span className="text-muted"> — {insights.interest_level.reason}</span>}
            </dd>
            {insights.missing_info.length > 0 && (
              <>
                <dt className="text-muted">Falta:</dt>
                <dd>{insights.missing_info.map((m) => MISSING_LABELS[m]).join(", ")}</dd>
              </>
            )}
          </dl>
          <p className="text-sm text-muted">Extraído automáticamente de la conversación al crear la oportunidad. Verifícalo antes de usarlo.</p>
        </>
      ) : (
        <p className="text-sm text-muted">Sin resumen automático de la conversación.</p>
      )}
    </section>
  );
}
