// POST /api/webhooks/purchase end to end against PostgreSQL, the domain running as crm_app_test with RLS (D-004-12):
// AC-PUR-01…11, AC-OPP-03 (reopening with an attributed purchase) and the synthetic cases of contratos §3, including
// concurrent deliveries. Synthetic data only.
import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { reopen } from "@/crm/followups";
import { confirmPendingSale, rejectPendingSale } from "@/crm/sale-review";
import { appTestUrl } from "../../test/app-test-role";
import { openTestDb } from "../../test/db";
import { jsonClient, makeContact, makeOpportunity, WEBHOOK_SECRET } from "../../test/webhook-fixtures";

const run = randomUUID().slice(0, 8);
const ACCOUNT = `syn-${run}-cuenta`;
const t = openTestDb();
const appClient = postgres(appTestUrl(process.env.TEST_DATABASE_URL!), { max: 4, onnotice: () => {} });
const app = drizzle(appClient) as unknown as Db;
let send: ReturnType<typeof jsonClient>;
let logs: string[] = [];

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", appTestUrl(process.env.TEST_DATABASE_URL!));
  vi.stubEnv("CRM_WEBHOOK_SECRET_PURCHASE", WEBHOOK_SECRET);
  const { POST } = await import("@/app/api/webhooks/purchase/route");
  send = jsonClient(POST, "/api/webhooks/purchase");
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await Promise.all([t.close(), appClient.end()]);
});
beforeEach(async () => {
  await t.reset();
  logs = [];
  for (const level of ["info", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void logs.push(args.join(" ")));
  }
});
afterEach(() => vi.restoreAllMocks());

function purchase(data: Record<string, unknown> = {}) {
  return {
    schema_version: "1",
    event_type: "purchase",
    source: "n8n",
    data: { sale_id: `syn-${run}-v1`, status: "confirmed", occurred_at: "2026-11-05T18:00:00Z", amount: "1500.5", currency: "MXN", external_account_id: ACCOUNT, email: "compra@example.test", is_autocharge: false, category: "[syn] recarga", ...data },
  };
}
const buyer = () => makeContact(t.sql, { externalAccountId: ACCOUNT, email: "compra@example.test" });
const opp = async (id: string) => (await t.sql`select stage, won_at, lost_at, lost_reason, next_contact_at from opportunities where id = ${id}`)[0];
const counts = async () =>
  (
    await t.sql`select (select count(*)::int from integration_events) as events, (select count(*)::int from sales) as sales,
      (select count(*)::int from attributions) as attributions, (select count(*)::int from opportunities) as opportunities,
      (select count(*)::int from contacts) as contacts, (select count(*)::int from integration_failures) as failures`
  )[0];

describe("POST /api/webhooks/purchase", () => {
  it("a confirmed purchase with an earlier open opportunity: one sale, one attribution and ganada at the purchase date (AC-PUR-01)", async () => {
    const contact = await buyer();
    const o = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z", stage: "en_negociacion" });
    await t.sql`update opportunities set next_contact_at = '2026-11-20T00:00:00Z' where id = ${o}`;
    const res = await send(purchase());
    expect(res).toMatchObject({ http: 200, body: { status: "processed", contact, opportunity: o, attribution: "won" } });
    const after = await opp(o);
    expect(after).toMatchObject({ stage: "ganada", next_contact_at: null });
    expect(new Date(after.won_at).toISOString()).toBe("2026-11-05T18:00:00.000Z");
    const [sale] = await t.sql`select status, amount, currency, contact_id, is_autocharge, category from sales`;
    expect(sale).toEqual({ status: "confirmed", amount: "1500.50", currency: "MXN", contact_id: contact, is_autocharge: false, category: "[syn] recarga" });
    const acts = await t.sql`select type, metadata->>'to' as to from activities where opportunity_id = ${o} order by type::text`;
    expect(acts).toEqual([
      { type: "purchase_attributed", to: null },
      { type: "stage_changed", to: "ganada" },
    ]);
  });

  it("the same purchase 5 times, sequentially and concurrently, leaves one sale, one attribution, one conversion (AC-PUR-02)", async () => {
    const contact = await buyer();
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const first = await send(purchase());
    const results = [...(await Promise.all(Array.from({ length: 5 }, () => send(purchase())))), await send(purchase())];
    for (const r of results) expect(r).toEqual({ http: 200, body: { ...first.body, status: "duplicate" } });
    expect(await counts()).toMatchObject({ events: 1, sales: 1, attributions: 1, failures: 0 });
  });

  it("a first delivery delivered concurrently has a single effect", async () => {
    const contact = await buyer();
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const results = await Promise.all(Array.from({ length: 6 }, () => send(purchase())));
    expect(results.every((r) => r.http === 200)).toBe(true);
    expect(results.filter((r) => r.body.status === "processed")).toHaveLength(1);
    expect(await counts()).toMatchObject({ events: 1, sales: 1, attributions: 1, failures: 0 });
  });

  it("pending_review neither attributes nor wins; the later confirmation counts once (AC-PUR-03)", async () => {
    const contact = await buyer();
    const o = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const pending = await send(purchase({ status: "pending_review", amount: undefined, currency: undefined }));
    expect(pending.body).toMatchObject({ status: "processed", attribution: "pending_review", opportunity: null });
    expect((await opp(o)).stage).toBe("nueva");
    expect(await counts()).toMatchObject({ sales: 1, attributions: 0 });
    const confirmed = await send(purchase());
    expect(confirmed.body).toMatchObject({ status: "processed", sale: pending.body.sale, attribution: "won", opportunity: o });
    // The repeated preliminary delivery now answers with the confirmation's outcome.
    const late = await send(purchase({ status: "pending_review", amount: undefined, currency: undefined }));
    expect(late.body).toEqual({ ...confirmed.body, status: "duplicate" });
    expect(await counts()).toMatchObject({ events: 2, sales: 1, attributions: 1 });
  });

  it("a pending_review after the confirmation does not degrade it (AC-PUR-03)", async () => {
    const contact = await buyer();
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const confirmed = await send(purchase());
    const late = await send(purchase({ status: "pending_review" }));
    expect(late.body).toEqual({ ...confirmed.body, status: "duplicate" });
    const [sale] = await t.sql`select status from sales`;
    expect(sale.status).toBe("confirmed");
    expect(await counts()).toMatchObject({ events: 1, sales: 1, attributions: 1 });
  });

  it("a purchase earlier than every opportunity stays unattributed and creates none (AC-PUR-04)", async () => {
    const contact = await buyer();
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-06T00:00:00Z" });
    const res = await send(purchase());
    expect(res.body).toMatchObject({ status: "processed", attribution: "none", opportunity: null });
    expect(await counts()).toMatchObject({ opportunities: 1, attributions: 0, sales: 1 });
  });

  it("several eligible open ones and a newer closed one: the most recent open wins, tie by lowest id (AC-PUR-05)", async () => {
    const contact = await buyer();
    await makeOpportunity(t.sql, contact, { createdAt: "2026-10-01T00:00:00Z" });
    const a = await makeOpportunity(t.sql, contact, { createdAt: "2026-10-20T00:00:00Z" });
    const b = await makeOpportunity(t.sql, contact, { createdAt: "2026-10-20T00:00:00Z" });
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-02T00:00:00Z", stage: "perdida" });
    const res = await send(purchase());
    expect(res.body).toMatchObject({ attribution: "won", opportunity: [a, b].sort()[0] });
  });

  it("only an earlier perdida: attributed, it stays perdida with its date and reason, and cannot be reopened (AC-PUR-06, AC-OPP-03)", async () => {
    const contact = await buyer();
    const o = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z", stage: "perdida" });
    const before = await opp(o);
    const res = await send(purchase());
    expect(res.body).toMatchObject({ status: "processed", attribution: "closed_kept", opportunity: o });
    expect(await opp(o)).toEqual(before);
    expect(await counts()).toMatchObject({ attributions: 1 });
    const [{ version }] = await t.sql`select version from opportunities where id = ${o}`;
    const user = randomUUID();
    await t.sql`insert into users (id, email, name, active) values (${user}, 'vendedor@example.test', '[syn] Vendedor', true)`;
    expect(await reopen(app, o, version, "[syn] Volvió a escribir", user)).toEqual({ ok: false, kind: "closed" });
    expect((await opp(o)).stage).toBe("perdida");
  });

  it("a second purchase skips opportunities with a purchase; none left → unattributed (AC-PUR-07)", async () => {
    const contact = await buyer();
    const only = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    await send(purchase());
    const second = await send(purchase({ sale_id: `syn-${run}-v2`, occurred_at: "2026-11-06T00:00:00Z" }));
    expect(second.body).toMatchObject({ status: "processed", attribution: "none", opportunity: null });
    const another = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-06T01:00:00Z" });
    const third = await send(purchase({ sale_id: `syn-${run}-v3`, occurred_at: "2026-11-07T00:00:00Z" }));
    expect(third.body).toMatchObject({ attribution: "won", opportunity: another });
    const per = await t.sql`select opportunity_id, count(*)::int as n from attributions group by opportunity_id order by opportunity_id`;
    expect(per.every((r) => r.n === 1)).toBe(true);
    expect(per.map((r) => r.opportunity_id).sort()).toEqual([only, another].sort());
  });

  it("an identity conflict registers the sale without attribution and flags the event (AC-PUR-08)", async () => {
    const contact = await makeContact(t.sql, { email: "compra@example.test", externalAccountId: `syn-${run}-otra` });
    const o = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const res = await send(purchase());
    expect(res.body).toMatchObject({ status: "needs_review", attribution: "none", opportunity: null, contact });
    expect((await opp(o)).stage).toBe("nueva");
    const [ev] = await t.sql`select status, review_reason from integration_events`;
    expect(ev).toEqual({ status: "needs_review", review_reason: "identity_conflict" });
  });

  it("a repeated confirmation with another amount keeps the first version and needs review (D-007-5)", async () => {
    const contact = await buyer();
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const first = await send(purchase());
    const other = await send(purchase({ amount: "99.00" }));
    expect(other.body).toEqual({ ...first.body, status: "needs_review" });
    const [sale] = await t.sql`select amount from sales`;
    expect(sale.amount).toBe("1500.50");
    const [ev] = await t.sql`select status, review_reason from integration_events`;
    expect(ev).toEqual({ status: "needs_review", review_reason: "amount_mismatch" });
    expect(await counts()).toMatchObject({ events: 1, sales: 1, attributions: 1 });
  });

  it.each([
    ["malformed amount", { amount: "1,500" }, ["data.amount"]],
    ["malformed currency", { currency: "MX" }, ["data.currency"]],
    ["sale_id", { sale_id: undefined }, ["data.sale_id"]],
    ["account", { external_account_id: undefined }, ["data.external_account_id"]],
    ["malformed success", { success: "no" }, ["data.success"]],
  ])("a purchase without a valid %s: 400 with no effects (AC-PUR-09; no idempotency or identity without them)", async (_, data, fields) => {
    const contact = await buyer();
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const res = await send(purchase(data));
    expect(res).toEqual({ http: 400, body: { status: "invalid_payload", fields } });
    expect(await counts()).toMatchObject({ events: 0, sales: 0, attributions: 0, failures: 1 });
  });

  it("two concurrent purchases of one contact with a single eligible opportunity: one attribution, one unattributed sale (AC-PUR-10)", async () => {
    const contact = await buyer();
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const results = await Promise.all([send(purchase()), send(purchase({ sale_id: `syn-${run}-v2` }))]);
    expect(results.every((r) => r.http === 200 && r.body.status === "processed")).toBe(true);
    expect(results.map((r) => r.body.attribution).sort()).toEqual(["none", "won"]);
    expect(await counts()).toMatchObject({ sales: 2, attributions: 1, failures: 0 });
  });

  it("a confirmation without an effective date is pending_review, unattributed; the event keeps confirmed (AC-PUR-11, Sprint 014)", async () => {
    const contact = await buyer();
    const o = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const res = await send(purchase({ occurred_at: undefined }));
    expect(res.body).toMatchObject({ status: "needs_review", attribution: "pending_review", opportunity: null });
    expect((await opp(o)).stage).toBe("nueva");
    const [sale] = await t.sql`select status, amount, currency, occurred_at, received_at from sales`;
    expect(sale).toMatchObject({ status: "pending_review", amount: "1500.50", currency: "MXN", occurred_at: null });
    expect(sale.received_at).not.toBeNull();
    const [ev] = await t.sql`select idempotency_key, status, review_reason, payload_minimized->>'status' as origin from integration_events`;
    expect(ev).toEqual({ idempotency_key: `purchase:syn-${run}-v1:confirmed`, status: "needs_review", review_reason: "missing_occurred_at", origin: "confirmed" });
    expect(await counts()).toMatchObject({ attributions: 0 });
  });

  it("an unknown account creates a contact for the buyer and leaves the sale unattributed", async () => {
    const res = await send(purchase());
    expect(res.body).toMatchObject({ status: "processed", attribution: "none" });
    const [c] = await t.sql`select external_account_id, display_name from contacts`;
    expect(c).toEqual({ external_account_id: ACCOUNT, display_name: "compra@example.test" });
  });

  it("an invalid credential is rejected with 401 and no effects; minimization keeps values out of events and logs", async () => {
    expect((await send(purchase(), { token: "x".repeat(64) })).http).toBe(401);
    expect(await counts()).toMatchObject({ events: 0, sales: 0, failures: 0 });
    await send(purchase());
    const [ev] = await t.sql`select payload_minimized::text as payload from integration_events`;
    for (const value of ["compra@example.test", "1500", "recarga"]) {
      expect(ev.payload).not.toContain(value);
      expect(logs.join("\n")).not.toContain(value);
    }
  });
});

// Sprint 014 A1.2: the backend classifies the sale (D-014-03/14), repairs a missing date on the same sale and event
// (D-014-12), never reactivates a rejected sale (D-014-18) and acknowledges sandbox and success=false without
// commercial effects (D-014-10/11/16/17). Admin resolutions run as crm_app_test through the review domain.
describe("Sprint 014: classification, repair and no-op deliveries", () => {
  const admin = async () => {
    const id = randomUUID();
    await t.sql`insert into users (id, email, role, active) values (${id}, ${`admin-${id.slice(0, 6)}@example.test`}, 'admin', true)`;
    return id;
  };
  const sale = async () => (await t.sql`select id, status, amount, currency, occurred_at, reviewed_by from sales`)[0];
  const events = () => t.sql`select idempotency_key as key, status, review_reason as reason from integration_events order by received_at, id`;

  it.each([
    ["without amount", { amount: undefined, currency: undefined }, "missing_amount", { amount: null, currency: null }],
    ["in another currency", { currency: "usd" }, "unsupported_currency", { amount: "1500.50", currency: "USD" }],
    ["without date", { occurred_at: undefined }, "missing_occurred_at", { amount: "1500.50", currency: "MXN" }],
  ])("a confirmation %s is pending_review, needs_review and never attributed nor relabelled", async (_, data, reason, stored) => {
    const contact = await buyer();
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const res = await send(purchase(data));
    expect(res).toMatchObject({ http: 200, body: { status: "needs_review", attribution: "pending_review", opportunity: null } });
    expect(await sale()).toMatchObject({ status: "pending_review", ...stored });
    expect(await events()).toEqual([{ key: `purchase:syn-${run}-v1:confirmed`, status: "needs_review", reason }]);
    expect(await counts()).toMatchObject({ attributions: 0 });
  });

  it("without currency the backend assigns MXN; an explicit mxn is normalized; both confirm and attribute", async () => {
    const contact = await buyer();
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    expect((await send(purchase({ currency: undefined }))).body).toMatchObject({ status: "processed", attribution: "won" });
    expect((await send(purchase({ sale_id: `syn-${run}-v2`, currency: " mxn " }))).body).toMatchObject({ status: "processed", attribution: "won" });
    const rows = await t.sql`select status, currency from sales order by external_sale_id`;
    expect(rows).toEqual([
      { status: "confirmed", currency: "MXN" },
      { status: "confirmed", currency: "MXN" },
    ]);
  });

  it.each([
    ["with date", {}],
    ["without date", { occurred_at: undefined }],
  ])("a suspicious or manual-review purchase %s is pending_review, processed, unattributed (D-014-03)", async (_, data) => {
    const contact = await buyer();
    const o = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const res = await send(purchase({ status: "pending_review", ...data }));
    expect(res.body).toMatchObject({ status: "processed", attribution: "pending_review", opportunity: null });
    expect((await sale()).status).toBe("pending_review");
    expect((await opp(o)).stage).toBe("nueva");
    expect(await counts()).toMatchObject({ attributions: 0 });
  });

  it("a confirmation without date is repaired by a later delivery with the date: same sale, same event, attributed once (D-014-12)", async () => {
    const contact = await buyer();
    const o = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const first = await send(purchase({ occurred_at: undefined }));
    const repaired = await Promise.all(Array.from({ length: 4 }, () => send(purchase())));
    expect(repaired.filter((r) => r.body.status === "processed")).toHaveLength(1);
    const winner = repaired.find((r) => r.body.status === "processed")!;
    expect(winner.body).toMatchObject({ event: first.body.event, sale: first.body.sale, attribution: "won", opportunity: o });
    for (const r of repaired.filter((x) => x !== winner)) expect(r.body).toEqual({ ...winner.body, status: "duplicate" });
    expect(await sale()).toMatchObject({ status: "confirmed", amount: "1500.50", currency: "MXN" });
    expect(new Date((await sale()).occurred_at).toISOString()).toBe("2026-11-05T18:00:00.000Z");
    expect(await events()).toEqual([{ key: `purchase:syn-${run}-v1:confirmed`, status: "processed", reason: null }]);
    const [ev] = await t.sql`select payload_minimized->'repaired'->>'from' as repaired from integration_events`;
    expect(ev.repaired).toBe("missing_occurred_at");
    expect((await opp(o)).stage).toBe("ganada");
    expect(await counts()).toMatchObject({ sales: 1, attributions: 1, events: 1 });
    expect((await send(purchase())).body).toEqual({ ...winner.body, status: "duplicate" });
  });

  it("a delivery with the date but another amount does not repair: needs_review and nothing overwritten", async () => {
    await buyer();
    await send(purchase({ occurred_at: undefined }));
    expect((await send(purchase({ amount: "99.00" }))).body).toMatchObject({ status: "needs_review", attribution: "pending_review" });
    expect(await sale()).toMatchObject({ status: "pending_review", amount: "1500.50", occurred_at: null });
    expect(await counts()).toMatchObject({ attributions: 0, events: 1 });
  });

  it("a delivery without date of a sale pending for its date is a plain duplicate", async () => {
    await buyer();
    const first = await send(purchase({ occurred_at: undefined }));
    expect((await send(purchase({ occurred_at: undefined }))).body).toEqual({ ...first.body, status: "duplicate" });
    expect(await counts()).toMatchObject({ events: 1, sales: 1 });
  });

  it("a rejected sale is never reactivated: neither by a new confirmation nor by a date repair (D-014-18, AC-014-24)", async () => {
    const contact = await buyer();
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const reviewer = await admin();
    const pending = await send(purchase({ status: "pending_review" }));
    expect(await rejectPendingSale(app, reviewer, pending.body.sale as string, "[syn] Pago no reconocido")).toEqual({ ok: true, contact });
    const late = await send(purchase());
    expect(late.body).toMatchObject({ status: "needs_review", sale: pending.body.sale, attribution: "none", opportunity: null });
    expect((await send(purchase())).body).toMatchObject({ status: "duplicate", attribution: "none" });
    expect((await sale()).status).toBe("rejected");
    expect((await events()).map((e) => e.reason)).toEqual([null, "sale_rejected"]);
    expect(await counts()).toMatchObject({ attributions: 0, sales: 1 });

    // A confirmation without date, rejected by an admin, then resent with the date: no repair.
    await send(purchase({ sale_id: `syn-${run}-v2`, occurred_at: undefined }));
    const [v2] = await t.sql`select id from sales where external_sale_id = ${`syn-${run}-v2`}`;
    expect((await rejectPendingSale(app, reviewer, v2.id, "[syn] Duplicada en origen")).ok).toBe(true);
    expect((await send(purchase({ sale_id: `syn-${run}-v2` }))).body).toMatchObject({ status: "duplicate", attribution: "none" });
    const [after] = await t.sql`select status, occurred_at from sales where id = ${v2.id}`;
    expect(after).toEqual({ status: "rejected", occurred_at: null });
    expect(await counts()).toMatchObject({ attributions: 0 });
  });

  it("a sale confirmed by an admin: the source's confirmation is a duplicate, another amount needs review, a preliminary never degrades", async () => {
    const contact = await buyer();
    const o = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const reviewer = await admin();
    const pending = await send(purchase({ status: "pending_review" }));
    expect(await confirmPendingSale(app, reviewer, pending.body.sale as string, {})).toMatchObject({ ok: true, attribution: "won", opportunity: o });
    expect((await send(purchase())).body).toEqual({ status: "duplicate", event: pending.body.event, contact, sale: pending.body.sale, opportunity: o, attribution: "won" });
    expect(await counts()).toMatchObject({ events: 1 });
    expect((await send(purchase({ amount: "1.00" }))).body).toMatchObject({ status: "needs_review", attribution: "won", opportunity: o });
    expect((await send(purchase({ status: "pending_review" }))).body).toMatchObject({ status: "duplicate", attribution: "won" });
    expect(await sale()).toMatchObject({ status: "confirmed", amount: "1500.50", reviewed_by: reviewer });
    expect((await events()).map((e) => e.reason)).toEqual([null, "amount_mismatch"]);
    expect(await counts()).toMatchObject({ attributions: 1, sales: 1 });
  });

  it("sandbox is ignored before identity: no contact, sale, event or failure, however often it arrives (D-014-10/16)", async () => {
    for (let i = 0; i < 3; i++) {
      expect(await send(purchase({ sandbox: true, external_account_id: `syn-${run}-desconocida` }))).toEqual({ http: 200, body: { status: "ignored", reason: "sandbox" } });
    }
    expect(await counts()).toMatchObject({ contacts: 0, sales: 0, events: 0, attributions: 0, failures: 0 });
  });

  it("success=false is a commercial no-op acknowledged once; a later successful delivery of the sale is processed (D-014-11)", async () => {
    const contact = await buyer();
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    for (let i = 0; i < 3; i++) expect((await send(purchase({ success: false, external_account_id: `syn-${run}-otra` }))).body).toEqual({ status: "ignored", reason: "unsuccessful" });
    expect(await counts()).toMatchObject({ contacts: 1, sales: 0, attributions: 0, events: 1 });
    const [ev] = await t.sql`select idempotency_key, status, contact_id, sale_id, payload_minimized from integration_events`;
    expect(ev).toEqual({ idempotency_key: `purchase:syn-${run}-v1:unsuccessful`, status: "processed", contact_id: null, sale_id: null, payload_minimized: { sale_id: `syn-${run}-v1`, status: "confirmed", success: false, is_autocharge: false } });
    expect((await send(purchase({ success: true }))).body).toMatchObject({ status: "processed", attribution: "won" });
  });

  it("success absent keeps the legacy behaviour; success=true is the same", async () => {
    const contact = await buyer();
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    expect((await send(purchase())).body).toMatchObject({ status: "processed", attribution: "won" });
    expect((await send(purchase({ sale_id: `syn-${run}-v2`, success: true }))).body).toMatchObject({ status: "processed", attribution: "won" });
  });

  it("autocharge: a successful one is a normal attributed sale of type autocharge; a failed or held one is not (C-5, AC-014-30)", async () => {
    const contact = await buyer();
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const ok = await send(purchase({ is_autocharge: true, success: true }));
    expect(ok.body).toMatchObject({ status: "processed", attribution: "won" });
    expect((await send(purchase({ is_autocharge: true, success: true }))).body).toEqual({ ...ok.body, status: "duplicate" });
    expect((await send(purchase({ sale_id: `syn-${run}-v2`, is_autocharge: true, success: false }))).body).toEqual({ status: "ignored", reason: "unsuccessful" });
    expect((await send(purchase({ sale_id: `syn-${run}-v3`, is_autocharge: true, status: "pending_review" }))).body).toMatchObject({ attribution: "pending_review" });
    const rows = await t.sql`select external_sale_id as id, status, is_autocharge from sales order by external_sale_id`;
    expect(rows).toEqual([
      { id: `syn-${run}-v1`, status: "confirmed", is_autocharge: true },
      { id: `syn-${run}-v3`, status: "pending_review", is_autocharge: true },
    ]);
    expect(await counts()).toMatchObject({ attributions: 1 });
  });
});
