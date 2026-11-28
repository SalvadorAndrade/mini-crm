// «Datos sintéticos» of CRM - Pruebas | Demo Compra: ONE successful purchase for the end-to-end demo (README §6.4), shaped
// like compra-exitosa of the source purchase workflow (input contract of CRM - Compra → CRM, README §6.1) plus `_simulador`, which W3 ignores.
// Credits for 1500.00 without currency, Like the source purchase workflow: the CRM assigns MXN (D-014-14). A new saleId on every run, so each
// run is another synthetic sale, never a duplicate. Run it after Demo Signup, with the SAME ENSAYO_KEY: the purchase
// finds the contact by its account (syn-n8n-<ENSAYO_KEY>) and DC-12 attributes it to the Crisp opportunity. No email
// is sent: the account alone identifies the contact, so no identifier of another contact can cause a conflict.
const ENSAYO_KEY = "REEMPLAZAR";

if (!/^\d{8}-[a-z0-9]{1,16}$/.test(ENSAYO_KEY)) throw new Error("ENSAYO_KEY: use <AAAAMMDD>-<etiqueta> (a-z, 0-9, hasta 16)");
const ACCOUNT = `syn-n8n-${ENSAYO_KEY}`;

const item = {
  saleId: `syn-n8n-venta-${Date.now()}-demo`,
  sale: "Outbound",
  category: "Credits",
  itemsProduct: [{ name: "[syn] Paquete de créditos", category: "Credits", quantity: 1 }],
  total: "1500.00",
  isAutocharge: false,
  suspiciousSale: false,
  manualReviewSale: false,
  success: true,
  sandbox: false,
  occurred_at: new Date().toISOString(), // explicit purchase instant: here only, never in W3 (P-07)
  user: { id: ACCOUNT },
};

// The demo only succeeds when the purchase wins the Crisp opportunity: «Resumen» checks the attribution too.
return [{ json: { ...item, _simulador: { escenario: "Demo: compra de créditos", esperado: "processed", attribution_esperada: "won" } } }];
