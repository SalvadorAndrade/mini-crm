// «Datos CRM» → POST /api/webhooks/crisp end to end without n8n: the event is produced by the Code nodes of the
// versioned workflow JSON (simulated Crisp and OpenAI responses) and posted to the real route, whose domain runs as the
// least-privilege role crm_app_test with RLS. Checks that the Conversation ID and the snapshot reach the pipeline and
// that OpenAI failures never duplicate. Synthetic data only.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { appTestUrl } from "../../test/app-test-role";
import { openTestDb } from "../../test/db";
import { loadDatosCrm, runDatosCrm, type Json } from "../../test/n8n-harness";

const SECRET = "n".repeat(64);
const run = randomUUID().slice(0, 8);
const workflow = loadDatosCrm();
let POST: (request: Request) => Promise<Response>;
const t = openTestDb();

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", appTestUrl(process.env.TEST_DATABASE_URL!));
  vi.stubEnv("CRM_WEBHOOK_SECRET_CRISP", SECRET);
  ({ POST } = await import("@/app/api/webhooks/crisp/route"));
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await t.close();
});
beforeEach(() => t.reset());

const meta = { error: false, reason: "resolved", data: { nickname: "[syn] Paula n8n", email: "paula.n8n@example.test", phone: "" } };
const messages = {
  error: false,
  reason: "resolved",
  data: [
    { type: "text", from: "user", content: "Somos [syn] Clínica Prueba, queremos recordatorios de citas por SMS", timestamp: 1 },
    { type: "text", from: "operator", content: "Claro, ¿cuántos envíos al mes?", timestamp: 2 },
    { type: "text", from: "user", content: "Unos 3,000 al mes, ¿cuánto cuesta?", timestamp: 3 },
  ],
};
const ai = (content: Json) => ({ choices: [{ message: { content: JSON.stringify(content), refusal: null } }] });
const extraction = {
  company: { value: "[syn] Clínica Prueba", basis: "explicit" },
  business_activity: { value: "Servicios de salud", basis: "inferred" },
  need: { value: "Recordatorios de citas", basis: "explicit" },
  service_interest: { value: "sms", basis: "explicit" },
  estimated_volume: { value: "3,000 al mes", basis: "explicit" },
  summary: "[syn] La clínica quiere recordatorios de citas por SMS, unos 3,000 al mes, y pregunta el precio.",
  missing_info: [],
  interest_level: { value: "alto", reason: "Da volumen y pregunta por precio." },
};

async function deliver(event: Json) {
  const res = await POST(new Request("http://localhost/api/webhooks/crisp", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${SECRET}` }, body: JSON.stringify(event) }));
  return { http: res.status, body: (await res.json()) as Record<string, unknown> };
}

describe("Datos CRM workflow → Mini CRM", () => {
  it("keeps the Conversation ID and delivers the snapshot to a nueva opportunity in the pipeline", async () => {
    const session = `session_syn-${run}-ok`;
    const { event } = await runDatosCrm(workflow, { sessionId: session, crispMeta: meta, crispMessages: messages, ai: ai(extraction), executionId: `${run}-1` });
    const res = await deliver(event);
    expect(res).toMatchObject({ http: 200, body: { status: "processed", stage: "nueva" } });
    const [opp] = await t.sql`select o.source, o.crisp_session_id, o.crisp_website_id, o.crisp_insights, o.owner_user_id, c.display_name, c.company
      from opportunities o join contacts c on c.id = o.contact_id where o.id = ${res.body.opportunity as string}`;
    expect(opp).toMatchObject({
      source: "crisp",
      crisp_session_id: session,
      crisp_website_id: "00000000-0000-4000-8000-000000000001",
      owner_user_id: null, // the router de eventos de Crisp de origen does not pass the operator
      display_name: "[syn] Paula n8n",
      company: "[syn] Clínica Prueba",
      crisp_insights: { need: { value: "Recordatorios de citas", basis: "explicit" }, interest_level: { value: "alto" }, missing_info: ["phone"] },
    });
    const [ev] = await t.sql`select idempotency_key, payload_minimized from integration_events`;
    expect(ev).toMatchObject({ idempotency_key: `n8n:${run}-1`, payload_minimized: { session_id: session, insights: true, processing: { insights_status: "ok", crisp_errors: [] } } });
  });

  it("OpenAI down: the opportunity is created without snapshot, traced as error; later presses never duplicate", async () => {
    const session = `session_syn-${run}-down`;
    const down = await runDatosCrm(workflow, { sessionId: session, crispMeta: meta, crispMessages: messages, ai: { error: { message: "503" } }, executionId: `${run}-2` });
    const first = await deliver(down.event);
    expect(first.body).toMatchObject({ status: "processed" });
    expect((await deliver(down.event)).body).toMatchObject({ status: "duplicate", opportunity: first.body.opportunity }); // node retry
    const back = await runDatosCrm(workflow, { sessionId: session, crispMeta: meta, crispMessages: messages, ai: ai(extraction), executionId: `${run}-3` });
    expect((await deliver(back.event)).body).toMatchObject({ status: "duplicate", opportunity: first.body.opportunity }); // new press
    const [{ n }] = await t.sql`select count(*)::int as n from opportunities where crisp_session_id = ${session}`;
    expect(n).toBe(1);
    const [ev] = await t.sql`select payload_minimized from integration_events`;
    expect(ev.payload_minimized).toMatchObject({ insights: false, processing: { insights_status: "error" } });
  });

  it("Crisp down: the opportunity still exists for the conversation, with the fallback name and the failure traced", async () => {
    const session = `session_syn-${run}-crisp`;
    const { event } = await runDatosCrm(workflow, { sessionId: session, crispMeta: { error: { message: "timeout" } }, crispMessages: { error: { message: "timeout" } }, executionId: `${run}-4` });
    const res = await deliver(event);
    expect(res.body).toMatchObject({ status: "processed" });
    const [opp] = await t.sql`select o.crisp_session_id, o.crisp_insights, c.display_name from opportunities o join contacts c on c.id = o.contact_id`;
    expect(opp).toEqual({ crisp_session_id: session, crisp_insights: null, display_name: "Contacto de Crisp" });
    const [ev] = await t.sql`select payload_minimized from integration_events`;
    expect(ev.payload_minimized).toMatchObject({ processing: { insights_status: "skipped", crisp_errors: ["meta", "messages"] } });
  });
});
