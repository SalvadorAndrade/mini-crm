// POST /api/webhooks/signup end to end against PostgreSQL, the domain running as crm_app_test with RLS (D-004-12):
// AC-SGN-01/02 and the 7 synthetic cases of contratos §2. Synthetic data only.
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { appTestUrl } from "../../test/app-test-role";
import { openTestDb } from "../../test/db";
import { jsonClient, makeContact, makeOpportunity, WEBHOOK_SECRET } from "../../test/webhook-fixtures";

const run = randomUUID().slice(0, 8);
const t = openTestDb();
let send: ReturnType<typeof jsonClient>;
let logs: string[] = [];

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", appTestUrl(process.env.TEST_DATABASE_URL!));
  vi.stubEnv("CRM_WEBHOOK_SECRET_SIGNUP", WEBHOOK_SECRET);
  const { POST } = await import("@/app/api/webhooks/signup/route");
  send = jsonClient(POST, "/api/webhooks/signup");
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await t.close();
});
beforeEach(async () => {
  await t.reset();
  logs = [];
  for (const level of ["info", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void logs.push(args.join(" ")));
  }
});
afterEach(() => vi.restoreAllMocks());

function signup(data: Record<string, unknown> = {}) {
  return {
    schema_version: "1",
    event_type: "signup",
    occurred_at: "2026-11-06T12:00:00Z",
    source: "n8n",
    data: { external_account_id: `syn-${run}-1`, signed_up_at: "2026-11-05T10:00:00-06:00", name: "[syn] Ana Alta", email: "ana@example.test", phone: "+15550100", company: "[syn] Empresa", utm_source: "x", ip: "203.0.113.9", ...data },
  };
}
const counts = async () =>
  (
    await t.sql`select (select count(*)::int from integration_events) as events, (select count(*)::int from contacts) as contacts,
      (select count(*)::int from opportunities) as opportunities, (select count(*)::int from integration_failures) as failures`
  )[0];

describe("POST /api/webhooks/signup", () => {
  it("an existing contact found by email gets the account, the date and a system activity on its open opportunities (AC-SGN-01)", async () => {
    const contact = await makeContact(t.sql, { email: "ana@example.test" });
    const open = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
    const lost = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z", stage: "perdida" });
    const res = await send(signup());
    expect(res).toMatchObject({ http: 200, body: { status: "processed", contact } });
    const [c] = await t.sql`select external_account_id, signed_up_at, display_name from contacts where id = ${contact}`;
    expect(c).toMatchObject({ external_account_id: `syn-${run}-1`, display_name: "[syn] Contacto" });
    expect(new Date(c.signed_up_at).toISOString()).toBe("2026-11-05T16:00:00.000Z");
    const acts = await t.sql`select opportunity_id, type from activities where type = 'signed_up'`;
    expect(acts).toEqual([{ opportunity_id: open, type: "signed_up" }]);
    expect(acts.some((a) => a.opportunity_id === lost)).toBe(false);
    expect(await counts()).toMatchObject({ events: 1, contacts: 1, opportunities: 2 });
  });

  it("a new account creates a registered contact with its identifiers and no opportunity", async () => {
    const res = await send(signup());
    expect(res.body.status).toBe("processed");
    const [c] = await t.sql`select display_name, company, external_account_id from contacts where id = ${res.body.contact as string}`;
    expect(c).toEqual({ display_name: "[syn] Ana Alta", company: "[syn] Empresa", external_account_id: `syn-${run}-1` });
    const ids = await t.sql`select type, value_normalized, source from contact_identifiers order by type`;
    expect(ids).toEqual([
      { type: "email", value_normalized: "ana@example.test", source: "signup" },
      { type: "phone", value_normalized: "+15550100", source: "signup" },
    ]);
    expect(await counts()).toMatchObject({ events: 1, contacts: 1, opportunities: 0 });
  });

  it("the same signup three times changes nothing and answers duplicate with the same ids (AC-SGN-02)", async () => {
    const first = await send(signup());
    const again = [await send(signup({ signed_up_at: "2026-11-01T00:00:00Z" })), await send(signup())];
    for (const r of again) expect(r).toEqual({ http: 200, body: { ...first.body, status: "duplicate" } });
    const [c] = await t.sql`select signed_up_at from contacts`;
    expect(new Date(c.signed_up_at).toISOString()).toBe("2026-11-05T16:00:00.000Z");
    expect(await counts()).toMatchObject({ events: 1, contacts: 1 });
  });

  it("concurrent deliveries have one effect and no exposed errors", async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => send(signup())));
    expect(results.every((r) => r.http === 200)).toBe(true);
    expect(results.filter((r) => r.body.status === "processed")).toHaveLength(1);
    expect(new Set(results.map((r) => r.body.contact)).size).toBe(1);
    expect(await counts()).toMatchObject({ events: 1, contacts: 1, failures: 0 });
  });

  it("email and phone of different contacts: needs_review, the email's contact, nothing reassigned (AC-CON-03)", async () => {
    const byEmail = await makeContact(t.sql, { email: "ana@example.test" });
    await makeContact(t.sql, { phone: "+15550100" });
    const res = await send(signup());
    expect(res.body).toMatchObject({ status: "needs_review", contact: byEmail });
    const [c] = await t.sql`select external_account_id, signed_up_at from contacts where id = ${byEmail}`;
    expect(c).toEqual({ external_account_id: null, signed_up_at: null });
    const [ev] = await t.sql`select status, review_reason from integration_events`;
    expect(ev).toEqual({ status: "needs_review", review_reason: "identity_conflict" });
  });

  it("a contact found by email that belongs to another account is a conflict, not a reassignment", async () => {
    const other = await makeContact(t.sql, { email: "ana@example.test", externalAccountId: `syn-${run}-otra` });
    const res = await send(signup());
    expect(res.body).toMatchObject({ status: "needs_review", contact: other });
    const [c] = await t.sql`select external_account_id from contacts where id = ${other}`;
    expect(c.external_account_id).toBe(`syn-${run}-otra`);
  });

  it("keeps the earliest signup date of a contact that already had one", async () => {
    await makeContact(t.sql, { externalAccountId: `syn-${run}-1`, signedUpAt: "2026-10-01T00:00:00Z" });
    await send(signup());
    const [c] = await t.sql`select signed_up_at from contacts`;
    expect(new Date(c.signed_up_at).toISOString()).toBe("2026-10-01T00:00:00.000Z");
  });

  it("without external_account_id or signed_up_at: 400 naming the fields, no effects", async () => {
    const res = await send(signup({ external_account_id: undefined, signed_up_at: "ayer" }));
    expect(res).toEqual({ http: 400, body: { status: "invalid_payload", fields: ["data.external_account_id", "data.signed_up_at"] } });
    expect(await counts()).toMatchObject({ events: 0, contacts: 0, failures: 1 });
  });

  it("an invalid credential is rejected with 401 and no effects at all", async () => {
    expect((await send(signup(), { token: "x".repeat(64) })).http).toBe(401);
    expect((await send(signup(), { token: null })).http).toBe(401);
    expect(await counts()).toMatchObject({ events: 0, contacts: 0, failures: 0 });
  });

  it("minimizes: no personal values or discarded fields in the event, responses or logs", async () => {
    const res = await send(signup());
    const [ev] = await t.sql`select payload_minimized::text as payload from integration_events`;
    for (const value of ["Ana Alta", "ana@example.test", "5550100", "Empresa", "203.0.113.9", "utm"]) {
      expect(ev.payload).not.toContain(value);
      expect(JSON.stringify(res.body)).not.toContain(value);
      expect(logs.join("\n")).not.toContain(value);
    }
  });
});
