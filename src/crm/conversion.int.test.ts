// Sprint 009 (sprint-009.md §4): the purchase and conversion as the screens read them — the attributed purchase of an
// opportunity, the signup and sales of a contact and the latest ganada under the pipeline — against PostgreSQL with the
// domain running as crm_app_test (RLS). Sales are created through the purchase receiver. Synthetic data only.
import { randomUUID } from "node:crypto";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/db/client";
import { appTestUrl } from "../../test/app-test-role";
import { openTestDb } from "../../test/db";
import { jsonClient, makeContact, makeOpportunity, WEBHOOK_SECRET } from "../../test/webhook-fixtures";
import { getContact } from "./contacts";
import { getOpportunity, recentWon } from "./opportunities";

const run = randomUUID().slice(0, 8);
const ACCOUNT = `syn-${run}-cuenta`;
const viewer = `viewer-${run}`;
const t = openTestDb();
const appClient = postgres(appTestUrl(process.env.TEST_DATABASE_URL!), { max: 2, onnotice: () => {} });
const app = drizzle(appClient) as unknown as Db;
let send: ReturnType<typeof jsonClient>;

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
  await t.sql`insert into users (id, email, name, active) values (${viewer}, 'viewer@example.test', '[syn] Viewer', true)`;
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

const purchase = (data: Record<string, unknown> = {}) => ({
  schema_version: "1",
  event_type: "purchase",
  source: "n8n",
  data: { sale_id: `syn-${run}-v1`, status: "confirmed", occurred_at: "2026-11-05T18:00:00Z", amount: "1500.5", currency: "MXN", external_account_id: ACCOUNT, ...data },
});
const buyer = () => makeContact(t.sql, { externalAccountId: ACCOUNT, email: "compra@example.test", signedUpAt: "2026-11-01T12:00:00Z" });

describe("conversion visible (Sprint 009)", () => {
  it("an opportunity without purchase has none; after a repeated purchase it shows exactly one (AC-PUR-01, 02)", async () => {
    const contact = await buyer();
    const o = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-02T00:00:00Z" });
    expect(await getOpportunity(app, o)).toMatchObject({ purchase: null, hasPurchase: false });
    for (let i = 0; i < 3; i++) expect((await send(purchase())).http).toBe(200);
    const after = await getOpportunity(app, o);
    expect(after).toMatchObject({ stage: "ganada", hasPurchase: true, purchase: { externalSaleId: `syn-${run}-v1`, amount: "1500.50", currency: "MXN" } });
    expect(after?.purchase?.occurredAt?.toISOString()).toBe("2026-11-05T18:00:00.000Z");
  });

  it("a perdida keeps its stage and shows the purchase (AC-PUR-06)", async () => {
    const contact = await buyer();
    const o = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-02T00:00:00Z", stage: "perdida" });
    await send(purchase());
    expect(await getOpportunity(app, o)).toMatchObject({ stage: "perdida", hasPurchase: true, purchase: { amount: "1500.50" } });
  });

  it("the contact lists its signup and every sale: attributed, without attribution and pending review (AC-PUR-07, 11)", async () => {
    const contact = await buyer();
    const o = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-02T00:00:00Z", title: "[syn] Plan anual" });
    await send(purchase());
    await send(purchase({ sale_id: `syn-${run}-v2`, occurred_at: "2026-11-06T18:00:00Z", amount: "200" }));
    await send(purchase({ sale_id: `syn-${run}-v3`, status: "pending_review", occurred_at: undefined, amount: undefined, currency: undefined }));
    const c = await getContact(app, contact);
    expect(c).toMatchObject({ externalAccountId: ACCOUNT });
    expect(c?.signedUpAt?.toISOString()).toBe("2026-11-01T12:00:00.000Z");
    expect(c?.sales.map((s) => [s.externalSaleId, s.status, s.amount, s.opportunityId, s.opportunityTitle])).toEqual([
      [`syn-${run}-v3`, "pending_review", null, null, null],
      [`syn-${run}-v2`, "confirmed", "200.00", null, null],
      [`syn-${run}-v1`, "confirmed", "1500.50", o, "[syn] Plan anual"],
    ]);
  });

  it("recent ganada: newest won first with its purchase, owner filter applied, open ones excluded (D-009-4)", async () => {
    const a = await buyer();
    const older = await makeOpportunity(t.sql, a, { createdAt: "2026-11-02T00:00:00Z", title: "[syn] Antigua" });
    await send(purchase({ occurred_at: "2026-11-04T18:00:00Z" }));
    const b = await makeContact(t.sql, { externalAccountId: `${ACCOUNT}-b` });
    const newer = await makeOpportunity(t.sql, b, { createdAt: "2026-11-02T00:00:00Z", title: "[syn] Reciente" });
    // Without currency: the backend assigns MXN (D-014-14); another currency would stay pending_review.
    await send(purchase({ sale_id: `syn-${run}-b1`, external_account_id: `${ACCOUNT}-b`, amount: "99.9", currency: undefined }));
    await makeOpportunity(t.sql, b, { createdAt: "2026-11-07T00:00:00Z", title: "[syn] Abierta" });
    await t.sql`update opportunities set owner_user_id = ${viewer} where id = ${older}`;

    const all = await recentWon(app, { kind: "all" }, viewer);
    expect(all.map((w) => [w.id, w.amount, w.currency])).toEqual([
      [newer, "99.90", "MXN"],
      [older, "1500.50", "MXN"],
    ]);
    expect((await recentWon(app, { kind: "me" }, viewer)).map((w) => w.id)).toEqual([older]);
    expect((await recentWon(app, { kind: "all" }, viewer, 1)).map((w) => w.id)).toEqual([newer]);
  });
});
