// Runs the Code nodes of the versioned n8n workflows (datos-crm.json; crm-signup.json and crm-compra.json since Sprint
// 010) without n8n, as n8n does: the body of an async function with $ and $execution; a reference to a node that did
// not run throws. Shared by the unit and the integration tests. Synthetic data only.
import { readFileSync } from "node:fs";
// @ts-expect-error plain ESM script without types
import { COMMERCE, OUTPUT, SIMULATORS, TRIGGER } from "../scripts/n8n-build.mjs";

export type Json = Record<string, unknown>;
type Node = { name: string; type: string; parameters: Record<string, unknown>; credentials?: unknown };
export type Workflow = { id: string; name: string; nodes: Node[]; connections: Json; pinData: Json; active: boolean; settings: Json };

export const DATOS_CRM_TRIGGER: string = TRIGGER;
export const loadDatosCrm = (): Workflow => JSON.parse(readFileSync(OUTPUT, "utf8"));

export async function runCode(workflow: Workflow, name: string, outputs: Record<string, Json>, executionId = "4242"): Promise<Json> {
  const node = workflow.nodes.find((n) => n.name === name);
  if (!node) throw new Error(`no node ${name}`);
  const $ = (ref: string) => {
    if (!(ref in outputs)) throw new Error(`Referenced node is unexecuted: ${ref}`);
    return { first: () => ({ json: outputs[ref] }) };
  };
  const fn = new Function("$", "$execution", `return (async () => { ${node.parameters.jsCode as string} })();`);
  const items = (await fn($, { id: executionId })) as { json: Json }[];
  return items[0].json;
}

export type DatosCrmInput = { sessionId: string; crispMeta: Json; crispMessages: Json; ai?: Json | null; website?: string; executionId?: string };

/** Trigger → Configuración → (Crisp responses) → Preparar → (OpenAI response, if it ran) → Validar: the CRM event. */
export async function runDatosCrm(workflow: Workflow, input: DatosCrmInput) {
  const config = await runCode(workflow, "Configuración", {});
  config.crisp_website_id = input.website ?? "00000000-0000-4000-8000-000000000001";
  const base: Record<string, Json> = {
    Configuración: config,
    [DATOS_CRM_TRIGGER]: { session_id: input.sessionId },
    "Crisp: meta": input.crispMeta,
    "Crisp: mensajes": input.crispMessages,
  };
  const prepared = await runCode(workflow, "Preparar conversación", base);
  const outputs: Record<string, Json> = { ...base, "Preparar conversación": prepared };
  if (prepared.analyze && input.ai) outputs["OpenAI: extracción"] = input.ai;
  const built = await runCode(workflow, "Validar y armar evento", outputs, input.executionId);
  return { config, prepared, built, event: built.event as Json };
}

// ---- Sprint 010: CRM - Signup → CRM and CRM - Compra → CRM ----------------------------------------------------------

export type CommerceKind = "signup" | "purchase";
export const loadCommerce = (kind: CommerceKind): Workflow => JSON.parse(readFileSync(COMMERCE[kind].output, "utf8"));

/** The account of a synthetic item of the source signup or purchase workflow (top level or under body), as «Armar evento» reads it. */
export function syntheticAccount(item: Json): unknown {
  const src = (item.body ?? item) as Json;
  return (src.user as Json | undefined)?.id ?? src.user_id ?? src.external_account_id;
}

/**
 * Trigger (the item of the source signup or purchase workflow) → Configuración → Armar evento. W2/W3 ship fail-closed, so «Configuración» is opened
 * as Salvador would for a test: `enabled: true` and only the item's own synthetic account allowed; `config` overrides
 * that. Throws when the gate does not let the item through, so nothing could have reached the CRM.
 */
export async function runCommerce(workflow: Workflow, item: Json, config: Json = {}) {
  const account = syntheticAccount(item);
  const open = { enabled: true, allowed_user_ids: account === undefined ? [] : [account] };
  const base = { ...(await runCode(workflow, "Configuración", {})), ...open, ...config };
  const built = await runCode(workflow, "Armar evento", { Configuración: base, [DATOS_CRM_TRIGGER]: item });
  if (built.skipped) throw new Error(`gate: ${built.skipped as string}`);
  return built.event as Json;
}

export const loadSimulator = (kind: CommerceKind | DemoKind): Workflow => JSON.parse(readFileSync(SIMULATORS[kind].output, "utf8"));

/** Every item of the simulator's «Datos sintéticos» node, in order: what Execute Sub-workflow sends, one by one. */
/** `suffix` replaces the empty ACCOUNT_SUFFIX, as Salvador would edit it in n8n (sprint-013.md D-5). */
export async function simulatorItems(workflow: Workflow, suffix?: string): Promise<Json[]> {
  const node = workflow.nodes.find((n) => n.name === "Datos sintéticos")!;
  let code = node.parameters.jsCode as string;
  if (suffix !== undefined) code = code.replace('const ACCOUNT_SUFFIX = "";', `const ACCOUNT_SUFFIX = ${JSON.stringify(suffix)};`);
  const fn = new Function(`return (async () => { ${code} })();`);
  return ((await fn()) as { json: Json }[]).map((i) => i.json);
}

export type DemoKind = "demo-signup" | "demo-purchase";
export type DemoSettings = { ensayoKey?: string; contact?: { fullname?: string; company?: string; email?: string; phone?: string } };

/** The single item of a demo simulator (README §6.4), with ENSAYO_KEY and CONTACT edited as Salvador would in n8n. */
export async function demoItems(kind: DemoKind, settings: DemoSettings = {}): Promise<Json[]> {
  const node = loadSimulator(kind).nodes.find((n) => n.name === "Datos sintéticos")!;
  let code = node.parameters.jsCode as string;
  if (settings.ensayoKey !== undefined) code = code.replace('const ENSAYO_KEY = "REEMPLAZAR";', `const ENSAYO_KEY = ${JSON.stringify(settings.ensayoKey)};`);
  if (settings.contact) code = code.replace(/const CONTACT = \{[\s\S]*?\};/, `const CONTACT = ${JSON.stringify(settings.contact)};`);
  const fn = new Function(`return (async () => { ${code} })();`);
  return ((await fn()) as { json: Json }[]).map((i) => i.json);
}

/** «Resultado» on a CRM response ($json is the HTTP node output), as the caller of the workflow sees it. */
export async function commerceResult(workflow: Workflow, response: Json): Promise<Json> {
  const node = workflow.nodes.find((n) => n.name === "Resultado")!;
  const fn = new Function("$json", `return (async () => { ${node.parameters.jsCode as string} })();`);
  return ((await fn(response)) as { json: Json }[])[0].json;
}

/**
 * One item through the subworkflow as n8n runs it for a simulator: «Configuración» (as shipped, then `config`) →
 * «Armar evento» → «Sin envío» ({ status }) or `send` → «Resultado». A failing «Armar evento» answers { error }, as
 * Execute Sub-workflow does with On Error: Continue.
 */
export async function runSubworkflow(workflow: Workflow, item: Json, config: Json, send: (event: Json) => Promise<Json>): Promise<Json> {
  const base = { ...(await runCode(workflow, "Configuración", {})), ...config };
  let built: Json;
  try {
    built = await runCode(workflow, "Armar evento", { Configuración: base, [DATOS_CRM_TRIGGER]: item });
  } catch (error) {
    return { error: (error as Error).message };
  }
  if (built.skipped) return sinEnvio(workflow, built);
  return commerceResult(workflow, await send(built.event as Json));
}

async function sinEnvio(workflow: Workflow, built: Json): Promise<Json> {
  const node = workflow.nodes.find((n) => n.name === "Sin envío")!;
  const fn = new Function("$json", `return (async () => { ${node.parameters.jsCode as string} })();`);
  return ((await fn(built)) as { json: Json }[])[0].json;
}

/** The simulator's «Resumen» on the items it sent and the subworkflow's outputs, in the same order. */
export async function simulatorSummary(workflow: Workflow, sent: Json[], outputs: Json[]): Promise<Json[]> {
  const node = workflow.nodes.find((n) => n.name === "Resumen")!;
  const $ = (ref: string) => {
    if (ref !== "Datos sintéticos") throw new Error(`Referenced node is unexecuted: ${ref}`);
    return { all: () => sent.map((json) => ({ json })) };
  };
  const $input = { all: () => outputs.map((json) => ({ json })) };
  const fn = new Function("$", "$input", `return (async () => { ${node.parameters.jsCode as string} })();`);
  return ((await fn($, $input)) as { json: Json }[]).map((i) => i.json);
}
