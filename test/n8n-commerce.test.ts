// «CRM - Signup → CRM» and «CRM - Compra → CRM» (sprint-010.md) without n8n: the built JSON matches its sources, only
// posts to the CRM, carries no credentials or real data, and its Code nodes turn the items from source signup and purchase workflows into events
// the CRM's own parsers accept — without inventing dates, currency or statuses. Synthetic data only.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parsePurchaseEvent } from "@/integrations/purchase-payload";
import { parseSignupEvent } from "@/integrations/signup-payload";
// @ts-expect-error plain ESM script without types
import { buildCommerceWorkflow, COMMERCE, TRIGGER } from "../scripts/n8n-build.mjs";
// @ts-expect-error plain ESM script without types
import { reviewWorkflow } from "../scripts/n8n-json-check.mjs";
import { commerceResult, loadCommerce, runCode, runCommerce, type CommerceKind, type Json } from "./n8n-harness";

const signupWf = loadCommerce("signup");
const purchaseWf = loadCommerce("purchase");

// Shapes as audited in source signup and purchase workflows (contratos §2–3), plus the fields the source does not send today.
const signupItem = (extra: Json = {}) => ({
  user_id: 98765,
  fullname: "[syn] Ana Alta",
  company: "[syn] Empresa Alta",
  email: "ana.alta@example.test",
  phone: "+15550100123",
  email_confirmed: 1,
  phone_confirmed: 0,
  utm_source: "syn-campaign",
  ip: "192.0.2.10",
  useragent: "syn-agent",
  fb: "syn-fb",
  affil: "syn-affil",
  sandbox: 0,
  signed_up_at: "2026-11-05T12:00:00Z",
  ...extra,
});
const purchaseItem = (extra: Json = {}) => ({
  saleId: 55501,
  ticket: "syn-ticket-1",
  total: 1500.5,
  category: "[syn] recarga",
  paymentMethod: "card",
  isAutocharge: false,
  suspiciousSale: false,
  manualReviewSale: false,
  sandbox: false,
  user: { id: 98765, email: "ana.alta@example.test", name: "[syn] Ana Alta", phone: "+15550100123" },
  occurred_at: "2026-11-05T18:00:00Z",
  currency: "MXN",
  ...extra,
});
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("expected the node to fail");
};

describe.each(["signup", "purchase"] as CommerceKind[])("crm-%s.json", (kind) => {
  const workflow = loadCommerce(kind);

  it("is what the sources build: inactive, no pinned data, no credentials, no stored input on success", () => {
    expect(readFileSync(COMMERCE[kind].output, "utf8")).toBe(`${JSON.stringify(buildCommerceWorkflow(kind), null, 2)}\n`);
    expect(workflow).toMatchObject({ name: COMMERCE[kind].name, active: false, pinData: {}, settings: { saveDataSuccessExecution: "none" } });
    expect(workflow.name.startsWith("CRM - ")).toBe(true);
    expect(workflow.nodes.find((n) => n.name === TRIGGER)?.parameters).toEqual({ inputSource: "passthrough" });
    expect(workflow.nodes.some((n) => n.credentials)).toBe(false);
    expect(reviewWorkflow(workflow).problems).toEqual([]);
  });

  it("only posts once, to the CRM URL of «Configuración», with Header Auth and the W1 retry policy", () => {
    const http = workflow.nodes.filter((n) => n.type === "n8n-nodes-base.httpRequest");
    expect(http).toHaveLength(1);
    expect(http[0]).toMatchObject({
      parameters: { method: "POST", url: "={{ $('Configuración').first().json.crm_webhook_url }}", genericAuthType: "httpHeaderAuth" },
      retryOnFail: true,
      maxTries: 3,
      waitBetweenTries: 5000,
    });
    expect(JSON.stringify(workflow)).toContain(`https://crm.example.test/api/webhooks/${kind}`);
    expect(JSON.stringify(workflow)).not.toMatch(/method":"(PATCH|PUT|DELETE)/);
  });

  it("returns statuses and ids only to the caller", async () => {
    const response = { status: "processed", event: "e1", contact: "c1", opportunity: null, sale: "s1", attribution: "won", name: "[syn] no", email: "x@example.test" };
    const out = await commerceResult(workflow, response);
    expect(Object.keys(out).sort()).toEqual(["attribution", "contact", "event", "opportunity", "reason", "sale", "status"]);
    expect(await commerceResult(workflow, { status: "ignored", reason: "sandbox" })).toMatchObject({ status: "ignored", reason: "sandbox" });
    expect(JSON.stringify(out)).not.toContain("example.test");
  });
});

describe("CRM - Signup → CRM: Armar evento", () => {
  it("maps a signup event to the contract and drops utm, ip, user agent, fb, affil and confirmations", async () => {
    const event = await runCommerce(signupWf, signupItem());
    expect(event).toMatchObject({ schema_version: "1", event_type: "signup", source: "n8n" });
    expect(event.event_id).toBeUndefined();
    expect(event.data).toEqual({
      external_account_id: "98765",
      signed_up_at: "2026-11-05T12:00:00.000Z",
      name: "[syn] Ana Alta",
      email: "ana.alta@example.test",
      phone: "+15550100123",
      company: "[syn] Empresa Alta",
      sandbox: false,
    });
    expect(parseSignupEvent(event)).toMatchObject({ ok: true, event: { externalAccountId: "98765", ignoredFields: [] } });
  });

  it("reads the item under body too, and omits absent optional fields", async () => {
    const event = await runCommerce(signupWf, { body: { user_id: "u-1", signed_up_at: 1762344000 }, headers: { host: "syn" } });
    expect(event.data).toEqual({ external_account_id: "u-1", signed_up_at: "2025-11-05T12:00:00.000Z" });
    expect(parseSignupEvent(event).ok).toBe(true);
  });

  it("never invents the signup date: without it (as the source event currently arrives) the node fails naming the field, not values", async () => {
    const message = await failure(runCommerce(signupWf, signupItem({ signed_up_at: undefined })));
    expect(message).toBe("CRM: no se envía el evento; faltan o son inválidos: signed_up_at");
    expect(await failure(runCommerce(signupWf, signupItem({ signed_up_at: "2026-11-05 12:00:00" })))).toContain("signed_up_at"); // no zone
    // Without the account the gate denies before validating (fail-closed): nothing to name, nothing sent.
    expect(await failure(runCommerce(signupWf, signupItem({ user_id: " ", signed_up_at: undefined })))).toBe("gate: skipped");
  });

  it("uses the date field configured once P-06 names it, also as a dotted path", async () => {
    const event = await runCommerce(signupWf, signupItem({ signed_up_at: undefined, created: "2026-11-05T06:00:00-06:00" }), { signed_up_at_field: "created" });
    expect((event.data as Json).signed_up_at).toBe("2026-11-05T12:00:00.000Z");
    const nested = await runCommerce(signupWf, signupItem({ signed_up_at: undefined, user: { registered_at: 1762344000 } }), { signed_up_at_field: "user.registered_at" });
    expect((nested.data as Json).signed_up_at).toBe("2025-11-05T12:00:00.000Z");
    expect(await failure(runCommerce(signupWf, signupItem({ signed_up_at: undefined, user: "x" }), { signed_up_at_field: "user.registered_at" }))).toContain("user.registered_at");
  });

  it("never sends a sandbox signup (S-2): answers sandbox, even without the date, and only after the switch and the gate", async () => {
    for (const sandbox of [true, 1, "1", "true"]) {
      await expect(runCommerce(signupWf, signupItem({ sandbox }))).rejects.toThrow("gate: sandbox");
      await expect(runCommerce(signupWf, signupItem({ sandbox, signed_up_at: undefined }))).rejects.toThrow("gate: sandbox");
    }
    const config = { ...(await runCode(signupWf, "Configuración", {})) };
    const out = await runCode(signupWf, "Armar evento", { Configuración: config, [TRIGGER]: signupItem({ sandbox: 1 }) });
    expect(out).toEqual({ skipped: "disabled" });
    expect(((await runCommerce(signupWf, signupItem({ sandbox: "0" }))).data as Json).sandbox).toBe(false);
  });
});

describe("CRM - Compra → CRM: Armar evento", () => {
  it("maps compra-exitosa to a confirmed purchase and drops ticket, payment method and the rest of the user", async () => {
    const event = await runCommerce(purchaseWf, purchaseItem());
    expect(event).toMatchObject({ schema_version: "1", event_type: "purchase", source: "n8n" });
    expect(event.data).toEqual({
      sale_id: "55501",
      status: "confirmed",
      occurred_at: "2026-11-05T18:00:00.000Z",
      amount: "1500.5",
      currency: "MXN",
      external_account_id: "98765",
      email: "ana.alta@example.test",
      is_autocharge: false,
      category: "[syn] recarga",
      sandbox: false,
    });
    expect(parsePurchaseEvent(event)).toMatchObject({ ok: true, event: { amount: "1500.50", status: "confirmed", ignoredFields: [] } });
  });

  it("is pending_review unless both review flags are explicitly false (D-010-5)", async () => {
    for (const flags of [{ suspiciousSale: true }, { manualReviewSale: 1 }, { suspiciousSale: undefined }, { manualReviewSale: "maybe" }]) {
      const event = await runCommerce(purchaseWf, purchaseItem(flags));
      expect((event.data as Json).status).toBe("pending_review");
      expect(parsePurchaseEvent(event).ok).toBe(true);
    }
    expect(((await runCommerce(purchaseWf, purchaseItem({ suspiciousSale: 0, manualReviewSale: "false" }))).data as Json).status).toBe("confirmed");
  });

  it("sends a purchase without date as it is, keeping the source's status: confirmed is never downgraded (Sprint 014 A1.2)", async () => {
    const confirmed = await runCommerce(purchaseWf, purchaseItem({ occurred_at: undefined }));
    expect(confirmed.data).toMatchObject({ status: "confirmed", sale_id: "55501", amount: "1500.5" });
    expect(confirmed.data).not.toHaveProperty("occurred_at");
    expect(parsePurchaseEvent(confirmed)).toMatchObject({ ok: true, event: { status: "confirmed", occurredAt: null } });
    const suspicious = await runCommerce(purchaseWf, purchaseItem({ occurred_at: undefined, suspiciousSale: true }));
    expect(suspicious.data).toMatchObject({ status: "pending_review" });
    expect(suspicious.data).not.toHaveProperty("occurred_at");
    // «Configuración» no longer has a switch to block it.
    expect(await runCode(purchaseWf, "Configuración", {})).not.toHaveProperty("require_occurred_at");
  });

  it("an incomplete but identifiable purchase still reaches the CRM: no total, no date; the CRM classifies it", async () => {
    for (const extra of [{ total: undefined }, { total: null, occurred_at: undefined }, { total: undefined, suspiciousSale: true }]) {
      const event = await runCommerce(purchaseWf, purchaseItem(extra));
      expect(event.data).not.toHaveProperty("amount");
      expect(parsePurchaseEvent(event).ok).toBe(true);
    }
  });

  it("never invents the currency: none unless the source declares one, normalized; a malformed one fails by name", async () => {
    const plain = await runCommerce(purchaseWf, purchaseItem({ currency: undefined }));
    expect(plain.data).not.toHaveProperty("currency");
    expect(parsePurchaseEvent(plain).ok).toBe(true);
    expect(((await runCommerce(purchaseWf, purchaseItem({ currency: "usd" }))).data as Json).currency).toBe("USD");
    expect(await failure(runCommerce(purchaseWf, purchaseItem({ currency: "dólares" })))).toBe("CRM: no se envía el evento; faltan o son inválidos: currency");
    expect(await runCode(purchaseWf, "Configuración", {})).not.toHaveProperty("currency");
  });

  it("never invents success: propagated when the source sends it, omitted when absent, a malformed one fails by name", async () => {
    expect((await runCommerce(purchaseWf, purchaseItem())).data).not.toHaveProperty("success");
    expect(((await runCommerce(purchaseWf, purchaseItem({ success: false }))).data as Json).success).toBe(false);
    expect(((await runCommerce(purchaseWf, purchaseItem({ success: 1 }))).data as Json).success).toBe(true);
    expect(await failure(runCommerce(purchaseWf, purchaseItem({ success: "maybe" })))).toBe("CRM: no se envía el evento; faltan o son inválidos: success");
  });

  it("reads the category of the products when the source purchase event omits it at the top level, only if every product shares it", async () => {
    const credits = [{ category: "Credits" }, { category: " Credits " }];
    expect(((await runCommerce(purchaseWf, purchaseItem({ category: undefined, itemsProduct: credits }))).data as Json).category).toBe("Credits");
    expect(((await runCommerce(purchaseWf, purchaseItem({ category: "Suscriptions", itemsProduct: credits }))).data as Json).category).toBe("Suscriptions");
    for (const itemsProduct of [[{ category: "Credits" }, { category: "Suscriptions" }], [{ category: "Credits" }, {}], [], "Credits", undefined]) {
      expect((await runCommerce(purchaseWf, purchaseItem({ category: undefined, itemsProduct }))).data).not.toHaveProperty("category");
    }
  });

  it("uses the purchase date field configured once P-07 names it, also as a dotted path", async () => {
    const event = await runCommerce(purchaseWf, purchaseItem({ occurred_at: undefined, paid: { at: "2026-11-05T12:00:00-06:00" } }), { occurred_at_field: "paid.at" });
    expect((event.data as Json).occurred_at).toBe("2026-11-05T18:00:00.000Z");
  });

  it("keeps is_autocharge and category; an autocharge is never excluded (C-5)", async () => {
    const event = await runCommerce(purchaseWf, purchaseItem({ isAutocharge: true, success: true }));
    expect(event.data).toMatchObject({ status: "confirmed", is_autocharge: true, category: "[syn] recarga", success: true });
  });

  it("never rounds or accepts a negative total, nor a malformed date, and names missing ids without values", async () => {
    for (const total of [10.005, -1, "1,500.00", "abc"]) {
      expect(await failure(runCommerce(purchaseWf, purchaseItem({ total })))).toBe("CRM: no se envía el evento; faltan o son inválidos: total");
    }
    expect(await failure(runCommerce(purchaseWf, purchaseItem({ occurred_at: "2026-11-05 18:00" })))).toBe("CRM: no se envía el evento; faltan o son inválidos: occurred_at");
    expect(((await runCommerce(purchaseWf, purchaseItem({ total: "200" }))).data as Json).amount).toBe("200");
    const message = await failure(runCommerce(purchaseWf, purchaseItem({ saleId: undefined })));
    expect(message).toBe("CRM: no se envía el evento; faltan o son inválidos: saleId");
    expect(message).not.toMatch(/example\.test|98765|55501/);
    // Without the account the gate denies before validating (fail-closed).
    expect(await failure(runCommerce(purchaseWf, purchaseItem({ saleId: undefined, user: {} })))).toBe("gate: skipped");
  });

  it("reads the item under body too", async () => {
    const event = await runCommerce(purchaseWf, { body: purchaseItem({ sandbox: 1 }) });
    expect(event.data).toMatchObject({ sale_id: "55501", sandbox: true });
  });
});

// Sprint 014, fail-closed: rollback and gradual rollout from W2/W3 only, without editing upstream workflows again. Nothing is
// sent until «Configuración» is enabled and lists the synthetic account explicitly; an empty list denies all.
describe.each(["signup", "purchase"] as CommerceKind[])("CRM - %s: switch and account gate", (kind) => {
  const workflow = loadCommerce(kind);
  const item = kind === "signup" ? signupItem : purchaseItem;
  const noAccount: Json = kind === "signup" ? { user_id: undefined } : { user: {} };
  // «Configuración» as shipped, then overridden; Armar evento's output decides «¿Enviar?».
  const built = async (src: Json, config: Json = {}) => {
    const base = { ...(await runCode(workflow, "Configuración", {})), ...config };
    return runCode(workflow, "Armar evento", { Configuración: base, [TRIGGER]: src });
  };
  const open = (allowed: unknown) => ({ enabled: true, allowed_user_ids: allowed });
  const sinEnvio = async (out: Json) => {
    const node = workflow.nodes.find((n) => n.name === "Sin envío")!;
    const fn = new Function("$json", `return (async () => { ${node.parameters.jsCode as string} })();`);
    return ((await fn(out)) as { json: Json }[])[0].json;
  };
  // A denied item: no event for the HTTP node, «Sin envío» answers the reason only, without personal data.
  const expectDenied = async (out: Json, reason: "disabled" | "skipped") => {
    expect(out).toEqual({ skipped: reason });
    expect(out).not.toHaveProperty("event");
    const answer = await sinEnvio(out);
    expect(answer).toEqual({ status: reason });
    expect(JSON.stringify(answer)).not.toMatch(/98765|55501|example\.test|syn\]/);
  };

  it("ships fail-closed: disabled with an empty allowlist, so the default sends nothing", async () => {
    expect(await runCode(workflow, "Configuración", {})).toMatchObject({ enabled: false, allowed_user_ids: [] });
    await expectDenied(await built(item()), "disabled");
  });

  it("«¿Enviar?» routes an event to the CRM and a denial to «Sin envío», which answers the status only", () => {
    expect(workflow.connections["Armar evento"]).toEqual({ main: [[{ node: "¿Enviar?", type: "main", index: 0 }]] });
    expect(workflow.connections["¿Enviar?"]).toEqual({
      main: [[{ node: "Mini CRM: enviar evento", type: "main", index: 0 }], [{ node: "Sin envío", type: "main", index: 0 }]],
    });
    const condition = (workflow.nodes.find((n) => n.name === "¿Enviar?")!.parameters as { conditions: { conditions: Json[] } }).conditions.conditions;
    expect(condition).toEqual([expect.objectContaining({ leftValue: "={{ !$json.skipped }}", rightValue: true })]);
  });

  it("disabled (anything but true) sends nothing, even for a listed account or an item lacking required fields", async () => {
    for (const enabled of [false, "true", 1, null, undefined]) {
      await expectDenied(await built(item(), { enabled, allowed_user_ids: [98765] }), "disabled");
      await expectDenied(await built(item({ ...noAccount, signed_up_at: undefined, occurred_at: undefined }), { enabled }), "disabled");
    }
  });

  it("an empty allowlist denies all accounts, even with enabled true", async () => {
    await expectDenied(await built(item(), open([])), "skipped");
  });

  it("an allowlist that is not an array, or holds an invalid entry, denies all", async () => {
    for (const allowed of [undefined, null, "98765", 98765, { 0: "98765" }, true]) {
      await expectDenied(await built(item(), open(allowed)), "skipped");
    }
    for (const allowed of [["98765", null], ["98765", ""], ["98765", "  "], [98765, 1.5], [98765, -1], [98765, true], [98765, {}], [98765, ["98765"]], [98765, Number.NaN]]) {
      await expectDenied(await built(item(), open(allowed)), "skipped");
    }
  });

  it("an item without an account is denied before validating, whatever the allowlist holds", async () => {
    await expectDenied(await built(item(noAccount), open([98765])), "skipped");
    await expectDenied(await built(item(kind === "signup" ? { user_id: "  " } : { user: { id: "" } }), open([98765])), "skipped");
  });

  it("an account outside the allowlist is denied without data, even when the item is incomplete", async () => {
    await expectDenied(await built(item({ signed_up_at: undefined, occurred_at: undefined, currency: undefined }), open(["11111"])), "skipped");
    await expectDenied(await built(item(), open(["987650", "9876"])), "skipped"); // no prefix or substring match
  });

  it("only an explicitly listed synthetic account passes; numbers and strings normalize to the same id", async () => {
    for (const allowed of [[98765], ["98765"], [" 98765 "], ["11111", 98765]]) {
      expect((await built(item(), open(allowed))).event).toBeDefined();
    }
    const textual = kind === "signup" ? { user_id: "syn-n8n-0001" } : { user: { id: "syn-n8n-0001", email: "ana.alta@example.test" } };
    expect((await built(item(textual), open(["syn-n8n-0001"]))).event).toBeDefined();
    await expectDenied(await built(item(textual), open(["SYN-N8N-0001"])), "skipped"); // ids are compared exactly
  });

  it("an allowed account is still validated: the gate never relaxes the contract", async () => {
    const message = await failure(built(item(kind === "signup" ? { signed_up_at: undefined } : { total: "1,5" }), open(["98765"])));
    expect(message).toContain(kind === "signup" ? "signed_up_at" : "total");
  });
});
