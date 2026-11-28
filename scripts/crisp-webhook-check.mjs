// Reproducible check of POST /api/webhooks/crisp (sprint-005.md §3.3) against a running app: local, Docker or the
// evaluation URL. Sends synthetic events only (names "[syn] …", example.test, +1 555 01xx fictional phones and
// syn-<run>- sessions) and asserts the contract cases: new conversation, 3 repetitions, concurrent repetition, linked
// conversation, second conversation of the same contact, enrichment error, unknown operator, 400, 401, 415 and 422.
// Prints statuses and ids only; never the token.
// Usage: CRM_WEBHOOK_BASE_URL=http://localhost:3000 CRM_WEBHOOK_SECRET_CRISP=… node scripts/crisp-webhook-check.mjs
import { randomBytes } from "node:crypto";

const base = process.env.CRM_WEBHOOK_BASE_URL;
const secret = process.env.CRM_WEBHOOK_SECRET_CRISP;
if (!base || !secret) {
  console.error("crisp-webhook-check: CRM_WEBHOOK_BASE_URL and CRM_WEBHOOK_SECRET_CRISP are required");
  process.exit(1);
}
const url = new URL("/api/webhooks/crisp", base).toString();
if (!url.startsWith("https://") && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(url)) {
  console.error("crisp-webhook-check: HTTPS is required outside loopback");
  process.exit(1);
}

const run = randomBytes(4).toString("hex");
const phone = `+1555010${String(randomBytes(1)[0] % 100).padStart(2, "0")}`;
let seq = 0;
const event = ({ session = `syn-${run}-a`, contact, enrichment = { status: "not_found" }, operator = "nadie@example.test" } = {}) => ({
  schema_version: "1",
  event_type: "crisp.crm_info",
  occurred_at: new Date(Date.now() - 60_000 + seq++ * 1000).toISOString(),
  source: "n8n",
  data: {
    crisp: { session_id: session, website_id: "syn-site" },
    operator: { email: operator },
    contact: contact ?? { name: `[syn] Cliente ${run}`, email: `cliente-${run}@example.test`, phone },
    enrichment,
  },
});

async function send(body, { token = secret, contentType = "application/json" } = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": contentType, authorization: `Bearer ${token}` },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { http: res.status, ...json };
}

let failures = 0;
function check(name, ok, detail) {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failures++;
}
const brief = (r) => `${r.http} ${r.status}${r.opportunity ? ` opp=${r.opportunity} event=${r.event}` : ""}`;

console.log(`crisp-webhook-check: run ${run} → ${new URL(url).origin}`);
const first = event();
const created = await send(first);
check("new conversation → processed, stage nueva", created.http === 200 && created.status === "processed" && created.stage === "nueva", brief(created));

const repeats = [await send(first), await send(first), await send(first)];
check(
  "same event 3 times → duplicate with the same ids",
  repeats.every((r) => r.status === "duplicate" && r.opportunity === created.opportunity && r.event === created.event),
  repeats.map(brief).join(", "),
);

const concurrentEvent = event({ session: `syn-${run}-p` });
const parallel = await Promise.all(Array.from({ length: 5 }, () => send(concurrentEvent)));
check(
  "same event 5× in parallel → one processed, one opportunity",
  parallel.every((r) => r.http === 200) && parallel.filter((r) => r.status === "processed").length === 1 && new Set(parallel.map((r) => r.opportunity)).size === 1,
  parallel.map((r) => r.status).join(","),
);

const pressedAgain = await send(event());
check("another press of a linked conversation → duplicate, same opportunity", pressedAgain.status === "duplicate" && pressedAgain.opportunity === created.opportunity, brief(pressedAgain));

const second = await send(event({ session: `syn-${run}-b`, contact: { name: "[syn] Otro nombre", email: `CLIENTE-${run}@example.test` } }));
check("second conversation of the same contact → same contact, new opportunity", second.status === "processed" && second.contact === created.contact && second.opportunity !== created.opportunity, brief(second));

const enrichmentError = await send(event({ session: `syn-${run}-e`, contact: { name: `[syn] Sin enriquecer ${run}` }, enrichment: { status: "error" } }));
check("enrichment error → still processed", enrichmentError.status === "processed", brief(enrichmentError));

const missing = event({ session: `syn-${run}-m` });
delete missing.data.crisp.session_id;
const invalid = await send(missing);
check("missing session_id → 400 with field names", invalid.http === 400 && invalid.fields?.includes("data.crisp.session_id"), `${invalid.http} ${invalid.status}`);

const unauthorized = await send(event({ session: `syn-${run}-u` }), { token: "invalid-token" });
check("invalid token → 401", unauthorized.http === 401 && unauthorized.status === "unauthorized", `${unauthorized.http}`);
const notLinked = await send(event({ session: `syn-${run}-u` }));
check("…and the 401 had no effect (the same conversation is new afterwards)", notLinked.status === "processed", brief(notLinked));

const media = await send("{}", { contentType: "text/plain" });
check("text/plain → 415", media.http === 415, `${media.http}`);
const version = await send({ ...event(), schema_version: "2" });
check("schema_version 2 → 422", version.http === 422 && version.status === "unsupported_schema_version", `${version.http}`);

console.log(failures ? `crisp-webhook-check: ${failures} FAILED` : "crisp-webhook-check: all OK");
process.exit(failures ? 1 : 0);
