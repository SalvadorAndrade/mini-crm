// «CRM - Signup → CRM» and «CRM - Compra → CRM» → the real receivers, without n8n (sprint-010.md §4): the events are
// built by the Code nodes of the versioned JSON from items shaped like those of the source signup and purchase workflows and posted to the routes,
// whose domain runs as crm_app_test with RLS. Covers the contract cases that depend on the emitter (contratos §2: 1–3,
// 5, 6; §3: 1–5, 11, 13); the rest is covered by the receivers' own tests (Sprint 007). Synthetic data only.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { appTestUrl } from "../../test/app-test-role";
import { openTestDb } from "../../test/db";
import { commerceResult, demoItems, loadCommerce, loadSimulator, runCommerce, runSubworkflow, simulatorItems, simulatorSummary, type Json } from "../../test/n8n-harness";
import { jsonClient, makeContact, makeOpportunity, WEBHOOK_SECRET } from "../../test/webhook-fixtures";

const run = randomUUID().slice(0, 8);
const ACCOUNT = `syn-${run}-cuenta`;
const signupWf = loadCommerce("signup");
const purchaseWf = loadCommerce("purchase");
const t = openTestDb();
let toSignup: ReturnType<typeof jsonClient>;
let toPurchase: ReturnType<typeof jsonClient>;

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", appTestUrl(process.env.TEST_DATABASE_URL!));
  vi.stubEnv("CRM_WEBHOOK_SECRET_SIGNUP", WEBHOOK_SECRET);
  vi.stubEnv("CRM_WEBHOOK_SECRET_PURCHASE", WEBHOOK_SECRET);
  toSignup = jsonClient((await import("@/app/api/webhooks/signup/route")).POST, "/api/webhooks/signup");
  toPurchase = jsonClient((await import("@/app/api/webhooks/purchase/route")).POST, "/api/webhooks/purchase");
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await t.close();
});
beforeEach(async () => {
  await t.reset();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

const signupItem = (extra: Json = {}) => ({
  body: { user_id: ACCOUNT, fullname: "[syn] Alta n8n", email: "alta.n8n@example.test", phone: "+15550100150", utm_source: "syn", ip: "192.0.2.1", sandbox: 0, signed_up_at: "2026-11-03T12:00:00Z", ...extra },
});
const purchaseItem = (extra: Json = {}) => ({
  saleId: `syn-${run}-v1`,
  ticket: "syn-ticket",
  total: "1500.50",
  suspiciousSale: false,
  manualReviewSale: false,
  isAutocharge: false,
  sandbox: false,
  user: { id: ACCOUNT, email: "alta.n8n@example.test" },
  occurred_at: "2026-11-05T18:00:00Z",
  currency: "MXN",
  ...extra,
});
const signup = async (extra: Json = {}) => toSignup(await runCommerce(signupWf, signupItem(extra)));
const purchase = async (extra: Json = {}, config: Json = {}) => toPurchase(await runCommerce(purchaseWf, purchaseItem(extra), config));
const counts = async () =>
  (
    await t.sql`select (select count(*)::int from integration_events) as events, (select count(*)::int from contacts) as contacts,
      (select count(*)::int from sales) as sales, (select count(*)::int from attributions) as attributions, (select count(*)::int from opportunities) as opportunities`
  )[0];

describe("CRM - Signup → CRM → POST /api/webhooks/signup", () => {
  it("identifies the existing contact by email, minimized, and repetitions are duplicates (§2 cases 1 and 3)", async () => {
    const contact = await makeContact(t.sql, { email: "alta.n8n@example.test" });
    const first = await signup();
    expect(first).toMatchObject({ http: 200, body: { status: "processed", contact } });
    for (let i = 0; i < 3; i++) expect((await signup()).body).toMatchObject({ status: "duplicate", contact });
    expect(await counts()).toMatchObject({ events: 1, contacts: 1, opportunities: 0 });
    const [ev] = await t.sql`select idempotency_key, payload_minimized from integration_events`;
    expect(ev.idempotency_key).toBe(`signup:${ACCOUNT}`);
    expect(JSON.stringify(ev.payload_minimized)).not.toMatch(/example\.test|192\.0\.2|utm|5550100150/);
    expect(await commerceResult(signupWf, first.body)).toMatchObject({ status: "processed", contact });
  });

  it("creates a new registered contact (§2 case 2)", async () => {
    const res = await signup();
    expect(res.body).toMatchObject({ status: "processed" });
    const [c] = await t.sql`select display_name, external_account_id, signed_up_at from contacts`;
    expect(c).toMatchObject({ display_name: "[syn] Alta n8n", external_account_id: ACCOUNT });
    expect(new Date(c.signed_up_at).toISOString()).toBe("2026-11-03T12:00:00.000Z");
  });

  it("an email and phone of different contacts is needs_review (§2 case 5)", async () => {
    await makeContact(t.sql, { email: "alta.n8n@example.test" });
    await makeContact(t.sql, { phone: "+15550100150" });
    expect((await signup()).body).toMatchObject({ status: "needs_review" });
  });

  it("without the account or the date nothing reaches the CRM (§2 case 6, D-010-3)", async () => {
    await expect(runCommerce(signupWf, signupItem({ user_id: undefined }))).rejects.toThrow("gate: skipped"); // fail-closed
    await expect(runCommerce(signupWf, signupItem({ signed_up_at: undefined }))).rejects.toThrow("signed_up_at");
    expect(await counts()).toMatchObject({ events: 0, contacts: 0 });
  });
});

describe("CRM - Compra → CRM → POST /api/webhooks/purchase", () => {
  it("a confirmed purchase wins the earlier open opportunity; 5 repetitions count once (§3 cases 1 and 2)", async () => {
    const contact = await makeContact(t.sql, { externalAccountId: ACCOUNT });
    const opp = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const first = await purchase();
    expect(first).toMatchObject({ http: 200, body: { status: "processed", opportunity: opp, attribution: "won" } });
    for (let i = 0; i < 5; i++) expect((await purchase()).body).toMatchObject({ status: "duplicate", sale: first.body.sale });
    expect(await counts()).toMatchObject({ events: 1, sales: 1, attributions: 1 });
    const [o] = await t.sql`select stage, won_at from opportunities`;
    expect(o.stage).toBe("ganada");
    expect(new Date(o.won_at).toISOString()).toBe("2026-11-05T18:00:00.000Z");
    expect(await commerceResult(purchaseWf, first.body)).toEqual({ status: "processed", reason: null, event: first.body.event, contact, opportunity: opp, sale: first.body.sale, attribution: "won" });
  });

  it("review first, then confirmed: attributed once; a later review does not degrade it (§3 cases 3 and 4)", async () => {
    const contact = await makeContact(t.sql, { externalAccountId: ACCOUNT });
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    expect((await purchase({ suspiciousSale: true })).body).toMatchObject({ status: "processed", attribution: "pending_review" });
    expect((await purchase()).body).toMatchObject({ status: "processed", attribution: "won" });
    expect((await purchase({ manualReviewSale: true })).body).toMatchObject({ status: "duplicate" });
    const [s] = await t.sql`select status from sales`;
    expect(s.status).toBe("confirmed");
    expect(await counts()).toMatchObject({ sales: 1, attributions: 1 });
  });

  it("a purchase before every opportunity is not attributed and creates none (§3 case 5)", async () => {
    const contact = await makeContact(t.sql, { externalAccountId: ACCOUNT });
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-06T00:00:00Z" });
    expect((await purchase()).body).toMatchObject({ status: "processed", attribution: "none", opportunity: null });
    expect(await counts()).toMatchObject({ opportunities: 1, attributions: 0 });
  });

  it("a repeated confirmation with another total is needs_review and keeps the first amount (§3 case 11)", async () => {
    await makeContact(t.sql, { externalAccountId: ACCOUNT });
    await purchase();
    expect((await purchase({ total: 999 })).body).toMatchObject({ status: "needs_review" });
    const [s] = await t.sql`select amount from sales`;
    expect(s.amount).toBe("1500.50");
  });

  it("without the date (as the source purchase event currently arrives) W3 sends the confirmation and the CRM keeps it pending_review, unattributed; a later delivery with the date repairs it (§3 cases 14 and 23)", async () => {
    const contact = await makeContact(t.sql, { externalAccountId: ACCOUNT });
    const opp = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    expect((await purchase({ occurred_at: undefined })).body).toMatchObject({ status: "needs_review", attribution: "pending_review" });
    const [s] = await t.sql`select status from sales`;
    expect(s.status).toBe("pending_review");
    expect(await counts()).toMatchObject({ sales: 1, attributions: 0 });
    expect((await t.sql`select stage from opportunities`)[0].stage).toBe("nueva");
    expect((await purchase()).body).toMatchObject({ status: "processed", attribution: "won", opportunity: opp });
    expect(await counts()).toMatchObject({ sales: 1, events: 1, attributions: 1 });
  });

  it("without currency (as the source purchase event currently arrives) the CRM assigns MXN; a declared foreign currency stays pending_review (§3 case 13)", async () => {
    await makeContact(t.sql, { externalAccountId: ACCOUNT });
    expect((await purchase({ currency: undefined })).body).toMatchObject({ status: "processed" });
    expect((await purchase({ saleId: `syn-${run}-v2`, currency: "usd" })).body).toMatchObject({ status: "needs_review", attribution: "pending_review" });
    const rows = await t.sql`select status, currency from sales order by external_sale_id`;
    expect(rows).toEqual([
      { status: "confirmed", currency: "MXN" },
      { status: "pending_review", currency: "USD" },
    ]);
  });

  it("sandbox and success=false from the source purchase event reach the CRM with no commercial effect (D-014-10/11)", async () => {
    expect((await purchase({ sandbox: true })).body).toEqual({ status: "ignored", reason: "sandbox" });
    expect((await purchase({ success: false })).body).toEqual({ status: "ignored", reason: "unsuccessful" });
    expect(await counts()).toMatchObject({ contacts: 0, sales: 0, events: 1 });
  });
});

describe("simulators → subworkflows → local CRM (README §6.2, the manual run in n8n)", () => {
  it("every scenario of both simulators gets its expected status from the real receivers; one sale per sale id", async () => {
    const signupSim = loadSimulator("signup");
    const purchaseSim = loadSimulator("purchase");
    const signupItems = await simulatorItems(signupSim);
    // «Configuración» of W2 and W3 as Salvador sets it for the test: enabled, only the synthetic account of the day.
    const config = { enabled: true, allowed_user_ids: [String(signupItems[0].user_id)] };
    const signupOut = [];
    for (const item of signupItems) signupOut.push(await runSubworkflow(signupWf, item, config, async (event) => (await toSignup(event)).body));
    const signupSummary = await simulatorSummary(signupSim, signupItems, signupOut);
    expect(signupSummary.filter((r) => !r.ok)).toEqual([]);

    // The step the README asks for between both runs: an opportunity for the new contact, created before the purchase.
    const [{ id: contact }] = await t.sql`select id from contacts where external_account_id = ${String(signupItems[0].user_id)}`;
    const opp = await makeOpportunity(t.sql, contact, { createdAt: "2026-01-01T00:00:00Z" });

    const purchaseItems = await simulatorItems(purchaseSim);
    const purchaseOut = [];
    for (const item of purchaseItems) purchaseOut.push(await runSubworkflow(purchaseWf, item, config, async (event) => (await toPurchase(event)).body));
    const summary = await simulatorSummary(purchaseSim, purchaseItems, purchaseOut);
    expect(summary.filter((r) => !r.ok)).toEqual([]);
    expect(summary.map((r) => [r.obtenido, r.attribution, r.reason])).toEqual([
      ["processed", "won", null], // credits win the opportunity created before the purchase
      ["processed", "none", null], // one purchase per opportunity
      ["processed", "none", null],
      ["processed", "pending_review", null],
      ["processed", "pending_review", null],
      ["duplicate", "won", null],
      ["needs_review", "pending_review", null],
      ["skipped", null, null],
      ["ignored", null, "sandbox"],
    ]);
    expect(purchaseOut[0].opportunity).toBe(opp);
    expect(await counts()).toMatchObject({ contacts: 1, sales: 6, attributions: 1, events: 7 });
    const sales = await t.sql`select status, amount, currency, category, is_autocharge from sales order by external_sale_id`;
    expect(sales.map((r) => [r.status, r.category, r.is_autocharge])).toEqual([
      ["confirmed", "Credits", true], // -autocharge
      ["confirmed", "Credits", false], // -creditos
      ["pending_review", "Credits", false], // -revision
      ["pending_review", "Credits", false], // -sin-fecha
      ["pending_review", "Credits", false], // -sospechosa
      ["confirmed", "Suscriptions", false], // -suscripcion
    ]);
    for (const r of sales) expect([r.amount, r.currency]).toEqual(["1500.00", "MXN"]);
  });
});

describe("demo simulators → subworkflows → local CRM (README §6.4: Crisp contact + synthetic signup and purchase)", () => {
  const PHONE = "+15550100177";
  const EMAIL = "demo.crisp@example.test";
  const key = `20261123-${run.replace(/[^a-z0-9]/g, "").slice(0, 8)}`;
  const account = `syn-n8n-${key}`;
  const config = { enabled: true, allowed_user_ids: [account] };
  const send = (wf: typeof signupWf, to: typeof toSignup) => async (item: Json) => runSubworkflow(wf, item, config, async (event) => (await to(event)).body);

  it.each([
    ["phone", { phone: PHONE }],
    ["email", { email: EMAIL }],
    ["phone and email", { phone: PHONE, email: EMAIL }],
  ])("the contact W1 left (identified by %s) gets the account, and the purchase wins its Crisp opportunity", async (_, contact) => {
    // As W1 leaves it: a contact without account, its identifiers, and the open Crisp opportunity created before.
    const crispContact = await makeContact(t.sql, { name: "[syn] Contacto de Crisp", phone: PHONE, email: EMAIL });
    const opp = await makeOpportunity(t.sql, crispContact, { createdAt: "2026-01-01T00:00:00Z" });

    const [signupItem] = await demoItems("demo-signup", { ensayoKey: key, contact: { fullname: "[syn] Contacto demo", ...contact } });
    expect(await send(signupWf, toSignup)(signupItem)).toMatchObject({ status: "processed", contact: crispContact });
    const [{ external_account_id, signed_up_at }] = await t.sql`select external_account_id, signed_up_at from contacts where id = ${crispContact}`;
    expect(external_account_id).toBe(account);
    expect(signed_up_at).not.toBeNull();

    const [purchaseItem] = await demoItems("demo-purchase", { ensayoKey: key });
    const purchaseOut = await send(purchaseWf, toPurchase)(purchaseItem);
    expect(purchaseOut).toMatchObject({ status: "processed", contact: crispContact, opportunity: opp, attribution: "won" });
    expect(await simulatorSummary(loadSimulator("demo-purchase"), [purchaseItem], [purchaseOut])).toMatchObject([{ ok: true, discrepancia: null }]);

    expect(await counts()).toMatchObject({ contacts: 1, opportunities: 1, sales: 1, attributions: 1 });
    const [sale] = await t.sql`select status, amount, currency from sales`;
    expect([sale.status, sale.amount, sale.currency]).toEqual(["confirmed", "1500.00", "MXN"]);
    const [o] = await t.sql`select stage from opportunities where id = ${opp}`;
    expect(o.stage).toBe("ganada");
  });

  it("an identifier that is not the one W1 registered does not link: another contact, and no attribution", async () => {
    const crispContact = await makeContact(t.sql, { name: "[syn] Contacto de Crisp", phone: PHONE });
    const opp = await makeOpportunity(t.sql, crispContact, { createdAt: "2026-01-01T00:00:00Z" });
    const [signupItem] = await demoItems("demo-signup", { ensayoKey: key, contact: { phone: "+15550100188" } });
    const out = await send(signupWf, toSignup)(signupItem);
    expect(out).toMatchObject({ status: "processed" });
    expect(out.contact).not.toBe(crispContact);
    const [purchaseItem] = await demoItems("demo-purchase", { ensayoKey: key });
    const purchaseOut = await send(purchaseWf, toPurchase)(purchaseItem);
    expect(purchaseOut).toMatchObject({ status: "processed", attribution: "none", opportunity: null });
    // «Resumen» of Demo Compra flags it: processed is not enough without the attribution.
    const [row] = await simulatorSummary(loadSimulator("demo-purchase"), [purchaseItem], [purchaseOut]);
    expect(row).toMatchObject({ obtenido: "processed", attribution: "none", ok: false, discrepancia: expect.stringMatching(/^atribución none, se esperaba won/) });
    const [o] = await t.sql`select stage from opportunities where id = ${opp}`;
    expect(o.stage).toBe("nueva");
  });
});
