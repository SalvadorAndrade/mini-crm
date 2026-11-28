// CRM - Pruebas | Simulador Signup / Compra (README §6.2) without n8n: Manual Trigger → synthetic items → Execute
// Sub-workflow of W2 or W3, nothing else. The items follow the input contracts, carry explicit dates (and MXN only in
// the purchase simulator, never as W3's default) and are accepted by W2/W3 and by the CRM parsers. Synthetic only.
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parsePurchaseEvent } from "@/integrations/purchase-payload";
import { parseSignupEvent } from "@/integrations/signup-payload";
// @ts-expect-error plain ESM script without types
import { buildSimulator, COMMERCE, SIMULATORS } from "../scripts/n8n-build.mjs";
// @ts-expect-error plain ESM script without types
import { reviewWorkflow } from "../scripts/n8n-json-check.mjs";
import { loadCommerce, loadSimulator, runCode, runCommerce, runSubworkflow, simulatorItems, simulatorSummary, syntheticAccount, type CommerceKind, type Json } from "./n8n-harness";

const ISO_Z = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

describe.each(["signup", "purchase"] as CommerceKind[])("simulador-%s.json", (kind) => {
  const sim = loadSimulator(kind);
  const target = loadCommerce(kind);

  it("is what the sources build: inactive, test-only name with the CRM prefix, no credentials or pinned data", () => {
    expect(readFileSync(SIMULATORS[kind].output, "utf8")).toBe(`${JSON.stringify(buildSimulator(kind), null, 2)}\n`);
    expect(sim).toMatchObject({ name: SIMULATORS[kind].name, active: false, pinData: {} });
    expect(sim.name.startsWith("CRM - Pruebas | ")).toBe(true);
    expect(sim.nodes.some((n) => n.credentials)).toBe(false);
    expect(reviewWorkflow(sim).problems).toEqual([]);
  });

  it("is Manual Trigger → Datos sintéticos → Execute Sub-workflow of its target, item by item → Resumen, with no HTTP of its own", () => {
    expect(sim.nodes.filter((n) => n.type !== "n8n-nodes-base.stickyNote").map((n) => n.type)).toEqual([
      "n8n-nodes-base.manualTrigger",
      "n8n-nodes-base.code",
      "n8n-nodes-base.executeWorkflow",
      "n8n-nodes-base.code",
    ]);
    const exec = sim.nodes.find((n) => n.type === "n8n-nodes-base.executeWorkflow")! as Json & { parameters: Json; name: string };
    expect(exec.name).toBe(`Ejecutar ${COMMERCE[kind].name}`);
    expect(exec.parameters).toEqual({ workflowId: { __rl: true, value: SIMULATORS[kind].placeholder, mode: "id" }, mode: "each", options: { waitForSubWorkflow: true } });
    expect(exec.onError).toBe("continueRegularOutput"); // a failing scenario becomes { error } instead of stopping the run
    // From 1.3 a failed item goes to output 0 next to the others; 1.2 puts it in output i (holes → n8n «reading 'entries'»).
    expect(exec.typeVersion).toBe(1.3);
    expect(sim.connections).toEqual({
      "Ejecutar prueba": { main: [[{ node: "Datos sintéticos", type: "main", index: 0 }]] },
      "Datos sintéticos": { main: [[{ node: exec.name, type: "main", index: 0 }]] },
      [exec.name]: { main: [[{ node: "Resumen", type: "main", index: 0 }]] },
    });
  });

  it("every scenario gets its expected answer from the subworkflow, opened only for the account of the day", async () => {
    const items = await simulatorItems(sim);
    const config = { enabled: true, allowed_user_ids: [syntheticAccount(items[0])] };
    const outputs = [];
    for (const item of items) {
      // A stand-in CRM: the event must be one the receiver's parser accepts; it answers with the expected status.
      outputs.push(
        await runSubworkflow(target, item, config, async (event) => {
          const parsed = kind === "signup" ? parseSignupEvent(event) : parsePurchaseEvent(event);
          expect(parsed).toMatchObject({ ok: true, event: { ignoredFields: [] } });
          return { status: (item._simulador as Json).esperado };
        }),
      );
    }
    const summary = await simulatorSummary(sim, items, outputs);
    expect(summary.every((row) => row.ok)).toBe(true);
    expect(JSON.stringify(summary)).not.toMatch(/example\.test|syn-n8n-2/);
  });

  it("a failing scenario stays in output 0 next to the others, as n8n places it for the node's typeVersion", async () => {
    // The 'each' branch of n8n's Execute Workflow with continueOnFail: outputIndex = typeVersion >= 1.3 ? 0 : i. With 1.2
    // a failure at i > 0 left holes in the outputs and n8n 2.44.6 failed reading 'entries' (the signup run, scenario 5).
    const exec = sim.nodes.find((n) => n.type === "n8n-nodes-base.executeWorkflow")! as unknown as { typeVersion: number };
    const items = await simulatorItems(sim);
    const config = { enabled: true, allowed_user_ids: [syntheticAccount(items[0])] };
    const returnData: Json[][] = [];
    for (const [i, item] of items.entries()) {
      const out = await runSubworkflow(target, item, config, async () => ({ status: (item._simulador as Json).esperado }));
      const outputIndex = out.error ? (exec.typeVersion >= 1.3 ? 0 : i) : 0;
      (returnData[outputIndex] ??= []).push(out);
    }
    expect(returnData).toHaveLength(1); // no holes
    expect(returnData[0]).toHaveLength(items.length);
    const summary = await simulatorSummary(sim, items, returnData[0]);
    expect(summary.every((row) => row.ok)).toBe(true);
  });

  it("with W2/W3 as shipped (fail-closed) every scenario answers disabled and nothing is sent", async () => {
    const items = await simulatorItems(sim);
    const outputs = [];
    for (const item of items) outputs.push(await runSubworkflow(target, item, {}, () => Promise.reject(new Error("sent"))));
    expect(outputs).toEqual(items.map(() => ({ status: "disabled" })));
    expect((await simulatorSummary(sim, items, outputs)).map((r) => [r.obtenido, r.ok])).toEqual(items.map(() => ["disabled", false]));
  });
});

describe("simulator data", () => {
  afterEach(() => vi.useRealTimers());

  it("signup: the five scenarios of the plan, one account of the day, an explicit date only in the simulator", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-23T18:00:00Z"), toFake: ["Date"] });
    const items = await simulatorItems(loadSimulator("signup"));
    expect(items.map((i) => [(i._simulador as Json).escenario, (i._simulador as Json).esperado])).toEqual([
      ["1. Alta normal", "processed"],
      ["2. Alta duplicada", "duplicate"],
      ["3. Alta sandbox", "sandbox"],
      ["4. Cuenta no autorizada", "skipped"],
      ["5. Sin fecha de alta", "error"],
    ]);
    expect(items[1]).toEqual({ ...items[0], _simulador: items[1]._simulador });
    expect(items[0]).toMatchObject({ user_id: "syn-n8n-20261123", email: "syn-n8n-20261123@example.test", sandbox: 0, signed_up_at: expect.stringMatching(ISO_Z) });
    expect(items[2].sandbox).toBe(1);
    expect(items[3].user_id).toBe("syn-n8n-no-autorizada");
    expect(items[4]).toMatchObject({ user_id: "syn-n8n-20261123" });
    expect(items[4].signed_up_at).toBeUndefined();
    const w2 = loadCommerce("signup");
    const open = { enabled: true, allowed_user_ids: ["syn-n8n-20261123"] };
    const never = () => Promise.reject(new Error("must not be sent"));
    expect(await runSubworkflow(w2, items[2], open, never)).toEqual({ status: "sandbox" });
    expect(await runSubworkflow(w2, items[3], open, never)).toEqual({ status: "skipped" });
    expect(await runSubworkflow(w2, items[4], open, never)).toEqual({ error: "CRM: no se envía el evento; faltan o son inválidos: signed_up_at" });
  });

  it("purchase: the nine scenarios of the plan, fresh sale ids, same account as signup, shaped Like the source purchase workflow without currency", async () => {
    const items = await simulatorItems(loadSimulator("purchase"));
    expect(items.map((i) => [(i._simulador as Json).escenario, (i._simulador as Json).esperado])).toEqual([
      ["1. Compra de créditos", "processed"],
      ["2. Compra de suscripción", "processed"],
      ["3. Recarga automática exitosa", "processed"],
      ["4. Compra sospechosa", "processed"],
      ["5. Compra con revisión manual", "processed"],
      ["6. Evento duplicado (repite el 1)", "duplicate"],
      ["7. Compra sin fecha efectiva", "needs_review"],
      ["8. Cuenta no autorizada", "skipped"],
      ["9. Evento sandbox", "ignored"],
    ]);
    const ids = items.map((i) => String(i.saleId));
    expect(new Set(ids).size).toBe(8);
    expect(ids[5]).toBe(ids[0]);
    expect(ids[0]).toMatch(/^syn-n8n-venta-\d+-creditos$/);
    const [signup] = await simulatorItems(loadSimulator("signup"));
    for (const i of items.filter((_, n) => n !== 7)) expect(i.user).toMatchObject({ id: signup.user_id, email: signup.email });
    for (const i of items) expect(i).not.toHaveProperty("currency");

    const w3 = loadCommerce("purchase");
    const data: Json[] = [];
    for (const i of items.filter((_, n) => n !== 7)) data.push((await runCommerce(w3, i)).data as Json);
    const [credits, subscription, autocharge, suspicious, manual, duplicate, undated, sandbox] = data;
    expect(credits).toMatchObject({ status: "confirmed", category: "Credits", amount: "1500.00", is_autocharge: false, success: true, occurred_at: expect.stringMatching(ISO_Z) });
    expect(subscription).toMatchObject({ status: "confirmed", category: "Suscriptions" });
    expect(autocharge).toMatchObject({ status: "confirmed", is_autocharge: true, success: true });
    expect(suspicious).toMatchObject({ status: "pending_review" });
    expect(manual).toMatchObject({ status: "pending_review" });
    expect(duplicate).toEqual(credits);
    expect(undated).toMatchObject({ status: "confirmed" });
    expect(undated).not.toHaveProperty("occurred_at");
    expect(sandbox).toMatchObject({ sandbox: true });
    for (const d of data) expect(d).not.toHaveProperty("currency");
    expect(JSON.stringify(data)).not.toMatch(/ticket|syn-card|1293\.10|206\.90|Outbound|Paquete/); // minimization
  });

  it("D-5: the account is the run date in Mexico City, the same in both simulators, without editing the JSON", async () => {
    // 02:00 UTC on the 24th is still the 23rd in Mexico City: a demo in the evening keeps one account.
    vi.useFakeTimers({ now: new Date("2026-11-24T02:00:00Z"), toFake: ["Date"] });
    const [signup] = await simulatorItems(loadSimulator("signup"));
    const [purchase] = await simulatorItems(loadSimulator("purchase"));
    expect(signup.user_id).toBe("syn-n8n-20261123");
    expect(purchase.user).toMatchObject({ id: "syn-n8n-20261123", email: "syn-n8n-20261123@example.test" });
    vi.setSystemTime(new Date("2026-11-24T07:00:00Z"));
    expect((await simulatorItems(loadSimulator("signup")))[0].user_id).toBe("syn-n8n-20261124");
  });

  it("D-5: ACCOUNT_SUFFIX repeats on the same day with a new account; anything but a-z0-9 up to 8 fails before sending", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-23T18:00:00Z"), toFake: ["Date"] });
    const [signup] = await simulatorItems(loadSimulator("signup"), "b2");
    const [purchase] = await simulatorItems(loadSimulator("purchase"), "b2");
    expect(signup).toMatchObject({ user_id: "syn-n8n-20261123-b2", email: "syn-n8n-20261123-b2@example.test" });
    expect(purchase.user).toMatchObject({ id: "syn-n8n-20261123-b2", email: "syn-n8n-20261123-b2@example.test" });
    for (const bad of ["B", "a b", "x@y", "123456789"]) {
      await expect(simulatorItems(loadSimulator("signup"), bad)).rejects.toThrow("ACCOUNT_SUFFIX");
      await expect(simulatorItems(loadSimulator("purchase"), bad)).rejects.toThrow("ACCOUNT_SUFFIX");
    }
  });

  it("no currency anywhere, as in the source purchase workflow: W3 has no currency setting, the CRM assigns MXN (D-014-14)", async () => {
    const config = await runCode(loadCommerce("purchase"), "Configuración", {});
    expect(config).not.toHaveProperty("currency");
    expect(JSON.stringify(loadCommerce("purchase"))).not.toContain("MXN");
    for (const item of await simulatorItems(loadSimulator("purchase"))) expect(JSON.stringify(item)).not.toContain("MXN");
  });
});
