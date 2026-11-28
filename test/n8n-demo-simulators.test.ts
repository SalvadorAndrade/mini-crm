// CRM - Pruebas | Demo Signup / Demo Compra (README §6.4) without n8n: one synthetic event each for the end-to-end demo
// Crisp → CRM. The contact is identified by phone, email or both, exactly as W1 registered it; the account
// syn-n8n-<ENSAYO_KEY> is the same in both and is the only one W2/W3 must allow. Synthetic data only (example.test and
// the fictional +1 555 01xx range).
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parsePurchaseEvent } from "@/integrations/purchase-payload";
import { parseSignupEvent } from "@/integrations/signup-payload";
// @ts-expect-error plain ESM script without types
import { buildSimulator, COMMERCE, SIMULATORS } from "../scripts/n8n-build.mjs";
// @ts-expect-error plain ESM script without types
import { reviewWorkflow } from "../scripts/n8n-json-check.mjs";
import { demoItems, loadCommerce, loadSimulator, runCode, runCommerce, runSubworkflow, simulatorSummary, type DemoKind, type Json } from "./n8n-harness";

const KEY = "20261123-prueba1";
const ACCOUNT = `syn-n8n-${KEY}`;
const PHONE = "+15550100123";
const EMAIL = "demo.crisp@example.test";
const TARGET = { "demo-signup": "signup", "demo-purchase": "purchase" } as const;
const open = { enabled: true, allowed_user_ids: [ACCOUNT] };

afterEach(() => vi.useRealTimers());

describe.each(["demo-signup", "demo-purchase"] as DemoKind[])("simulador-%s.json", (kind) => {
  const sim = loadSimulator(kind);

  it("is what the sources build: inactive, test-only, no credentials, pinned data or contact data", () => {
    expect(readFileSync(SIMULATORS[kind].output, "utf8")).toBe(`${JSON.stringify(buildSimulator(kind), null, 2)}\n`);
    expect(sim).toMatchObject({ name: SIMULATORS[kind].name, active: false, pinData: {} });
    expect(sim.name.startsWith("CRM - Pruebas | ")).toBe(true);
    expect(sim.nodes.some((n) => n.credentials)).toBe(false);
    expect(reviewWorkflow(sim).problems).toEqual([]);
  });

  it("calls its subworkflow item by item, like the scenario simulators", () => {
    const exec = sim.nodes.find((n) => n.type === "n8n-nodes-base.executeWorkflow")! as Json & { parameters: Json; name: string };
    expect(exec.name).toBe(`Ejecutar ${COMMERCE[TARGET[kind]].name}`);
    expect(exec.parameters).toEqual({ workflowId: { __rl: true, value: SIMULATORS[kind].placeholder, mode: "id" }, mode: "each", options: { waitForSubWorkflow: true } });
    expect(exec).toMatchObject({ typeVersion: 1.3, onError: "continueRegularOutput" });
  });

  it("as shipped it fails before sending: ENSAYO_KEY must be set", async () => {
    await expect(demoItems(kind)).rejects.toThrow("ENSAYO_KEY");
    for (const bad of ["2026-11-23", "20261123", "20261123-A", "20261123-a b", "20261123-x".padEnd(28, "x")]) {
      await expect(demoItems(kind, { ensayoKey: bad, contact: { phone: PHONE } })).rejects.toThrow("ENSAYO_KEY");
    }
  });
});

describe("Demo Signup", () => {
  it("as shipped (key set, empty CONTACT) fails: at least one identifier", async () => {
    await expect(demoItems("demo-signup", { ensayoKey: KEY })).rejects.toThrow("CONTACT");
    await expect(demoItems("demo-signup", { ensayoKey: KEY, contact: { fullname: "[syn] Solo nombre", email: " ", phone: "" } })).rejects.toThrow("CONTACT");
    await expect(demoItems("demo-signup", { ensayoKey: KEY, contact: { email: "sin-arroba" } })).rejects.toThrow("CONTACT.email");
    await expect(demoItems("demo-signup", { ensayoKey: KEY, contact: { phone: "abc" } })).rejects.toThrow("CONTACT.phone");
  });

  it.each([
    ["phone only", { phone: PHONE }, { phone: PHONE }, ["email"]],
    ["email only", { email: EMAIL }, { email: EMAIL }, ["phone"]],
    ["both", { email: EMAIL, phone: PHONE }, { email: EMAIL, phone: PHONE }, []],
  ])("%s: one event W2 sends with the account, the identifiers given and signed_up_at", async (_, contact, expected, absent) => {
    vi.useFakeTimers({ now: new Date("2026-11-23T18:00:00Z"), toFake: ["Date"] });
    const items = await demoItems("demo-signup", { ensayoKey: KEY, contact: { fullname: "[syn] Contacto demo", company: "", ...contact } });
    expect(items).toHaveLength(1);
    const [item] = items;
    expect(item).toMatchObject({ user_id: ACCOUNT, fullname: "[syn] Contacto demo", sandbox: 0, signed_up_at: "2026-11-23T18:00:00.000Z", ...expected });
    expect(item).not.toHaveProperty("company"); // empty optional fields are left out
    for (const f of absent) expect(item).not.toHaveProperty(f);

    const event = await runCommerce(loadCommerce("signup"), item, open);
    const data = event.data as Json;
    expect(data).toMatchObject({ external_account_id: ACCOUNT, signed_up_at: "2026-11-23T18:00:00.000Z", name: "[syn] Contacto demo", ...expected });
    for (const f of absent) expect(data).not.toHaveProperty(f);
    expect(parseSignupEvent(event)).toMatchObject({ ok: true, event: { externalAccountId: ACCOUNT, ignoredFields: [] } });
  });
});

describe("Demo Compra", () => {
  it("one confirmed credits purchase of 1500.00 with the account, an explicit date and no currency or email", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-23T18:30:00Z"), toFake: ["Date"] });
    const items = await demoItems("demo-purchase", { ensayoKey: KEY });
    expect(items).toHaveLength(1);
    const [item] = items;
    expect(item).toMatchObject({ saleId: expect.stringMatching(/^syn-n8n-venta-\d+-demo$/), total: "1500.00", occurred_at: "2026-11-23T18:30:00.000Z", user: { id: ACCOUNT } });
    expect(item).not.toHaveProperty("currency");
    expect(item.user).not.toHaveProperty("email");

    const event = await runCommerce(loadCommerce("purchase"), item, open);
    expect(event.data).toEqual({
      sale_id: item.saleId,
      status: "confirmed",
      occurred_at: "2026-11-23T18:30:00.000Z",
      amount: "1500.00",
      external_account_id: ACCOUNT,
      is_autocharge: false,
      category: "Credits",
      sandbox: false,
      success: true,
    });
    expect(parsePurchaseEvent(event)).toMatchObject({ ok: true, event: { amount: "1500.00", currency: null, ignoredFields: [] } });
  });

  describe("«Resumen»: ok only when the purchase is processed AND wins the opportunity", () => {
    const summarize = async (out: Json) => {
      const [item] = await demoItems("demo-purchase", { ensayoKey: KEY });
      expect(item._simulador).toEqual({ escenario: "Demo: compra de créditos", esperado: "processed", attribution_esperada: "won" });
      const [row] = await simulatorSummary(loadSimulator("demo-purchase"), [item], [out]);
      return row;
    };

    it("processed + won = OK", async () => {
      expect(await summarize({ status: "processed", attribution: "won" })).toEqual({
        escenario: "Demo: compra de créditos",
        esperado: "processed",
        obtenido: "processed",
        attribution_esperada: "won",
        attribution: "won",
        ok: true,
        discrepancia: null,
        reason: null,
        error: null,
      });
    });

    it("processed + none = FAIL, keeping the real result and explaining why", async () => {
      const row = await summarize({ status: "processed", attribution: "none" });
      expect(row).toMatchObject({ obtenido: "processed", attribution: "none", ok: false });
      expect(row.discrepancia).toMatch(/^atribución none, se esperaba won: la compra se registró pero no se atribuyó/);
    });

    it("processed + pending_review = FAIL", async () => {
      const row = await summarize({ status: "processed", attribution: "pending_review" });
      expect(row).toMatchObject({ obtenido: "processed", attribution: "pending_review", ok: false });
      expect(row.discrepancia).toMatch(/^atribución pending_review, se esperaba won: la compra quedó en revisión/);
    });

    it("processed without attribution = FAIL", async () => {
      expect(await summarize({ status: "processed" })).toMatchObject({ attribution: null, ok: false, discrepancia: "atribución ausente, se esperaba won" });
    });

    it.each([
      [{ error: "CRM: no se envía el evento; faltan o son inválidos: saleId" }, "error"],
      [{ status: "duplicate", attribution: "won" }, "duplicate"],
      [{ status: "needs_review", attribution: "pending_review" }, "needs_review"],
      [{ status: "disabled" }, "disabled"],
      [{ status: "skipped" }, "skipped"],
      [{ status: "ignored", reason: "sandbox" }, "ignored"],
      [{}, null],
    ])("any other status = FAIL (%j)", async (out, obtenido) => {
      const row = await summarize(out as Json);
      expect(row).toMatchObject({ obtenido, ok: false });
      expect(row.discrepancia).toBe(`estado ${obtenido ?? "sin respuesta"}, se esperaba processed`);
    });

    it("the scenario simulators keep the shared «Resumen» (status only)", () => {
      const resumen = (kind: Parameters<typeof loadSimulator>[0]) => loadSimulator(kind).nodes.find((n) => n.name === "Resumen")!.parameters.jsCode;
      expect(resumen("signup")).toBe(resumen("purchase"));
      expect(resumen("demo-signup")).toBe(resumen("purchase"));
      expect(resumen("demo-purchase")).not.toBe(resumen("purchase"));
    });
  });

  it("a new saleId on every run", async () => {
    vi.useFakeTimers({ now: new Date("2026-11-23T18:30:00Z"), toFake: ["Date"] });
    const [first] = await demoItems("demo-purchase", { ensayoKey: KEY });
    vi.setSystemTime(new Date("2026-11-23T18:30:01Z"));
    const [second] = await demoItems("demo-purchase", { ensayoKey: KEY });
    expect(second.saleId).not.toBe(first.saleId);
  });
});

describe("Demo Signup and Demo Compra together", () => {
  it("the account is identical in both for the same ENSAYO_KEY, and different for another key", async () => {
    const [signup] = await demoItems("demo-signup", { ensayoKey: KEY, contact: { phone: PHONE } });
    const [purchase] = await demoItems("demo-purchase", { ensayoKey: KEY });
    expect(signup.user_id).toBe(ACCOUNT);
    expect((purchase.user as Json).id).toBe(signup.user_id);
    const [other] = await demoItems("demo-purchase", { ensayoKey: "20261123-prueba2" });
    expect((other.user as Json).id).not.toBe(ACCOUNT);
  });

  it("W2 and W3 ship fail-closed: nothing is sent until enabled and the exact account is allowed", async () => {
    const [signup] = await demoItems("demo-signup", { ensayoKey: KEY, contact: { email: EMAIL } });
    const [purchase] = await demoItems("demo-purchase", { ensayoKey: KEY });
    const never = () => Promise.reject(new Error("must not be sent"));
    for (const [kind, item] of [["signup", signup], ["purchase", purchase]] as const) {
      const wf = loadCommerce(kind);
      expect(await runCode(wf, "Configuración", {})).toMatchObject({ enabled: false, allowed_user_ids: [] });
      expect(await runSubworkflow(wf, item, {}, never)).toEqual({ status: "disabled" });
      expect(await runSubworkflow(wf, item, { enabled: true }, never)).toEqual({ status: "skipped" });
      expect(await runSubworkflow(wf, item, { enabled: true, allowed_user_ids: ["syn-n8n-20261123-prueba2"] }, never)).toEqual({ status: "skipped" });
      expect(await runSubworkflow(wf, item, { enabled: true, allowed_user_ids: [`${ACCOUNT}-x`] }, never)).toEqual({ status: "skipped" });
      const sent = await runSubworkflow(wf, item, open, async () => ({ status: "processed" }));
      expect(sent).toMatchObject({ status: "processed" });
    }
  });

  it("«Resumen» reports the single row as ok and without contact data", async () => {
    const [item] = await demoItems("demo-signup", { ensayoKey: KEY, contact: { email: EMAIL, phone: PHONE } });
    const out = await runSubworkflow(loadCommerce("signup"), item, open, async () => ({ status: "processed" }));
    const summary = await simulatorSummary(loadSimulator("demo-signup"), [item], [out]);
    expect(summary).toEqual([{ escenario: "Demo: alta del contacto de Crisp", esperado: "processed", obtenido: "processed", ok: true, reason: null, attribution: null, error: null }]);
    expect(JSON.stringify(summary)).not.toMatch(/example\.test|555|syn-n8n/);
  });
});
