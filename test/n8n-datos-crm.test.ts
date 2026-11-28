// «Datos CRM» (integrations/n8n/workflows/datos-crm.json) without n8n: runs the Code nodes of the built JSON with
// simulated Crisp and OpenAI responses and checks the event with the CRM's own parser. Synthetic data only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseCrispEvent } from "@/integrations/crisp-payload";
// @ts-expect-error plain ESM script without types
import { buildWorkflow, OUTPUT, strictSchema, TRIGGER } from "../scripts/n8n-build.mjs";
import { loadDatosCrm, runCode as run, runDatosCrm, type Json } from "./n8n-harness";

const workflow = loadDatosCrm();
const node = (name: string) => workflow.nodes.find((n) => n.name === name)!;
const runCode = (name: string, outputs: Record<string, Json>) => run(workflow, name, outputs);

const SESSION = "session_syn-0000-datos-crm";
const meta = (data: Json = {}) => ({ error: false, reason: "resolved", data: { nickname: "[syn] Ana Prueba", email: "", phone: "", ...data } });
const msg = (from: string, content: string, timestamp: number, type = "text") => ({ type, from, content, timestamp });
const messages = (...data: Json[]) => ({ error: false, reason: "resolved", data });
const aiResponse = (content: Json | string) => ({ choices: [{ message: { role: "assistant", content: typeof content === "string" ? content : JSON.stringify(content), refusal: null } }] });
const extraction = {
  company: { value: "[syn] Ferretería Prueba", basis: "explicit" },
  business_activity: { value: "Venta de herramientas", basis: "inferred" },
  need: { value: "Avisar a clientes de pedidos listos", basis: "explicit" },
  service_interest: { value: "whatsapp", basis: "explicit" },
  estimated_volume: { value: "2,000 mensajes al mes", basis: "explicit" },
  summary: "El visitante quiere avisar por WhatsApp cuando un pedido está listo y pregunta precios.",
  missing_info: ["email", "phone"],
  interest_level: { value: "alto", reason: "Da volumen y pregunta por precio." },
};

type PipelineInput = { crispMeta?: Json; crispMessages?: Json; ai?: Json | null; website?: string };
const pipeline = ({ crispMeta = meta(), crispMessages = messages(msg("user", "Hola, quiero precios", 1), msg("user", "Mando 2,000 al mes", 2)), ai = aiResponse(extraction), website = "00000000-0000-4000-8000-000000000001" }: PipelineInput = {}) =>
  runDatosCrm(workflow, { sessionId: ` ${SESSION} `, crispMeta, crispMessages, ai, website });

describe("datos-crm.json", () => {
  it("is what the sources build, keeps the original id, trigger and settings, and carries no pinned data", () => {
    expect(readFileSync(OUTPUT, "utf8")).toBe(`${JSON.stringify(buildWorkflow(), null, 2)}\n`);
    expect(workflow).toMatchObject({ id: "crisp-plugin-workflow", active: false, pinData: {}, settings: { callerPolicy: "workflowsFromSameOwner" } });
    expect(node(TRIGGER).parameters).toEqual({ workflowInputs: { values: [{ name: "session_id" }] } });
    expect(workflow.nodes.some((n) => n.credentials)).toBe(false);
    expect(JSON.stringify(workflow)).not.toMatch(/method":"(PATCH|PUT|DELETE)/);
  });

  it("only reads from Crisp and only posts to OpenAI and the CRM", () => {
    const http = workflow.nodes.filter((n) => n.type === "n8n-nodes-base.httpRequest").map((n) => [n.name, n.parameters.method, String(n.parameters.url).split("{{")[0]]);
    expect(http).toEqual([
      ["Crisp: meta", "GET", "=https://api.crisp.chat/v1/website/"],
      ["Crisp: mensajes", "GET", "=https://api.crisp.chat/v1/website/"],
      ["OpenAI: extracción", "POST", "https://api.openai.com/v1/chat/completions"],
      ["Mini CRM: enviar evento", "POST", "="],
    ]);
  });

  it("embeds the strict OpenAI schema: every object closed and every property required", () => {
    const visit = (s: Json) => {
      if (s.type === "object") {
        expect(s.additionalProperties).toBe(false);
        expect(new Set(s.required as string[])).toEqual(new Set(Object.keys(s.properties as Json)));
      }
      for (const v of Object.values(s)) if (v && typeof v === "object") visit(v as Json);
    };
    visit(strictSchema());
  });

  it("builds an event the CRM accepts, with the extraction and the contact from Crisp meta", async () => {
    const { event, built } = await pipeline();
    expect(built.ai_status).toBe("ok");
    const parsed = parseCrispEvent(event);
    expect(parsed).toMatchObject({
      ok: true,
      event: {
        eventId: "n8n:4242",
        sessionId: SESSION,
        websiteId: "00000000-0000-4000-8000-000000000001",
        contact: { name: "[syn] Ana Prueba", email: null, phone: null },
        enrichment: { status: "skipped" },
        insights: { need: { basis: "explicit" }, interest_level: { value: "alto" }, missing_info: ["email", "phone"] },
        processing: { insightsStatus: "ok", crispErrors: [] },
        ignoredFields: [],
      },
    });
  });

  it("never sends emails, phones, the nickname or the session id to OpenAI; takes them locally for the CRM", async () => {
    const { prepared } = await pipeline({
      crispMessages: messages(
        msg("user", "Soy de [syn] Ferretería, mi correo es ana@example.test y mi cel 55 1234 5678", 1),
        msg("operator", "Gracias, te escribo a ana@example.test", 2),
        msg("operator", "nota interna con datos", 3, "note"),
        msg("user", "Mando 2,000 al mes", 4),
      ),
    });
    const request = JSON.stringify(prepared.openai_request);
    for (const forbidden of ["ana@example.test", "1234 5678", "[syn] Ana Prueba", SESSION, "nota interna"]) expect(request).not.toContain(forbidden);
    expect(request).toContain("[correo]");
    expect(request).toContain("[teléfono]");
    expect(prepared.contact).toEqual({ name: "[syn] Ana Prueba", email: "ana@example.test", phone: "55 1234 5678", company: null });
  });

  it("a phone-shaped nickname is the phone, as in the router de eventos de Crisp de origen", async () => {
    const { prepared } = await pipeline({ crispMeta: meta({ nickname: "+52 55 1234 5678" }) });
    expect(prepared.contact).toMatchObject({ name: null, phone: "+52 55 1234 5678" });
  });

  it("keeps only the last max_messages and caps the transcript", async () => {
    const many = Array.from({ length: 60 }, (_, i) => msg("user", `mensaje ${i} ${"x".repeat(300)}`, i));
    const { prepared, config } = await pipeline({ crispMessages: messages(...many) });
    const transcript = (prepared.openai_request as { messages: { content: string }[] }).messages[1].content;
    expect(prepared.visitor_messages).toBe(config.max_messages);
    expect(transcript.length).toBeLessThanOrEqual(config.max_chars as number);
    expect(transcript).not.toContain("mensaje 0 ");
  });

  it.each([
    ["Crisp meta fails", { crispMeta: { error: { message: "403" } } }, ["meta"]],
    ["Crisp messages fail", { crispMessages: { error: { message: "timeout" } } }, ["messages"]],
  ])("%s: the event still goes out with the session", async (_name, input, errors) => {
    const { event, built } = await pipeline(input as PipelineInput);
    expect(built.crisp_errors).toEqual(errors);
    expect(parseCrispEvent(event)).toMatchObject({ ok: true, event: { sessionId: SESSION, processing: { crispErrors: errors } } });
  });

  it("without visitor messages OpenAI is not called and insights is null", async () => {
    const { prepared, built, event } = await pipeline({ crispMessages: messages(msg("operator", "Hola, ¿en qué te ayudo?", 1)) });
    expect(prepared).toMatchObject({ analyze: false, openai_request: null });
    expect(built.ai_status).toBe("skipped");
    expect(parseCrispEvent(event)).toMatchObject({ ok: true, event: { insights: null } });
  });

  it.each([
    ["OpenAI failed", { error: { message: "429" } }, "error"],
    ["refusal", { choices: [{ message: { content: null, refusal: "no" } }] }, "error"],
    ["not JSON", aiResponse("esto no es json"), "invalid"],
  ])("%s → insights null, opportunity still created", async (_name, ai, status) => {
    const { built, event } = await pipeline({ ai: ai as Json });
    expect(built.ai_status).toBe(status);
    expect(parseCrispEvent(event)).toMatchObject({ ok: true, event: { insights: null, processing: { insightsStatus: status } } });
  });

  it("drops values the model gave without a valid basis or outside the lists, never guesses", async () => {
    const { event } = await pipeline({
      ai: aiResponse({ ...extraction, need: { value: "algo", basis: null }, service_interest: { value: "fax", basis: "explicit" }, interest_level: { value: "altísimo", reason: "x" }, missing_info: ["rfc", "company"] }),
    });
    const parsed = parseCrispEvent(event);
    expect(parsed).toMatchObject({ ok: true, event: { insights: { need: null, service_interest: null, interest_level: null, missing_info: ["company", "email", "phone"] }, ignoredFields: [] } });
  });

  it("fails clearly when the website id was not configured or the session is missing", async () => {
    await expect(pipeline({ website: "REEMPLAZAR_CON_EL_WEBSITE_ID_DE_CRISP" })).rejects.toThrow(/crisp_website_id/);
    await expect(pipeline({ website: SESSION })).rejects.toThrow(/UUID/);
    const config = await runCode("Configuración", {});
    await expect(runCode("Preparar conversación", { Configuración: { ...config, crisp_website_id: "syn" }, [TRIGGER]: { session_id: "" }, "Crisp: meta": meta(), "Crisp: mensajes": messages() })).rejects.toThrow(/session_id/);
  });
});
