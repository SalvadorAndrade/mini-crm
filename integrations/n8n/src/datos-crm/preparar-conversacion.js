// «Preparar conversación»: Crisp meta + messages → contact for the CRM and a minimized transcript for OpenAI.
// Only text messages of visitor and operator (no notes, files or meta.data); the last max_messages, cut to max_chars.
// Emails and phones are taken locally and replaced by [correo] / [teléfono] before anything reaches OpenAI; the session
// id and the nickname are never sent to OpenAI. A Crisp failure does not stop the event: the CRM still gets the session.
const config = $("Configuración").first().json;
const trigger = $("When Executed by Another Workflow").first().json;
const sessionId = typeof trigger.session_id === "string" ? trigger.session_id.trim() : "";
if (!sessionId || sessionId.length > 200) throw new Error("Datos CRM: session_id ausente o inválido");
if (!config.crisp_website_id || config.crisp_website_id.startsWith("REEMPLAZAR")) {
  throw new Error("Datos CRM: configura crisp_website_id en el nodo «Configuración»");
}
// The website id is a UUID; a session id (session_…) here makes every Crisp read fail.
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(config.crisp_website_id)) {
  throw new Error("Datos CRM: crisp_website_id debe ser el website ID de Crisp (UUID), no un session_id");
}

const crispErrors = [];
const metaResponse = $("Crisp: meta").first().json;
const messagesResponse = $("Crisp: mensajes").first().json;
const meta = metaResponse && !metaResponse.error && metaResponse.data && typeof metaResponse.data === "object" ? metaResponse.data : null;
if (!meta) crispErrors.push("meta");
const messages = messagesResponse && !messagesResponse.error && Array.isArray(messagesResponse.data) ? messagesResponse.data : null;
if (!messages) crispErrors.push("messages");

const EMAIL = /[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}/g;
const PHONE = /\+?\d[\d\s().-]{8,16}\d/g;
const text = (v) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : null);

const nickname = text(meta?.nickname);
// Same rule as the router de eventos de Crisp de origen: a nickname with a phone shape is the phone, not the name.
const nicknameIsPhone = Boolean(nickname && /^\+?[\d\s().-]{10,}$/.test(nickname));
let email = text(meta?.email);
let phone = text(meta?.phone) ?? (nicknameIsPhone ? nickname : null);
const name = nicknameIsPhone ? null : nickname;

const lines = [];
let visitorMessages = 0;
const relevant = (messages ?? [])
  .filter((m) => m && m.type === "text" && typeof m.content === "string" && (m.from === "user" || m.from === "operator"))
  .sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0))
  .slice(-config.max_messages);
for (const m of relevant) {
  if (m.from === "user") {
    visitorMessages += 1;
    if (!email) email = m.content.match(EMAIL)?.[0] ?? null;
    if (!phone) phone = m.content.match(PHONE)?.[0]?.trim() ?? null;
  }
  const clean = m.content.replace(EMAIL, "[correo]").replace(PHONE, "[teléfono]").replace(/\s+/g, " ").trim();
  if (clean) lines.push(`${m.from === "user" ? "Visitante" : "Agente"}: ${clean}`);
}
let transcript = lines.join("\n");
if (transcript.length > config.max_chars) transcript = transcript.slice(-config.max_chars);
const analyze = visitorMessages > 0 && transcript.length > 0;

return [
  {
    json: {
      session_id: sessionId,
      website_id: config.crisp_website_id,
      contact: { name, email, phone, company: null },
      crisp_errors: crispErrors,
      visitor_messages: visitorMessages,
      analyze,
      openai_request: analyze
        ? {
            model: config.openai_model,
            messages: [
              { role: "system", content: config.system_prompt },
              { role: "user", content: transcript },
            ],
            response_format: { type: "json_schema", json_schema: { name: "crm_insights", strict: true, schema: config.insights_schema } },
          }
        : null,
    },
  },
];
