// Admin review of pending purchases (Sprint 014, D-014-08/09/13/14/15) against PostgreSQL as crm_app_test with RLS:
// confirmation with and without captured data and evidence, rejection with a mandatory reason, permissions re-checked in
// the transaction, races between admins, one terminal resolution, the server actions (actor and time never from the
// client), the constraints of migration 0007 and the dashboard counting only confirmed sales. Synthetic data only.
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { appTestUrl } from "../../test/app-test-role";
import { openAppTestDb } from "../../test/db";
import { jsonClient, makeContact, makeOpportunity, WEBHOOK_SECRET } from "../../test/webhook-fixtures";
import { getDashboard } from "./dashboard";
import { pendingSales, recentlyResolved } from "./purchase-review";
import { confirmPendingSale, rejectPendingSale } from "./sale-review";

const auth = vi.hoisted(() => ({ admin: null as null | { id: string; role: "admin" | "user" }, revalidated: [] as string[] }));
vi.mock("@/auth/guards", () => ({
  requireAdmin: async () => {
    if (!auth.admin || auth.admin.role !== "admin") throw new Error("NEXT_HTTP_ERROR_FALLBACK;403");
    return { id: auth.admin.id, name: null, email: "x@example.test", role: "admin" };
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: (p: string) => void auth.revalidated.push(p) }));

const t = openAppTestDb();
const run = randomUUID().slice(0, 8);
const ACCOUNT = `syn-${run}-cuenta`;
let send: ReturnType<typeof jsonClient>;

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", appTestUrl(process.env.TEST_DATABASE_URL!));
  vi.stubEnv("CRM_WEBHOOK_SECRET_PURCHASE", WEBHOOK_SECRET);
  const { POST } = await import("@/app/api/webhooks/purchase/route");
  send = jsonClient(POST, "/api/webhooks/purchase");
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await t.close();
});
beforeEach(async () => {
  await t.reset();
  auth.admin = null;
  auth.revalidated = [];
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

async function user(role: "admin" | "user", active = true) {
  const id = randomUUID();
  await t.sql`insert into users (id, email, role, active) values (${id}, ${`${role}-${id.slice(0, 6)}@example.test`}, ${role}, ${active})`;
  return id;
}
const purchase = (data: Record<string, unknown> = {}) => ({
  schema_version: "1",
  event_type: "purchase",
  source: "n8n",
  data: { sale_id: `syn-${run}-v1`, status: "confirmed", occurred_at: "2026-11-05T18:00:00Z", amount: "1500.5", external_account_id: ACCOUNT, ...data },
});
/** A buyer with an earlier open opportunity and a pending sale delivered by the webhook. */
async function pendingSale(data: Record<string, unknown> = {}) {
  const contact = await makeContact(t.sql, { externalAccountId: ACCOUNT });
  const opportunity = await makeOpportunity(t.sql, contact, { createdAt: "2026-11-01T00:00:00Z" });
  const res = await send(purchase(data));
  return { contact, opportunity, sale: res.body.sale as string };
}
const saleRow = async (id: string) => (await t.sql`select status, amount, currency, occurred_at, reviewed_by, reviewed_at, review_note from sales where id = ${id}`)[0];
const counts = async () =>
  (await t.sql`select (select count(*)::int from attributions) as attributions, (select count(*)::int from activities) as activities,
    (select count(*)::int from sales where status = 'confirmed') as confirmed`)[0];

describe("confirmPendingSale", () => {
  it("a sale without date: the admin captures it with evidence; same sale, MXN, attribution and audit from the server (D-014-13)", async () => {
    const admin = await user("admin");
    const { sale, opportunity, contact } = await pendingSale({ occurred_at: undefined });
    const before = Date.now();
    const result = await confirmPendingSale(t.app, admin, sale, { occurredAt: "2026-11-05T12:00:00-06:00", note: "[syn] Comprobante de pago 4411" });
    expect(result).toEqual({ ok: true, contact, opportunity, attribution: "won" });
    const row = await saleRow(sale);
    expect(row).toMatchObject({ status: "confirmed", amount: "1500.50", currency: "MXN", reviewed_by: admin, review_note: "[syn] Comprobante de pago 4411" });
    expect(new Date(row.occurred_at).toISOString()).toBe("2026-11-05T18:00:00.000Z");
    expect(new Date(row.reviewed_at).getTime()).toBeGreaterThanOrEqual(before - 1000);
    const acts = await t.sql`select type, created_by, metadata->>'source' as source from activities where opportunity_id = ${opportunity} order by type::text`;
    expect(acts).toEqual([
      { type: "purchase_attributed", created_by: admin, source: "review" },
      { type: "stage_changed", created_by: admin, source: null },
    ]);
  });

  it("a captured value without evidence, a missing date or a future date is invalid and changes nothing", async () => {
    const admin = await user("admin");
    const { sale } = await pendingSale({ occurred_at: undefined });
    expect(await confirmPendingSale(t.app, admin, sale, { occurredAt: "2026-11-05T18:00:00Z" })).toEqual({ ok: false, kind: "invalid", fields: ["note"] });
    expect(await confirmPendingSale(t.app, admin, sale, { occurredAt: "2026-11-05T18:00:00Z", note: "   " })).toEqual({ ok: false, kind: "invalid", fields: ["note"] });
    expect(await confirmPendingSale(t.app, admin, sale, { note: "[syn] sin fecha" })).toEqual({ ok: false, kind: "invalid", fields: ["occurred_at"] });
    expect(await confirmPendingSale(t.app, admin, sale, { occurredAt: "2099-01-01T00:00:00Z", note: "[syn] x" }, new Date("2026-11-13T00:00:00Z"))).toEqual({ ok: false, kind: "invalid", fields: ["occurred_at"] });
    expect(await confirmPendingSale(t.app, admin, sale, { occurredAt: "2026-11-05", amount: "1,5", note: "[syn] x" })).toEqual({ ok: false, kind: "invalid", fields: ["amount", "occurred_at"] });
    expect(await saleRow(sale)).toMatchObject({ status: "pending_review", occurred_at: null, reviewed_by: null });
    expect(await counts()).toMatchObject({ attributions: 0, activities: 0 });
  });

  it("an impossible calendar date is rejected, never normalized into another day; a real leap day is accepted", async () => {
    const admin = await user("admin");
    const { sale } = await pendingSale({ occurred_at: undefined });
    for (const occurredAt of ["2026-02-29T12:00:00Z", "2026-02-30T12:00:00Z", "2026-02-31T12:00:00Z", "2026-04-31T12:00:00-06:00", "2026-13-01T12:00:00Z", "2026-11-05T24:00:00Z"]) {
      expect(await confirmPendingSale(t.app, admin, sale, { occurredAt, note: "[syn] Comprobante" })).toEqual({ ok: false, kind: "invalid", fields: ["occurred_at"] });
    }
    expect(await saleRow(sale)).toMatchObject({ status: "pending_review", occurred_at: null });
    expect(await confirmPendingSale(t.app, admin, sale, { occurredAt: "2024-02-29T12:00:00-06:00", note: "[syn] Comprobante" })).toMatchObject({ ok: true, attribution: "none" });
    expect(new Date((await saleRow(sale)).occurred_at).toISOString()).toBe("2024-02-29T18:00:00.000Z");
  });

  it("a complete suspicious sale is confirmed as it came, without capture or evidence", async () => {
    const admin = await user("admin");
    const { sale } = await pendingSale({ status: "pending_review" });
    expect(await confirmPendingSale(t.app, admin, sale, {})).toMatchObject({ ok: true, attribution: "won" });
    expect(await saleRow(sale)).toMatchObject({ status: "confirmed", amount: "1500.50", currency: "MXN", reviewed_by: admin, review_note: null });
  });

  it("an amount in another currency is never relabelled as MXN: the admin must capture the MXN amount with evidence", async () => {
    const admin = await user("admin");
    const { sale } = await pendingSale({ currency: "USD" });
    expect(await confirmPendingSale(t.app, admin, sale, {})).toEqual({ ok: false, kind: "invalid", fields: ["amount"] });
    expect(await confirmPendingSale(t.app, admin, sale, { amount: "27000", note: "[syn] Conciliación bancaria en MXN" })).toMatchObject({ ok: true });
    expect(await saleRow(sale)).toMatchObject({ status: "confirmed", amount: "27000.00", currency: "MXN" });
  });

  it("a sale without amount: confirmed only with the captured amount and evidence", async () => {
    const admin = await user("admin");
    const { sale } = await pendingSale({ amount: undefined });
    expect(await confirmPendingSale(t.app, admin, sale, {})).toEqual({ ok: false, kind: "invalid", fields: ["amount"] });
    expect(await confirmPendingSale(t.app, admin, sale, { amount: "350.00", note: "[syn] Ticket del proveedor" })).toMatchObject({ ok: true });
    expect(await saleRow(sale)).toMatchObject({ amount: "350.00", currency: "MXN" });
  });

  it("a `user`, an inactive admin or an unknown actor cannot confirm or reject; nothing changes", async () => {
    const { sale } = await pendingSale({ status: "pending_review" });
    for (const actor of [await user("user"), await user("admin", false), randomUUID()]) {
      expect(await confirmPendingSale(t.app, actor, sale, {})).toEqual({ ok: false, kind: "forbidden" });
      expect(await rejectPendingSale(t.app, actor, sale, "[syn] motivo")).toEqual({ ok: false, kind: "forbidden" });
    }
    expect(await saleRow(sale)).toMatchObject({ status: "pending_review", reviewed_by: null });
  });

  it("an unknown or malformed sale id is not_found; a resolved sale is a conflict, without new effects", async () => {
    const admin = await user("admin");
    expect(await confirmPendingSale(t.app, admin, randomUUID(), {})).toEqual({ ok: false, kind: "not_found" });
    expect(await rejectPendingSale(t.app, admin, "no-es-uuid", "[syn] motivo")).toEqual({ ok: false, kind: "not_found" });
    const { sale } = await pendingSale({ status: "pending_review" });
    expect((await confirmPendingSale(t.app, admin, sale, {})).ok).toBe(true);
    const after = await counts();
    expect(await confirmPendingSale(t.app, admin, sale, {})).toEqual({ ok: false, kind: "conflict" });
    expect(await rejectPendingSale(t.app, admin, sale, "[syn] tarde")).toEqual({ ok: false, kind: "conflict" });
    expect(await counts()).toEqual(after);
    expect(after).toMatchObject({ attributions: 1, confirmed: 1 });
  });

  it("two admins resolving at once: exactly one wins, the other gets a conflict, one attribution at most (D-014-08)", async () => {
    const [a, b] = [await user("admin"), await user("admin")];
    for (let round = 0; round < 5; round++) {
      await t.reset();
      await t.sql`insert into users (id, email, role, active) values (${a}, 'a@example.test', 'admin', true), (${b}, 'b@example.test', 'admin', true)`;
      const { sale } = await pendingSale({ status: "pending_review" });
      const results = await Promise.all([confirmPendingSale(t.app, a, sale, {}), rejectPendingSale(t.app, b, sale, "[syn] fraude"), confirmPendingSale(t.app, b, sale, {})]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.filter((r) => !r.ok).every((r) => !r.ok && r.kind === "conflict")).toBe(true);
      const row = await saleRow(sale);
      expect(["confirmed", "rejected"]).toContain(row.status);
      expect((await counts()).attributions).toBe(row.status === "confirmed" ? 1 : 0);
    }
  });
});

describe("rejectPendingSale", () => {
  it("a reason is mandatory; the rejection is audited, never attributed nor counted (D-014-09)", async () => {
    const admin = await user("admin");
    const { sale, opportunity } = await pendingSale({ status: "pending_review" });
    for (const reason of [undefined, "", "   ", 42, "x".repeat(1001)]) {
      expect(await rejectPendingSale(t.app, admin, sale, reason)).toEqual({ ok: false, kind: "invalid", fields: ["reason"] });
    }
    expect((await rejectPendingSale(t.app, admin, sale, "  [syn] Contracargo del banco  ")).ok).toBe(true);
    const row = await saleRow(sale);
    expect(row).toMatchObject({ status: "rejected", reviewed_by: admin, review_note: "[syn] Contracargo del banco" });
    expect(row.reviewed_at).not.toBeNull();
    expect((await t.sql`select stage from opportunities where id = ${opportunity}`)[0].stage).toBe("nueva");
    expect(await counts()).toMatchObject({ attributions: 0, activities: 0, confirmed: 0 });
  });
});

describe("server actions", () => {
  const form = (fields: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(fields)) f.set(k, v);
    return f;
  };

  it("the reviewer and the time come from the session and the server, never from the form", async () => {
    const admin = await user("admin");
    const other = await user("admin");
    const { sale, contact } = await pendingSale({ occurred_at: undefined });
    auth.admin = { id: admin, role: "admin" };
    const { confirmSaleAction } = await import("@/app/app/admin/compras/actions");
    const state = await confirmSaleAction(
      {},
      form({ sale, occurred_at: "2026-11-05T18:00:00Z", note: "[syn] Comprobante", reviewed_by: other, reviewed_at: "2000-01-01T00:00:00Z" }),
    );
    expect(state).toMatchObject({ result: "confirmed" });
    const row = await saleRow(sale);
    expect(row.reviewed_by).toBe(admin);
    expect(new Date(row.reviewed_at).getFullYear()).toBeGreaterThan(2000);
    expect(auth.revalidated).toEqual(["/app", "/app/admin/compras", `/app/contactos/${contact}`]);
  });

  it("returns fixed result codes for invalid input and conflicts", async () => {
    const admin = await user("admin");
    const { sale } = await pendingSale({ status: "pending_review" });
    auth.admin = { id: admin, role: "admin" };
    const { rejectSaleAction, confirmSaleAction } = await import("@/app/app/admin/compras/actions");
    expect(await rejectSaleAction({}, form({ sale, reason: " " }))).toEqual({ result: "invalid", fields: ["reason"] });
    expect(await rejectSaleAction({}, form({ sale, reason: "[syn] Fraude" }))).toEqual({ result: "rejected" });
    expect(await confirmSaleAction({}, form({ sale }))).toEqual({ result: "conflict" });
  });

  it("a signed-in `user` is stopped by the guard (403) and nothing changes", async () => {
    const plain = await user("user");
    const { sale } = await pendingSale({ status: "pending_review" });
    auth.admin = { id: plain, role: "user" };
    const { confirmSaleAction, rejectSaleAction } = await import("@/app/app/admin/compras/actions");
    await expect(confirmSaleAction({}, form({ sale }))).rejects.toThrow("403");
    await expect(rejectSaleAction({}, form({ sale, reason: "[syn] x" }))).rejects.toThrow("403");
    expect(await saleRow(sale)).toMatchObject({ status: "pending_review", reviewed_by: null });
  });
});

describe("Compras por validar: read side", () => {
  it("lists pending sales oldest first with their reasons, and the latest resolutions with reviewer and note", async () => {
    const admin = await user("admin");
    const { sale: held } = await pendingSale({ status: "pending_review" }); // suspicious or manual review at the source
    await send(purchase({ sale_id: `syn-${run}-v2`, occurred_at: undefined }));
    await send(purchase({ sale_id: `syn-${run}-v3`, amount: undefined }));
    await send(purchase({ sale_id: `syn-${run}-v4`, currency: "USD" }));
    await send(purchase({ sale_id: `syn-${run}-v5`, status: "pending_review", occurred_at: undefined }));
    await send(purchase({ sale_id: `syn-${run}-v6` })); // confirmed: not listed
    const pending = await pendingSales(t.app);
    expect(pending.total).toBe(5);
    expect(pending.rows.map((r) => [r.externalSaleId.slice(-2), r.reasons])).toEqual([
      ["v1", ["source_review"]],
      ["v2", ["missing_occurred_at"]],
      ["v3", ["missing_amount"]],
      ["v4", ["unsupported_currency"]],
      ["v5", ["source_review", "missing_occurred_at"]],
    ]);
    expect(pending.rows[0]).toMatchObject({ contactName: expect.any(String), amount: "1500.50", category: null });

    expect(await recentlyResolved(t.app)).toEqual([]);
    expect(await rejectPendingSale(t.app, admin, held, "[syn] Pago no reconocido")).toMatchObject({ ok: true });
    const [row] = await recentlyResolved(t.app);
    expect(row).toMatchObject({ id: held, status: "rejected", note: "[syn] Pago no reconocido", reviewer: expect.stringContaining("@example.test") });
    expect((await pendingSales(t.app)).total).toBe(4);
  });

  it("the screen's datetime-local value is Mexico City time; the action confirms with it and reports the attribution", async () => {
    const admin = await user("admin");
    const { sale } = await pendingSale({ occurred_at: undefined });
    auth.admin = { id: admin, role: "admin" };
    const { confirmSaleAction } = await import("@/app/app/admin/compras/actions");
    const f = new FormData();
    for (const [k, v] of Object.entries({ sale, occurred_at: "2026-11-05T12:00", note: "[syn] Comprobante" })) f.set(k, v);
    expect(await confirmSaleAction({}, f)).toEqual({ result: "confirmed", attribution: "won" });
    expect(new Date((await saleRow(sale)).occurred_at).toISOString()).toBe("2026-11-05T18:00:00.000Z");
  });
});

describe("migration 0007 and indicators", () => {
  it("sale_status gains rejected; the review columns and their constraints guard one audited resolution", async () => {
    const values = await t.appSql`select enumlabel from pg_enum where enumtypid = 'sale_status'::regtype order by enumsortorder`;
    expect(values.map((v) => v.enumlabel)).toEqual(["pending_review", "confirmed", "rejected"]);
    const cols = await t.appSql`select column_name, data_type, is_nullable from information_schema.columns
      where table_schema = 'public' and table_name = 'sales' and column_name in ('reviewed_by', 'reviewed_at', 'review_note') order by column_name`;
    expect(cols.map((c) => [c.column_name, c.data_type, c.is_nullable])).toEqual([
      ["review_note", "text", "YES"],
      ["reviewed_at", "timestamp with time zone", "YES"],
      ["reviewed_by", "text", "YES"],
    ]);
    const admin = await user("admin");
    const contact = await makeContact(t.sql);
    const insert = (status: string, by: string | null, at: string | null, note: string | null) =>
      t.sql`insert into sales (contact_id, external_sale_id, status, reviewed_by, reviewed_at, review_note) values (${contact}, ${randomUUID()}, ${status}, ${by}, ${at}, ${note})`;
    await expect(insert("rejected", admin, "2026-11-13T00:00:00Z", null)).rejects.toThrow("sales_rejected_check");
    await expect(insert("rejected", null, null, "[syn] x")).rejects.toThrow("sales_rejected_check");
    await expect(insert("pending_review", admin, "2026-11-13T00:00:00Z", null)).rejects.toThrow("sales_review_check");
    await expect(insert("rejected", admin, null, "[syn] x")).rejects.toThrow("sales_review_check");
    await expect(insert("rejected", admin, "2026-11-13T00:00:00Z", " ")).rejects.toThrow("sales_review_note_check");
    await expect(insert("rejected", randomUUID(), "2026-11-13T00:00:00Z", "[syn] x")).rejects.toThrow("sales_reviewed_by_users_id_fk");
    await insert("rejected", admin, "2026-11-13T00:00:00Z", "[syn] x");
  });

  it("the dashboard counts confirmed sales only: pending_review and rejected never count (AC-014-13)", async () => {
    const admin = await user("admin");
    const { sale: kept } = await pendingSale({ status: "pending_review" });
    await send(purchase({ sale_id: `syn-${run}-v2`, status: "pending_review", amount: "70" }));
    const [v2] = await t.sql`select id from sales where external_sale_id = ${`syn-${run}-v2`}`;
    await send(purchase({ sale_id: `syn-${run}-v3`, occurred_at: undefined, amount: "20" }));
    const now = "2026-11-20T18:00:00.000000Z";
    expect((await getDashboard(t.app, "todo", now)).sales).toEqual([]);
    expect((await rejectPendingSale(t.app, admin, v2.id, "[syn] Rechazada")).ok).toBe(true);
    expect((await confirmPendingSale(t.app, admin, kept, {})).ok).toBe(true);
    const sales = (await getDashboard(t.app, "todo", now)).sales.map((s) => [s.class, s.currency, s.count, s.total]);
    expect(sales).toEqual([
      ["atribuida", "MXN", 1, "1500.50"],
      ["total", "MXN", 1, "1500.50"],
    ]);
  });
});
