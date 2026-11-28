#!/usr/bin/env node
// Builds integrations/n8n/workflows/datos-crm.json from the sanitized original export (same id, trigger, sticky note,
// settings and tags) plus the Code sources in integrations/n8n/src/datos-crm/, and the new crm-signup.json and
// crm-compra.json (Sprint 010) from src/comun/ and src/crm-signup|crm-compra/. Offline; never touches n8n.
// Usage: node scripts/n8n-build.mjs           (write)
//        node scripts/n8n-build.mjs --check   (exit 1 if the committed JSON is not what the sources produce)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../integrations/n8n/", import.meta.url));
const src = (f) => readFileSync(`${root}src/datos-crm/${f}`, "utf8");
const BASE = `${root}history/crisp-plugin/2026-11-04-original.sanitized.json`;
export const OUTPUT = `${root}workflows/datos-crm.json`;
export const TRIGGER = "When Executed by Another Workflow";

/** The schema as OpenAI strict mode takes it: without the documentation keywords at the top level. */
export function strictSchema() {
  const schema = JSON.parse(readFileSync(`${root}schemas/openai-insights.schema.json`, "utf8"));
  for (const key of ["$schema", "$id", "title", "description"]) delete schema[key];
  return schema;
}

export function configurationCode() {
  return `const SYSTEM_PROMPT = ${JSON.stringify(src("prompt.txt").trim())};\nconst INSIGHTS_SCHEMA = ${JSON.stringify(strictSchema())};\n\n${src("configuracion.js")}`;
}

const code = (id, name, jsCode, position) => ({ parameters: { jsCode }, id, name, type: "n8n-nodes-base.code", typeVersion: 2, position });
const http = (id, name, position, parameters, extra) => ({ parameters: { ...parameters, options: parameters.options ?? {} }, id, name, type: "n8n-nodes-base.httpRequest", typeVersion: 4.2, position, ...extra });
const crispGet = (path) => ({
  method: "GET",
  url: `=https://api.crisp.chat/v1/website/{{ encodeURIComponent($('Configuración').first().json.crisp_website_id) }}/conversation/{{ encodeURIComponent($('${TRIGGER}').first().json.session_id) }}${path}`,
  authentication: "genericCredentialType",
  genericAuthType: "httpBasicAuth",
  sendHeaders: true,
  headerParameters: { parameters: [{ name: "X-Crisp-Tier", value: "plugin" }] },
  options: { timeout: 20000 },
});
const lenient = { retryOnFail: true, maxTries: 2, waitBetweenTries: 2000, onError: "continueRegularOutput", alwaysOutputData: true };
const next = (...nodes) => ({ main: [nodes.map((node) => ({ node, type: "main", index: 0 }))] });

export function buildWorkflow() {
  const base = JSON.parse(readFileSync(BASE, "utf8"));
  const original = base.nodes.filter((n) => n.name === TRIGGER || n.type === "n8n-nodes-base.stickyNote");
  if (original.length !== 2) throw new Error("n8n-build: the base export no longer has exactly the trigger and the sticky note");
  const nodes = [
    ...original,
    {
      parameters: {
        content:
          "### Datos CRM → Mini CRM (versionado en GitHub: integrations/n8n/)\nLo invoca el router de eventos de Crisp de origen con `session_id` (evento `crm_info`). Lee `meta` y mensajes de Crisp (solo lectura), extrae datos comerciales con OpenAI sin correos, teléfonos ni IDs, y envía el evento a `POST /api/webhooks/crisp`. El CRM valida identidad, idempotencia y reglas. No envía mensajes a Crisp ni consulta Core.\nNo editar aquí: cambiar los fuentes del repositorio y reimportar.",
        height: 220,
        width: 520,
        color: 5,
      },
      id: "6a1f3f0e-5b8e-4a63-9a39-0d2e8c1d0a01",
      name: "Nota: integración",
      type: "n8n-nodes-base.stickyNote",
      typeVersion: 1,
      position: [352, 640],
    },
    code("6a1f3f0e-5b8e-4a63-9a39-0d2e8c1d0a02", "Configuración", configurationCode(), [1008, 480]),
    http("6a1f3f0e-5b8e-4a63-9a39-0d2e8c1d0a03", "Crisp: meta", [1232, 480], crispGet("/meta"), lenient),
    http("6a1f3f0e-5b8e-4a63-9a39-0d2e8c1d0a04", "Crisp: mensajes", [1456, 480], crispGet("/messages"), lenient),
    code("6a1f3f0e-5b8e-4a63-9a39-0d2e8c1d0a05", "Preparar conversación", src("preparar-conversacion.js"), [1680, 480]),
    {
      parameters: {
        conditions: {
          options: { caseSensitive: true, leftValue: "", typeValidation: "strict" },
          conditions: [{ id: "6a1f3f0e-5b8e-4a63-9a39-0d2e8c1d0b01", leftValue: "={{ $json.analyze }}", rightValue: true, operator: { type: "boolean", operation: "true", singleValue: true } }],
          combinator: "and",
        },
        options: {},
      },
      id: "6a1f3f0e-5b8e-4a63-9a39-0d2e8c1d0a06",
      name: "¿Hay conversación?",
      type: "n8n-nodes-base.if",
      typeVersion: 2,
      position: [1904, 480],
    },
    http(
      "6a1f3f0e-5b8e-4a63-9a39-0d2e8c1d0a07",
      "OpenAI: extracción",
      [2128, 400],
      {
        method: "POST",
        url: "https://api.openai.com/v1/chat/completions",
        authentication: "predefinedCredentialType",
        nodeCredentialType: "openAiApi",
        sendBody: true,
        specifyBody: "json",
        jsonBody: "={{ JSON.stringify($json.openai_request) }}",
        options: { timeout: 60000 },
      },
      lenient,
    ),
    code("6a1f3f0e-5b8e-4a63-9a39-0d2e8c1d0a08", "Validar y armar evento", src("validar-evento.js"), [2352, 480]),
    http(
      "6a1f3f0e-5b8e-4a63-9a39-0d2e8c1d0a09",
      "Mini CRM: enviar evento",
      [2576, 480],
      {
        method: "POST",
        url: "={{ $('Configuración').first().json.crm_webhook_url }}",
        authentication: "genericCredentialType",
        genericAuthType: "httpHeaderAuth",
        sendBody: true,
        specifyBody: "json",
        jsonBody: "={{ JSON.stringify($json.event) }}",
        // Render Free may take about a minute to wake up.
        options: { timeout: 90000 },
      },
      { retryOnFail: true, maxTries: 3, waitBetweenTries: 5000 },
    ),
    code(
      "6a1f3f0e-5b8e-4a63-9a39-0d2e8c1d0a10",
      "Resultado",
      "// Returned to the caller (router de eventos de Crisp de origen): CRM status and ids only, no contact data.\nconst sent = $('Validar y armar evento').first().json;\nreturn [{ json: { status: $json.status ?? null, opportunity: $json.opportunity ?? null, stage: $json.stage ?? null, ai_status: sent.ai_status, crisp_errors: sent.crisp_errors } }];\n",
      [2800, 480],
    ),
  ];
  const connections = {
    [TRIGGER]: next("Configuración"),
    "Configuración": next("Crisp: meta"),
    "Crisp: meta": next("Crisp: mensajes"),
    "Crisp: mensajes": next("Preparar conversación"),
    "Preparar conversación": next("¿Hay conversación?"),
    "¿Hay conversación?": { main: [[{ node: "OpenAI: extracción", type: "main", index: 0 }], [{ node: "Validar y armar evento", type: "main", index: 0 }]] },
    "OpenAI: extracción": next("Validar y armar evento"),
    "Validar y armar evento": next("Mini CRM: enviar evento"),
    "Mini CRM: enviar evento": next("Resultado"),
  };
  const workflow = { ...base, nodes, connections, active: false, pinData: {} };
  delete workflow.versionId; // n8n assigns a new version on save
  return workflow;
}

// ---- Sprint 010: W2 «CRM - Signup → CRM» and W3 «CRM - Compra → CRM» (sprint-010.md) ------------------------------

export const COMMERCE = {
  signup: {
    name: "CRM - Signup → CRM",
    dir: "crm-signup",
    output: `${root}workflows/crm-signup.json`,
    note: "### CRM - Signup → CRM (versionado en GitHub: integrations/n8n/)\nRecibe el elemento de signup del source signup workflow (Execute Workflow, sin esperar) y envía a `POST /api/webhooks/signup` solo cuenta, fecha de alta, nombre, correo, teléfono, empresa y `sandbox`. Sin fecha de alta explícita no envía (P-06); un alta `sandbox` tampoco (responde `sandbox`). El CRM decide la idempotencia (`signup:<cuenta>`). Interruptor `enabled` y compuerta `allowed_user_ids` en «Configuración»: sin enviar, responde `disabled` o `skipped`.\nNo editar aquí: cambiar los fuentes del repositorio y reimportar.",
  },
  purchase: {
    name: "CRM - Compra → CRM",
    dir: "crm-compra",
    output: `${root}workflows/crm-compra.json`,
    note: "### CRM - Compra → CRM (versionado en GitHub: integrations/n8n/)\nRecibe el elemento `compra-exitosa` del source purchase workflow (Execute Workflow, sin esperar) y envía a `POST /api/webhooks/purchase` venta, estado, importe, fecha, cuenta, correo, `success` y, solo si el origen la declara, moneda. `confirmed` solo si `suspiciousSale` y `manualReviewSale` son falsos (P-07); W3 no la rebaja. Una compra sin fecha o sin importe se envía igual y el CRM la deja en revisión; nunca se inventan fecha, moneda ni `success`. Interruptor `enabled` y compuerta `allowed_user_ids` en «Configuración», cerrados por defecto: sin enviar, responde `disabled` o `skipped`. El CRM decide la idempotencia (`purchase:<venta>:<estado>`).\nNo editar aquí: cambiar los fuentes del repositorio y reimportar.",
  },
};

const commerceCode = (dir, file) => `${readFileSync(`${root}src/comun/campos.js`, "utf8")}\n${readFileSync(`${root}src/${dir}/${file}`, "utf8")}`;

/** Fixed node ids per workflow so that rebuilding produces the same JSON. */
const nodeId = (kind, n) => `7b2e0c4a-${kind === "signup" ? "51a1" : "c0a1"}-4d10-8e10-00000000000${n}`;

export function buildCommerceWorkflow(kind) {
  const w = COMMERCE[kind];
  const nodes = [
    {
      parameters: { content: w.note, height: 240, width: 520, color: 5 },
      id: nodeId(kind, 1),
      name: "Nota: integración",
      type: "n8n-nodes-base.stickyNote",
      typeVersion: 1,
      position: [0, 0],
    },
    { parameters: { inputSource: "passthrough" }, id: nodeId(kind, 2), name: TRIGGER, type: "n8n-nodes-base.executeWorkflowTrigger", typeVersion: 1.1, position: [0, 320] },
    code(nodeId(kind, 3), "Configuración", readFileSync(`${root}src/${w.dir}/configuracion.js`, "utf8"), [224, 320]),
    code(nodeId(kind, 4), "Armar evento", commerceCode(w.dir, "armar-evento.js"), [448, 320]),
    // Switch and account gate, fail-closed (sprint-014.md §6): «Armar evento» answers { skipped } instead of an event.
    {
      parameters: {
        conditions: {
          options: { caseSensitive: true, leftValue: "", typeValidation: "strict" },
          conditions: [{ id: nodeId(kind, 9), leftValue: "={{ !$json.skipped }}", rightValue: true, operator: { type: "boolean", operation: "true", singleValue: true } }],
          combinator: "and",
        },
        options: {},
      },
      id: nodeId(kind, 7),
      name: "¿Enviar?",
      type: "n8n-nodes-base.if",
      typeVersion: 2,
      position: [672, 320],
    },
    http(
      nodeId(kind, 5),
      "Mini CRM: enviar evento",
      [896, 240],
      {
        method: "POST",
        url: "={{ $('Configuración').first().json.crm_webhook_url }}",
        authentication: "genericCredentialType",
        genericAuthType: "httpHeaderAuth",
        sendBody: true,
        specifyBody: "json",
        jsonBody: "={{ JSON.stringify($json.event) }}",
        // Render Free may take about a minute to wake up.
        options: { timeout: 90000 },
      },
      { retryOnFail: true, maxTries: 3, waitBetweenTries: 5000 },
    ),
    code(
      nodeId(kind, 6),
      "Resultado",
      "// CRM status and ids only, no contact data (D-010-9).\nreturn [{ json: { status: $json.status ?? null, reason: $json.reason ?? null, event: $json.event ?? null, contact: $json.contact ?? null, opportunity: $json.opportunity ?? null, sale: $json.sale ?? null, attribution: $json.attribution ?? null } }];\n",
      [1120, 240],
    ),
    code(nodeId(kind, 8), "Sin envío", "// Nothing was sent to the CRM: disabled, outside the account gate (sprint-014.md §6) or a sandbox signup.\nreturn [{ json: { status: $json.skipped } }];\n", [896, 400]),
  ];
  const connections = {
    [TRIGGER]: next("Configuración"),
    "Configuración": next("Armar evento"),
    "Armar evento": next("¿Enviar?"),
    "¿Enviar?": { main: [[{ node: "Mini CRM: enviar evento", type: "main", index: 0 }], [{ node: "Sin envío", type: "main", index: 0 }]] },
    "Mini CRM: enviar evento": next("Resultado"),
  };
  // Successful executions keep no input data (D-010-9); failed ones stay for a safe manual resend.
  const settings = { executionOrder: "v1", callerPolicy: "workflowsFromSameOwner", saveDataSuccessExecution: "none" };
  return { name: w.name, nodes, connections, active: false, settings, pinData: {}, tags: [] };
}

// Test-only simulators: Manual Trigger → synthetic items → Execute Sub-workflow (W2 or W3). Imported in n8n to try the
// subworkflows before they are hooked to source signup and purchase workflows; they are never connected to real events.
const SCENARIOS_NOTE = "Envía un elemento sintético por escenario";
// Demo (README §6.4): one event of the end-to-end demo Crisp → CRM, configured with ENSAYO_KEY (and CONTACT in signup).
const DEMO_NOTE = "Demostración integral (README §6.4): envía UN evento sintético, configurado con `ENSAYO_KEY`";
export const SIMULATORS = {
  signup: {
    name: "CRM - Pruebas | Simulador Signup",
    source: "signup.js",
    output: `${root}test/simulador-signup.json`,
    placeholder: "REEMPLAZAR_CON_EL_ID_DE_CRM_SIGNUP",
    target: COMMERCE.signup.name,
    idPrefix: "5a51",
    note: SCENARIOS_NOTE,
  },
  purchase: {
    name: "CRM - Pruebas | Simulador Compra",
    source: "compra.js",
    output: `${root}test/simulador-compra.json`,
    placeholder: "REEMPLAZAR_CON_EL_ID_DE_CRM_COMPRA",
    target: COMMERCE.purchase.name,
    idPrefix: "5ac0",
    note: SCENARIOS_NOTE,
  },
  "demo-signup": {
    name: "CRM - Pruebas | Demo Signup",
    source: "demo-signup.js",
    output: `${root}test/simulador-demo-signup.json`,
    placeholder: "REEMPLAZAR_CON_EL_ID_DE_CRM_SIGNUP",
    target: COMMERCE.signup.name,
    idPrefix: "5ad1",
    note: `${DEMO_NOTE} y \`CONTACT\` (correo, teléfono o ambos, tal como W1 los registró)`,
  },
  "demo-purchase": {
    name: "CRM - Pruebas | Demo Compra",
    source: "demo-compra.js",
    output: `${root}test/simulador-demo-compra.json`,
    placeholder: "REEMPLAZAR_CON_EL_ID_DE_CRM_COMPRA",
    target: COMMERCE.purchase.name,
    idPrefix: "5ad2",
    checksAttribution: true, // «Resumen»: ok only with status processed AND attribution won

    note: `${DEMO_NOTE}, el mismo que en Demo Signup: créditos por 1500.00 con un \`saleId\` nuevo en cada ejecución`,
  },
};

// «Resumen»: one row per scenario, what was expected against what the subworkflow answered (statuses only, no data).
// Execute Sub-workflow runs item by item and, with On Error: Continue, answers { error } for a failed item, so the
// outputs line up with the scenarios of «Datos sintéticos».
const SUMMARY = `// One row per scenario: expected vs obtained status, without contact data.
const sent = $("Datos sintéticos").all();
return $input.all().map((item, i) => {
  const { escenario = null, esperado = null } = sent[i]?.json._simulador ?? {};
  const out = item.json;
  const obtenido = out.status ?? (out.error ? "error" : null);
  return { json: { escenario, esperado, obtenido, ok: obtenido === esperado, reason: out.reason ?? null, attribution: out.attribution ?? null, error: out.error ? String(out.error).slice(0, 200) : null } };
});
`;

// «Resumen» of Demo Compra: the status alone is not enough, a processed purchase must also win the Crisp opportunity
// (README §6.4). The real status and attribution are kept, and `discrepancia` says what did not match and why.
const DEMO_PURCHASE_SUMMARY = `// One row: expected vs obtained status AND attribution, without contact data. ok only when both match.
const HINTS = {
  none: "la compra se registró pero no se atribuyó: el contacto de la cuenta no tiene una oportunidad elegible (creada antes de la compra y sin otra compra atribuida); revisa que el alta haya vinculado el contacto de Crisp",
  pending_review: "la compra quedó en revisión y no se atribuye hasta que un admin la confirme",
};
const sent = $("Datos sintéticos").all();
return $input.all().map((item, i) => {
  const { escenario = null, esperado = null, attribution_esperada = null } = sent[i]?.json._simulador ?? {};
  const out = item.json;
  const obtenido = out.status ?? (out.error ? "error" : null);
  const attribution = out.attribution ?? null;
  const statusOk = obtenido === esperado;
  const attributionOk = attribution === attribution_esperada;
  let discrepancia = null;
  if (!statusOk) discrepancia = \`estado \${obtenido ?? "sin respuesta"}, se esperaba \${esperado}\`;
  else if (!attributionOk) discrepancia = \`atribución \${attribution ?? "ausente"}, se esperaba \${attribution_esperada}\${HINTS[attribution] ? \`: \${HINTS[attribution]}\` : ""}\`;
  return { json: { escenario, esperado, obtenido, attribution_esperada, attribution, ok: statusOk && attributionOk, discrepancia, reason: out.reason ?? null, error: out.error ? String(out.error).slice(0, 200) : null } };
});
`;

const simId =(kind, n) => `7b2e0c4a-${SIMULATORS[kind].idPrefix}-4d10-8e10-00000000000${n}`;

export function buildSimulator(kind) {
  const s = SIMULATORS[kind];
  const nodes = [
    {
      parameters: {
        content: `### ${s.name} (solo pruebas; versionado en integrations/n8n/test/)\n${s.note} a «${s.target}» con *Execute Sub-workflow*, uno por uno; «Resumen» compara el estado esperado con el obtenido. Antes de ejecutarlo: en «Ejecutar ${s.target}» sustituye \`${s.placeholder}\` por el ID del workflow importado. Nunca lo conectes a eventos reales ni pegues datos reales.`,
        height: 220,
        width: 520,
        color: 3,
      },
      id: simId(kind, 1),
      name: "Nota: simulador",
      type: "n8n-nodes-base.stickyNote",
      typeVersion: 1,
      position: [0, 0],
    },
    { parameters: {}, id: simId(kind, 2), name: "Ejecutar prueba", type: "n8n-nodes-base.manualTrigger", typeVersion: 1, position: [0, 320] },
    code(simId(kind, 3), "Datos sintéticos", readFileSync(`${root}src/simuladores/${s.source}`, "utf8"), [224, 320]),
    {
      parameters: {
        workflowId: { __rl: true, value: s.placeholder, mode: "id" },
        mode: "each",
        options: { waitForSubWorkflow: true },
      },
      id: simId(kind, 4),
      name: `Ejecutar ${s.target}`,
      type: "n8n-nodes-base.executeWorkflow",
      // 1.3, not 1.2: with On Error: Continue, 1.2 puts a failed item i in output i, leaving holes that make n8n fail
      // with «Cannot read properties of undefined (reading 'entries')»; from 1.3 every error goes to output 0.
      typeVersion: 1.3,
      position: [448, 320],
      onError: "continueRegularOutput",
    },
    code(simId(kind, 5), "Resumen", s.checksAttribution ? DEMO_PURCHASE_SUMMARY : SUMMARY, [672, 320]),
  ];
  const connections = { "Ejecutar prueba": next("Datos sintéticos"), "Datos sintéticos": next(`Ejecutar ${s.target}`), [`Ejecutar ${s.target}`]: next("Resumen") };
  return { name: s.name, nodes, connections, active: false, settings: { executionOrder: "v1" }, pinData: {}, tags: [] };
}

const OUTPUTS = [
  [OUTPUT, buildWorkflow],
  [COMMERCE.signup.output, () => buildCommerceWorkflow("signup")],
  [COMMERCE.purchase.output, () => buildCommerceWorkflow("purchase")],
  [SIMULATORS.signup.output, () => buildSimulator("signup")],
  [SIMULATORS.purchase.output, () => buildSimulator("purchase")],
  [SIMULATORS["demo-signup"].output, () => buildSimulator("demo-signup")],
  [SIMULATORS["demo-purchase"].output, () => buildSimulator("demo-purchase")],
];

if (import.meta.url === `file://${process.argv[1]}`) {
  let stale = 0;
  for (const [file, build] of OUTPUTS) {
    const text = `${JSON.stringify(build(), null, 2)}\n`;
    if (process.argv[2] === "--check") {
      if (readFileSync(file, "utf8") !== text) {
        console.error(`n8n-build: ${file} is out of date; run node scripts/n8n-build.mjs`);
        stale++;
      }
    } else {
      writeFileSync(file, text);
      console.log(`n8n-build: wrote ${file}`);
    }
  }
  if (stale) process.exit(1);
  if (process.argv[2] === "--check") console.log("n8n-build: up to date");
}
