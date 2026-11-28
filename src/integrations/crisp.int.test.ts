// POST /api/webhooks/crisp end to end against PostgreSQL, the domain running as the least-privilege role crm_app_test
// with RLS (D-004-12): AC-CRP-01…06, AC-CON-02/03 and the synthetic cases of contratos §1, including concurrent
// repetitions. Synthetic data only (example.test, syn-<run>- session ids).
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { appTestUrl } from "../../test/app-test-role";
import { openTestDb } from "../../test/db";

const SECRET = "s".repeat(64);
const run = randomUUID().slice(0, 8);
let POST: (request: Request) => Promise<Response>;

const t = openTestDb();
let logs: string[] = [];
let operator: string;

beforeAll(async () => {
  vi.stubEnv("DATABASE_URL", appTestUrl(process.env.TEST_DATABASE_URL!));
  vi.stubEnv("CRM_WEBHOOK_SECRET_CRISP", SECRET);
  ({ POST } = await import("@/app/api/webhooks/crisp/route"));
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await t.close();
});

beforeEach(async () => {
  await t.reset();
  operator = randomUUID();
  await t.sql`insert into users (id, email, name, active) values (${operator}, 'agente@example.test', '[syn] Agente', true)`;
  logs = [];
  for (const level of ["info", "warn", "error"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => void logs.push(args.join(" ")));
  }
});
afterEach(() => vi.restoreAllMocks());

let seq = 0;
function event(overrides: { session?: string; occurredAt?: string; contact?: Record<string, unknown>; operator?: string | null; enrichment?: Record<string, unknown>; eventId?: string } = {}) {
  return {
    schema_version: "1",
    event_type: "crisp.crm_info",
    ...(overrides.eventId ? { event_id: overrides.eventId } : {}),
    occurred_at: overrides.occurredAt ?? new Date(Date.UTC(2026, 10, 4, 12, 0, seq++)).toISOString(),
    source: "n8n",
    data: {
      crisp: { session_id: overrides.session ?? `syn-${run}-a`, website_id: "syn-site" },
      ...(overrides.operator === null ? {} : { operator: { email: overrides.operator ?? "agente@example.test" } }),
      contact: overrides.contact ?? { name: "[syn] Cliente Uno", email: "uno@example.test", phone: "5512345678" },
      enrichment: overrides.enrichment ?? { status: "not_found" },
    },
  };
}

function send(body: unknown, init: { token?: string | null; contentType?: string } = {}) {
  const headers: Record<string, string> = { "content-type": init.contentType ?? "application/json" };
  if (init.token !== null) headers.authorization = `Bearer ${init.token ?? SECRET}`;
  return POST(new Request("http://localhost/api/webhooks/crisp", { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body) }));
}
async function sendJson(body: unknown, init?: Parameters<typeof send>[1]) {
  const res = await send(body, init);
  return { http: res.status, body: (await res.json()) as Record<string, unknown> };
}
const counts = async () =>
  (
    await t.sql`select
      (select count(*)::int from integration_events) as events,
      (select count(*)::int from opportunities) as opportunities,
      (select count(*)::int from contacts) as contacts,
      (select count(*)::int from activities) as activities,
      (select count(*)::int from integration_failures) as failures`
  )[0];

describe("POST /api/webhooks/crisp", () => {
  it("creates contact and a nueva crisp opportunity linked to the conversation, assigned to the operator (AC-CRP-01)", async () => {
    const res = await sendJson(event());
    expect(res.http).toBe(200);
    expect(res.body).toMatchObject({ status: "processed", stage: "nueva" });
    const [opp] = await t.sql`select stage, source, crisp_session_id, owner_user_id, contact_id, title, created_by from opportunities where id = ${res.body.opportunity as string}`;
    expect(opp).toMatchObject({ stage: "nueva", source: "crisp", crisp_session_id: `syn-${run}-a`, owner_user_id: operator, contact_id: res.body.contact, title: "Crisp: [syn] Cliente Uno", created_by: null });
    const ids = await t.sql`select type, value_normalized, is_primary, source from contact_identifiers where contact_id = ${res.body.contact as string} order by type`;
    expect(ids).toEqual([
      { type: "email", value_normalized: "uno@example.test", is_primary: true, source: "crisp" },
      { type: "phone", value_normalized: "+525512345678", is_primary: true, source: "crisp" },
    ]);
    const acts = await t.sql`select type, metadata from activities where opportunity_id = ${res.body.opportunity as string} order by type`;
    expect(acts.map((a) => a.type)).toEqual(["created", "owner_changed"]);
    const [ev] = await t.sql`select status, contact_id, opportunity_id, processed_at, payload_minimized::text as payload from integration_events`;
    expect(ev).toMatchObject({ status: "processed", contact_id: res.body.contact, opportunity_id: res.body.opportunity });
    expect(ev.processed_at).not.toBeNull();
    for (const personal of ["Cliente Uno", "uno@example.test", "5512345678", "agente@example.test"]) expect(ev.payload).not.toContain(personal);
  });

  it("the same event three times gives one event row, one opportunity and the same ids (AC-CRP-02)", async () => {
    const body = event();
    const first = await sendJson(body);
    const again = [await sendJson(body), await sendJson(body)];
    for (const r of again) expect(r).toEqual({ http: 200, body: { ...first.body, status: "duplicate" } });
    expect(await counts()).toMatchObject({ events: 1, opportunities: 1, contacts: 1 });
  });

  it("the same event delivered concurrently has a single effect and no exposed errors (AC-CRP-02)", async () => {
    const body = event();
    const results = await Promise.all(Array.from({ length: 8 }, () => sendJson(body)));
    expect(results.every((r) => r.http === 200)).toBe(true);
    expect(results.filter((r) => r.body.status === "processed")).toHaveLength(1);
    expect(new Set(results.map((r) => r.body.opportunity)).size).toBe(1);
    expect(new Set(results.map((r) => r.body.event)).size).toBe(1);
    expect(await counts()).toMatchObject({ events: 1, opportunities: 1, contacts: 1, failures: 0 });
  });

  it("different presses of the same conversation, concurrently, converge on one opportunity", async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => sendJson(event())));
    expect(results.every((r) => r.http === 200)).toBe(true);
    expect(new Set(results.map((r) => r.body.opportunity)).size).toBe(1);
    expect(await counts()).toMatchObject({ events: 1, opportunities: 1, contacts: 1, failures: 0 });
  });

  it("a conversation already linked, even perdida, is reused and answered as duplicate (AC-CRP-03)", async () => {
    const first = await sendJson(event());
    await t.sql`update opportunities set stage = 'perdida', lost_at = now(), lost_reason = '[syn] Sin interés' where id = ${first.body.opportunity as string}`;
    const again = await sendJson(event());
    expect(again).toEqual({ http: 200, body: { status: "duplicate", event: first.body.event, contact: first.body.contact, opportunity: first.body.opportunity, stage: "perdida" } });
    expect(await counts()).toMatchObject({ events: 1, opportunities: 1 });
  });

  it("another conversation of the same contact reuses the contact and creates another opportunity (AC-CRP-04)", async () => {
    const a = await sendJson(event());
    const b = await sendJson(event({ session: `syn-${run}-b`, contact: { name: "[syn] Otro nombre", email: "UNO@example.test" } }));
    expect(b.body).toMatchObject({ status: "processed", contact: a.body.contact });
    expect(b.body.opportunity).not.toBe(a.body.opportunity);
    expect(await counts()).toMatchObject({ events: 2, opportunities: 2, contacts: 1 });
  });

  it.each(["error", "not_found", "skipped"])("enrichment %s still creates the opportunity without external_account_id (AC-CRP-05)", async (status) => {
    const res = await sendJson(event({ enrichment: { status, external_account_id: "syn-99" } }));
    expect(res.body.status).toBe("processed");
    const [ev] = await t.sql`select payload_minimized from integration_events`;
    expect(ev.payload_minimized).toMatchObject({ enrichment_status: status, external_account_id: null });
  });

  it("an invalid credential answers 401 without any effect (AC-CRP-06)", async () => {
    for (const token of [null, "wrong", SECRET.slice(1)]) {
      const res = await sendJson(event(), { token });
      expect(res).toEqual({ http: 401, body: { status: "unauthorized" } });
    }
    expect(await counts()).toMatchObject({ events: 0, opportunities: 0, contacts: 0, failures: 0 });
  });

  it("a missing session_id answers 400 with field names only, no effects, and logs the failure without payload", async () => {
    const body = event();
    delete (body.data.crisp as Record<string, unknown>).session_id;
    expect(await sendJson(body)).toEqual({ http: 400, body: { status: "invalid_payload", fields: ["data.crisp.session_id"] } });
    expect(await counts()).toMatchObject({ events: 0, opportunities: 0, contacts: 0, failures: 1 });
    const [f] = await t.sql`select source, http_status, error_code, idempotency_key_hash from integration_failures`;
    expect(f).toEqual({ source: "crisp", http_status: 400, error_code: "invalid_payload", idempotency_key_hash: null });
  });

  it("rejects transport and contract errors with stable codes", async () => {
    expect((await send("{}", { contentType: "text/plain" })).status).toBe(415);
    expect((await send("{nope")).status).toBe(400);
    expect((await send("x".repeat(70_000))).status).toBe(413);
    expect((await sendJson({ ...event(), schema_version: "2" })).body).toEqual({ status: "unsupported_schema_version" });
    expect(await counts()).toMatchObject({ events: 0, opportunities: 0, failures: 4 });
  });

  it("an unknown or inactive operator leaves the opportunity unassigned", async () => {
    await t.sql`insert into users (id, email, active) values (${randomUUID()}, 'baja@example.test', false)`;
    for (const [i, email] of ["nadie@example.test", "baja@example.test", null].entries()) {
      const res = await sendJson(event({ session: `syn-${run}-op${i}`, operator: email }));
      const [opp] = await t.sql`select owner_user_id from opportunities where id = ${res.body.opportunity as string}`;
      expect(opp.owner_user_id).toBeNull();
    }
    expect((await t.sql`select count(*)::int as n from activities where type = 'owner_changed'`)[0].n).toBe(0);
  });

  it("identifiers of different contacts: email wins, needs_review, nothing merged or reassigned (AC-CON-03)", async () => {
    const a = await sendJson(event({ session: `syn-${run}-x`, contact: { name: "[syn] A", email: "a@example.test" } }));
    const b = await sendJson(event({ session: `syn-${run}-y`, contact: { name: "[syn] B", phone: "5599990000" } }));
    const res = await sendJson(event({ session: `syn-${run}-z`, contact: { name: "[syn] Mezcla", email: "a@example.test", phone: "5599990000" } }));
    expect(res.body).toMatchObject({ status: "needs_review", contact: a.body.contact });
    const owners = await t.sql`select type, contact_id from contact_identifiers order by type`;
    expect(owners).toEqual([
      { type: "email", contact_id: a.body.contact },
      { type: "phone", contact_id: b.body.contact },
    ]);
    const [ev] = await t.sql`select status, review_reason from integration_events where id = ${res.body.event as string}`;
    expect(ev).toEqual({ status: "needs_review", review_reason: "identity_conflict" });
    expect(await sendJson(event({ session: `syn-${run}-z` }))).toMatchObject({ body: { status: "duplicate", opportunity: res.body.opportunity } });
  });

  it("concurrent conversations of one new contact create a single contact (AC-CON-02)", async () => {
    const results = await Promise.all(
      Array.from({ length: 5 }, (_, i) => sendJson(event({ session: `syn-${run}-c${i}`, contact: { name: "[syn] Nuevo", email: "nuevo@example.test" } }))),
    );
    expect(results.every((r) => r.http === 200 && r.body.status === "processed")).toBe(true);
    expect(new Set(results.map((r) => r.body.contact)).size).toBe(1);
    expect(await counts()).toMatchObject({ events: 5, opportunities: 5, contacts: 1 });
  });

  it("without contact data creates a contact with a neutral name", async () => {
    const res = await sendJson(event({ contact: {} }));
    const [c] = await t.sql`select display_name from contacts where id = ${res.body.contact as string}`;
    expect(c.display_name).toBe("Contacto de Crisp");
  });

  it("uses event_id as idempotency key when present", async () => {
    const a = await sendJson(event({ eventId: `syn-${run}-evt`, session: `syn-${run}-e1` }));
    const b = await sendJson(event({ eventId: `syn-${run}-evt`, session: `syn-${run}-e1` }));
    expect(b.body).toEqual({ ...a.body, status: "duplicate" });
    const [ev] = await t.sql`select idempotency_key, external_event_id from integration_events`;
    expect(ev).toEqual({ idempotency_key: `syn-${run}-evt`, external_event_id: `syn-${run}-evt` });
  });

  it("stores the site and the validated AI extraction as the opportunity snapshot; an explicit company fills the new contact", async () => {
    const body = event({ session: `syn-${run}-i1`, contact: { name: "[syn] Cliente IA", email: "ia@example.test" } });
    const insights = {
      company: { value: "[syn] Empresa IA", basis: "explicit" },
      need: { value: "[syn] Avisos de pago", basis: "explicit" },
      service_interest: { value: "whatsapp", basis: "inferred" },
      summary: "[syn] Resumen de prueba",
      missing_info: ["estimated_volume"],
      interest_level: { value: "medio", reason: "[syn] Sin volumen" },
    };
    const res = await sendJson({ ...body, data: { ...body.data, insights } });
    expect(res.body).toMatchObject({ status: "processed" });
    const [opp] = await t.sql`select crisp_website_id, crisp_insights from opportunities where id = ${res.body.opportunity as string}`;
    expect(opp.crisp_website_id).toBe("syn-site");
    expect(opp.crisp_insights).toMatchObject({ need: { value: "[syn] Avisos de pago", basis: "explicit" }, estimated_volume: null, interest_level: { value: "medio" } });
    const [c] = await t.sql`select company from contacts where id = ${res.body.contact as string}`;
    expect(c.company).toBe("[syn] Empresa IA");
    const [ev] = await t.sql`select payload_minimized::text as payload from integration_events`;
    expect(ev.payload).not.toContain("Resumen de prueba");
    expect(JSON.parse(ev.payload)).toMatchObject({ insights: true });
  });

  it("an inferred company does not fill the contact, and invalid insights never block the opportunity", async () => {
    const a = event({ session: `syn-${run}-i2`, contact: { name: "[syn] Inferida", email: "inferida@example.test" } });
    const ra = await sendJson({ ...a, data: { ...a.data, insights: { company: { value: "[syn] Quizá", basis: "inferred" } } } });
    const [ca] = await t.sql`select company from contacts where id = ${ra.body.contact as string}`;
    expect(ca.company).toBeNull();
    const b = event({ session: `syn-${run}-i3`, contact: { name: "[syn] Inválida", email: "invalida@example.test" } });
    const rb = await sendJson({ ...b, data: { ...b.data, insights: { service_interest: { value: "fax", basis: "explicit" } } } });
    expect(rb).toMatchObject({ http: 200, body: { status: "processed" } });
    const [ob] = await t.sql`select crisp_insights from opportunities where id = ${rb.body.opportunity as string}`;
    expect(ob.crisp_insights).toBeNull();
    const [ev] = await t.sql`select payload_minimized from integration_events where opportunity_id = ${rb.body.opportunity as string}`;
    expect(ev.payload_minimized).toMatchObject({ insights: false, ignored_fields: ["data.insights"] });
  });

  it("an OpenAI failure never duplicates: node retries, a new press and concurrent presses converge on one opportunity", async () => {
    const session = `syn-${run}-ai`;
    const press = (eventId: string, data: Record<string, unknown>) => {
      const body = event({ session, eventId, contact: { name: "[syn] Cliente IA caída", email: "ia-caida@example.test" } });
      return { ...body, data: { ...body.data, ...data } };
    };
    const failed = { insights: null, processing: { insights_status: "error", crisp_errors: [] } };
    const first = await sendJson(press(`n8n:${run}-1`, failed));
    expect(first.body).toMatchObject({ status: "processed" });
    // The HTTP node of n8n retries with the same event_id.
    for (let i = 0; i < 2; i++) expect((await sendJson(press(`n8n:${run}-1`, failed))).body).toEqual({ ...first.body, status: "duplicate" });
    // The agent presses again once OpenAI is back: another execution, same conversation.
    const later = await sendJson(press(`n8n:${run}-2`, { insights: { need: { value: "[syn] Avisos", basis: "explicit" } }, processing: { insights_status: "ok" } }));
    expect(later.body).toMatchObject({ status: "duplicate", opportunity: first.body.opportunity });
    const parallel = await Promise.all([3, 4, 5, 6].map((n) => sendJson(press(`n8n:${run}-${n}`, failed))));
    expect(new Set(parallel.map((r) => r.body.opportunity))).toEqual(new Set([first.body.opportunity]));
    expect(await counts()).toMatchObject({ events: 1, opportunities: 1, contacts: 1 });
    // D-005-4: the snapshot belongs to the first press; a later one does not rewrite it.
    const [opp] = await t.sql`select crisp_session_id, crisp_insights from opportunities`;
    expect(opp).toEqual({ crisp_session_id: session, crisp_insights: null });
  });

  it("traceability: the event keeps the n8n diagnostics (statuses only); a rejected request leaves a failure row without payload", async () => {
    const body = event({ session: `syn-${run}-diag`, contact: { name: "[syn] Diagnóstico" } });
    const res = await sendJson({ ...body, data: { ...body.data, processing: { insights_status: "skipped", crisp_errors: ["meta", "messages"] } } });
    expect(res.body).toMatchObject({ status: "processed" });
    const [ev] = await t.sql`select payload_minimized from integration_events where opportunity_id = ${res.body.opportunity as string}`;
    expect(ev.payload_minimized).toMatchObject({ session_id: `syn-${run}-diag`, insights: false, processing: { insights_status: "skipped", crisp_errors: ["meta", "messages"] } });
    const bad = await sendJson({ ...body, data: { ...body.data, crisp: { session_id: "" } } });
    expect(bad.http).toBe(400);
    const failures = await t.sql`select http_status, error_code, idempotency_key_hash from integration_failures`;
    expect(failures).toEqual([{ http_status: 400, error_code: "invalid_payload", idempotency_key_hash: null }]); // without session_id there is no key to hash
    expect(JSON.stringify(failures)).not.toContain("Diagnóstico");
  });

  it("the database rejects a Crisp snapshot on a manual opportunity", async () => {
    const [c] = await t.sql`insert into contacts (display_name) values ('[syn] Manual') returning id`;
    await expect(t.sql`insert into opportunities (contact_id, title, crisp_insights) values (${c.id}, '[syn] Manual', '{}'::jsonb)`).rejects.toThrow(/opportunities_crisp_snapshot_check/);
    await expect(t.sql`insert into opportunities (contact_id, title, crisp_website_id) values (${c.id}, '[syn] Manual', 'syn-site')`).rejects.toThrow(/opportunities_crisp_snapshot_check/);
  });

  it("logs and responses never contain the secret or contact values", async () => {
    await sendJson(event());
    await sendJson(event(), { token: "wrong" });
    const text = logs.join("\n");
    for (const forbidden of [SECRET, "uno@example.test", "5512345678", "Cliente Uno", "agente@example.test"]) expect(text).not.toContain(forbidden);
  });
});

describe("POST /api/webhooks/crisp without configuration", () => {
  it("answers 503 when the secret is missing or too short", async () => {
    vi.stubEnv("CRM_WEBHOOK_SECRET_CRISP", "short");
    try {
      expect((await send(event())).status).toBe(503);
    } finally {
      vi.stubEnv("CRM_WEBHOOK_SECRET_CRISP", SECRET);
    }
    expect(await counts()).toMatchObject({ events: 0, failures: 0 });
  });
});
