// «Datos sintéticos» of CRM - Pruebas | Simulador Compra: one item per scenario, shaped like compra-exitosa of the source purchase workflow
// (input contract of CRM - Compra → CRM, README §6.1) plus `_simulador` (scenario and expected status), which W3 ignores
// and «Resumen» compares with what W3 answered. Like the source purchase workflow, no currency (the CRM assigns MXN). Synthetic only.
// The account is derived from the run date in Mexico City (syn-n8n-<YYYYMMDD>, sprint-013.md D-5), the same as in the
// signup simulator, so a purchase on the day of the signup reuses its contact. ACCOUNT_SUFFIX must match the signup
// simulator's (empty by default). New sale ids on every run.
const ACCOUNT_SUFFIX = "";

const day = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Mexico_City" }).format(new Date()).replaceAll("-", "");
if (!/^[a-z0-9]{0,8}$/.test(ACCOUNT_SUFFIX)) throw new Error("ACCOUNT_SUFFIX: use a-z and 0-9 only, up to 8 characters");
const ACCOUNT = `syn-n8n-${day}${ACCOUNT_SUFFIX ? `-${ACCOUNT_SUFFIX}` : ""}`;
const UNAUTHORIZED = "syn-n8n-no-autorizada";
const SALE = `syn-n8n-venta-${Date.now()}`;
const NOW = new Date().toISOString(); // one instant, so the duplicate repeats scenario 1 exactly

// as in the source purchase workflow sends it (sendWebhookSale and the shared examples), plus the purchase date the source does not send today
// (P-07): here only, never in W3. Credits are sale=Outbound/Credits, subscriptions sale=Inbound/Suscriptions.
const purchase = (id, extra = {}) => ({
  saleId: `${SALE}-${id}`,
  ticket: `syn-ticket-${id}`, // dropped by W3 (minimization), like paymentMethod, subtotal, tax and the rest of user
  sale: "Outbound",
  category: "Credits",
  itemsProduct: [{ name: "[syn] Paquete de créditos", category: "Credits", quantity: 1 }],
  subtotal: "1293.10",
  tax: "206.90",
  discount: "0.00",
  total: "1500.00",
  paymentMethod: "syn-card",
  isAutocharge: false,
  suspiciousSale: false,
  manualReviewSale: false,
  success: true,
  sandbox: false,
  occurred_at: NOW,
  user: { id: ACCOUNT, email: `${ACCOUNT}@example.test`, name: "[syn] Alta simulada n8n" },
  ...extra,
});
const subscription = { sale: "Inbound", category: "Suscriptions", itemsProduct: [{ name: "[syn] Suscripción", category: "Suscriptions", quantity: 1 }] };
const scenario = (escenario, esperado, item) => ({ json: { ...item, _simulador: { escenario, esperado } } });

return [
  scenario("1. Compra de créditos", "processed", purchase("creditos")),
  scenario("2. Compra de suscripción", "processed", purchase("suscripcion", subscription)),
  scenario("3. Recarga automática exitosa", "processed", purchase("autocharge", { isAutocharge: true, paymentMethod: "syn-autocharge" })),
  scenario("4. Compra sospechosa", "processed", purchase("sospechosa", { suspiciousSale: true })),
  scenario("5. Compra con revisión manual", "processed", purchase("revision", { manualReviewSale: true })),
  scenario("6. Evento duplicado (repite el 1)", "duplicate", purchase("creditos")),
  scenario("7. Compra sin fecha efectiva", "needs_review", purchase("sin-fecha", { occurred_at: undefined })),
  scenario("8. Cuenta no autorizada", "skipped", purchase("no-autorizada", { user: { id: UNAUTHORIZED, email: `${UNAUTHORIZED}@example.test` } })),
  scenario("9. Evento sandbox", "ignored", purchase("sandbox", { sandbox: true })),
];
