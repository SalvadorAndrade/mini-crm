// Reproducible check of POST /api/webhooks/signup and /purchase (sprint-007.md §4) against a running app: local, Docker
// or the evaluation URL. Synthetic data only ("[syn] …", example.test, syn-<run>- ids) and asserts the contract cases:
// new signup, repetition, signup → Crisp conversation → purchase won (needs CRM_WEBHOOK_SECRET_CRISP; skipped without
// it), repeated purchase, pending then confirmed, purchase before any opportunity, missing currency 400, 401, 415, 422.
// Prints statuses and ids only; never the tokens.
// Usage: CRM_WEBHOOK_BASE_URL=… CRM_WEBHOOK_SECRET_SIGNUP=… CRM_WEBHOOK_SECRET_PURCHASE=… [CRM_WEBHOOK_SECRET_CRISP=…]
//        node scripts/commerce-webhook-check.mjs
import { randomBytes } from "node:crypto";

const base = process.env.CRM_WEBHOOK_BASE_URL;
const secrets = { signup: process.env.CRM_WEBHOOK_SECRET_SIGNUP, purchase: process.env.CRM_WEBHOOK_SECRET_PURCHASE, crisp: process.env.CRM_WEBHOOK_SECRET_CRISP };
if (!base || !secrets.signup || !secrets.purchase) {
  console.error("commerce-webhook-check: CRM_WEBHOOK_BASE_URL, CRM_WEBHOOK_SECRET_SIGNUP and CRM_WEBHOOK_SECRET_PURCHASE are required");
  process.exit(1);
}
const urlOf = (source) => new URL(`/api/webhooks/${source}`, base).toString();
if (!urlOf("signup").startsWith("https://") && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(urlOf("signup"))) {
  console.error("commerce-webhook-check: HTTPS is required outside loopback");
  process.exit(1);
}

const run = randomBytes(4).toString("hex");
const account = `syn-${run}-cuenta`;
const email = `alta-${run}@example.test`;
const minutesAgo = (m) => new Date(Date.now() - m * 60_000).toISOString();

const envelope = (eventType, data) => ({ schema_version: "1", event_type: eventType, source: "n8n", data });
const signup = (data = {}) => envelope("signup", { external_account_id: account, signed_up_at: minutesAgo(10), name: `[syn] Alta ${run}`, email, ...data });
// The confirmed purchase is dated a minute ahead so the opportunity of the Crisp step precedes it (DC-12: created_at < occurred_at).
const purchase = (data = {}) =>
  envelope("purchase", { sale_id: `syn-${run}-v1`, status: "confirmed", occurred_at: minutesAgo(-1), amount: "1500.00", currency: "MXN", external_account_id: account, email, ...data });

async function send(source, body, { token = secrets[source], contentType = "application/json" } = {}) {
  const res = await fetch(urlOf(source), { method: "POST", headers: { "content-type": contentType, authorization: `Bearer ${token}` }, body: typeof body === "string" ? body : JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  return { http: res.status, ...json };
}

let failures = 0;
function check(name, ok, detail) {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
}
const brief = (r) => [r.http, r.status, r.attribution, r.sale && `sale=${r.sale}`, r.opportunity && `opp=${r.opportunity}`, r.contact && `contact=${r.contact}`].filter(Boolean).join(" ");

console.log(`commerce-webhook-check: run ${run} → ${new URL(urlOf("signup")).origin}`);
const created = await send("signup", signup());
check("new signup → processed, contact created", created.http === 200 && created.status === "processed", brief(created));
const repeated = await send("signup", signup());
check("same signup again → duplicate, same ids", repeated.status === "duplicate" && repeated.contact === created.contact && repeated.event === created.event, brief(repeated));

const early = await send("purchase", purchase({ sale_id: `syn-${run}-v0`, occurred_at: minutesAgo(30) }));
check("purchase before any opportunity → processed, attribution none", early.status === "processed" && early.attribution === "none" && early.contact === created.contact, brief(early));

if (secrets.crisp) {
  const crisp = await send(
    "crisp",
    { schema_version: "1", event_type: "crisp.crm_info", occurred_at: minutesAgo(5), source: "n8n", data: { crisp: { session_id: `syn-${run}-c` }, contact: { name: `[syn] Alta ${run}`, email }, enrichment: { status: "skipped" } } },
  );
  check("Crisp conversation of the same contact → opportunity", crisp.status === "processed" && crisp.contact === created.contact, brief(crisp));

  const pending = await send("purchase", purchase({ status: "pending_review", amount: undefined, currency: undefined }));
  check("pending_review → no attribution", pending.status === "processed" && pending.attribution === "pending_review", brief(pending));
  const won = await send("purchase", purchase());
  check("confirmation → won on that opportunity", won.status === "processed" && won.attribution === "won" && won.opportunity === crisp.opportunity && won.sale === pending.sale, brief(won));
  const again = await Promise.all(Array.from({ length: 4 }, () => send("purchase", purchase())));
  check("same confirmation 4× in parallel → duplicate, same ids", again.every((r) => r.status === "duplicate" && r.sale === won.sale && r.opportunity === won.opportunity), again.map((r) => r.status).join(","));
  const late = await send("purchase", purchase({ status: "pending_review" }));
  check("pending_review after the confirmation → duplicate, not degraded", late.status === "duplicate" && late.attribution === "won", brief(late));
} else {
  console.log("skip won path — CRM_WEBHOOK_SECRET_CRISP not set");
}

const noCurrency = await send("purchase", purchase({ sale_id: `syn-${run}-v9`, currency: undefined }));
check("confirmed without currency → 400 naming the field", noCurrency.http === 400 && noCurrency.fields?.includes("data.currency"), `${noCurrency.http} ${noCurrency.status}`);
const unauthorized = await send("purchase", purchase({ sale_id: `syn-${run}-v8` }), { token: "invalid-token" });
check("invalid token → 401", unauthorized.http === 401, `${unauthorized.http}`);
const media = await send("signup", "{}", { contentType: "text/plain" });
check("text/plain → 415", media.http === 415, `${media.http}`);
const version = await send("signup", { ...signup(), schema_version: "2" });
check("schema_version 2 → 422", version.http === 422 && version.status === "unsupported_schema_version", `${version.http}`);

console.log(failures ? `commerce-webhook-check: ${failures} FAILED` : "commerce-webhook-check: all OK");
process.exit(failures ? 1 : 0);
