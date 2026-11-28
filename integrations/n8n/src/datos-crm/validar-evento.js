// «Validar y armar evento»: checks the OpenAI output against the contract and builds the body of
// POST /api/webhooks/crisp (integrations/n8n/schemas/crisp-crm-event.v1.schema.json). A missing, refused or invalid
// extraction becomes insights = null: the opportunity is still created. The CRM validates everything again.
const prepared = $("Preparar conversación").first().json;

const BASES = ["explicit", "inferred"];
const SERVICES = ["sms", "whatsapp", "email", "voz", "otro"];
const LEVELS = ["alto", "medio", "bajo"];
const FACTS = ["company", "business_activity", "need", "service_interest", "estimated_volume"];
const str = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);

function fact(name, raw) {
  const value = str(raw?.value, 500);
  if (!value || !BASES.includes(raw?.basis)) return null; // a value without a valid basis is dropped, never guessed
  if (name === "service_interest" && !SERVICES.includes(value)) return null;
  return { value, basis: raw.basis };
}

function clean(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out = Object.fromEntries(FACTS.map((name) => [name, fact(name, raw[name])]));
  out.summary = str(raw.summary, 2000);
  // Email and phone are decided from the contact itself, not by the model (it only saw placeholders).
  const missing = Array.isArray(raw.missing_info) ? raw.missing_info.filter((m) => FACTS.includes(m)) : [];
  if (!prepared.contact.email) missing.push("email");
  if (!prepared.contact.phone) missing.push("phone");
  out.missing_info = [...new Set(missing)];
  const level = raw.interest_level?.value;
  out.interest_level = LEVELS.includes(level) ? { value: level, reason: str(raw.interest_level.reason, 500) } : null;
  return out;
}

let insights = null;
let aiStatus = "skipped";
if (prepared.analyze) {
  aiStatus = "error";
  let response = null;
  try {
    response = $("OpenAI: extracción").first().json;
  } catch {
    response = null; // node did not run
  }
  const message = response?.choices?.[0]?.message;
  if (message && !message.refusal && typeof message.content === "string") {
    try {
      insights = clean(JSON.parse(message.content));
      aiStatus = insights ? "ok" : "invalid";
    } catch {
      aiStatus = "invalid";
    }
  }
}

const event = {
  schema_version: "1",
  event_type: "crisp.crm_info",
  // One key per execution: n8n retries of the HTTP node keep it; the CRM also deduplicates by session (DC-11).
  event_id: `n8n:${$execution.id}`,
  occurred_at: new Date().toISOString(),
  source: "n8n",
  data: {
    crisp: { session_id: prepared.session_id, website_id: prepared.website_id },
    contact: prepared.contact,
    enrichment: { status: "skipped" }, // source-system API reads are not authorized yet (P-05)
    insights,
    // Statuses only, for traceability in the CRM (D-005-12): why a snapshot is missing.
    processing: { insights_status: aiStatus, crisp_errors: prepared.crisp_errors },
  },
};

return [{ json: { event, ai_status: aiStatus, crisp_errors: prepared.crisp_errors } }];
