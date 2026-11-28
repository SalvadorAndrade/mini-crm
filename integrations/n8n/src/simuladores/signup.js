// «Datos sintéticos» of CRM - Pruebas | Simulador Signup: one item per scenario, shaped like the signup event of the source signup workflow
// (input contract of CRM - Signup → CRM, README §6.1) plus `_simulador` (scenario and expected status), which W2 ignores
// and «Resumen» compares with what W2 answered. Synthetic only: never paste real data here.
// The account is derived from the run date in Mexico City (syn-n8n-<YYYYMMDD>, sprint-013.md D-5), the same as in the
// purchase simulator; it is the only one to list in allowed_user_ids of W2 and W3. syn-n8n-no-autorizada is never listed.
// To repeat on the same day with a new contact, set ACCOUNT_SUFFIX (a-z, 0-9, up to 8) here AND in the purchase one.
const ACCOUNT_SUFFIX = "";

const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date()).replaceAll("-", "");
if (!/^[a-z0-9]{0,8}$/.test(ACCOUNT_SUFFIX)) throw new Error("ACCOUNT_SUFFIX: use a-z and 0-9 only, up to 8 characters");
const ACCOUNT = `syn-n8n-${day}${ACCOUNT_SUFFIX ? `-${ACCOUNT_SUFFIX}` : ""}`;
const UNAUTHORIZED = "syn-n8n-no-autorizada";
const NOW = new Date().toISOString(); // one instant, so the duplicate repeats scenario 1 exactly

// As the source signup workflow sends it, plus the signup date the source does not send today (P-06): here only, never in W2.
const signup = (extra = {}) => ({
  user_id: ACCOUNT,
  fullname: "[syn] Alta simulada n8n",
  company: "[syn] Empresa simulada",
  email: `${ACCOUNT}@example.test`,
  email_confirmed: 1, // dropped by W2 (minimization), like utm_*, ip and useragent
  phone_confirmed: 0,
  sandbox: 0,
  utm_source: "syn-simulador",
  ip: "192.0.2.10",
  useragent: "syn-agent",
  signed_up_at: NOW,
  ...extra,
});
const scenario = (escenario, esperado, item) => ({ json: { ...item, _simulador: { escenario, esperado } } });

return [
  scenario("1. Alta normal", "processed", signup()),
  scenario("2. Alta duplicada", "duplicate", signup()),
  scenario("3. Alta sandbox", "sandbox", signup({ sandbox: 1 })),
  scenario("4. Cuenta no autorizada", "skipped", signup({ user_id: UNAUTHORIZED, email: `${UNAUTHORIZED}@example.test` })),
  scenario("5. Sin fecha de alta", "error", signup({ signed_up_at: undefined })),
];
