// «Armar evento» of CRM - Compra → CRM: the compra-exitosa item of the source purchase workflow → body of POST /api/webhooks/purchase
// (contratos §3). Allowlist only: ticket, paymentMethod and the rest of the user stay in n8n (D-010-2).
// Transport only (Sprint 014 A1.2): the status is the source's, never downgraded here; an incomplete purchase (no date,
// no total) is sent as it is and the CRM classifies it. Nothing is invented: no date, no currency, no success.
const config = $("Configuración").first().json;
const src = origin($("When Executed by Another Workflow").first().json);
const user = src.user && typeof src.user === "object" ? src.user : {};

const saleId = id(src.saleId ?? src.sale_id, 200);
const externalAccountId = id(user.id ?? src.user_id ?? src.external_account_id);
// Checked before validating: a gated account is skipped, not failed, even when the source event lacks the date or the total.
const skipped = gate(config, externalAccountId);
if (skipped) return [{ json: { skipped } }];
// confirmed only when both review flags are explicitly false (D-010-5, P-07).
const status = flag(src.suspiciousSale) === false && flag(src.manualReviewSale) === false ? "confirmed" : "pending_review";
// Optional fields: absent → omitted; present but malformed → the node fails naming the field (never rounded or guessed).
const rawTotal = src.total ?? src.amount;
const amount = decimal(rawTotal);
const rawDate = pick(src, config.occurred_at_field);
const occurredAt = instant(rawDate);
const rawCurrency = text(src.currency, 10);
const currency = rawCurrency && /^[A-Za-z]{3}$/.test(rawCurrency) ? rawCurrency.toUpperCase() : null;
const success = flag(src.success);
// Credits vs subscription (Credits / Suscriptions): the top-level category, else the one shared by every product.
const productCategories = [...new Set((Array.isArray(src.itemsProduct) ? src.itemsProduct : []).map((p) => text(p?.category, 100)))];
const category = text(src.category, 100) ?? (productCategories.length === 1 ? productCategories[0] : null);

if (!saleId) missing.push("saleId");
if (!externalAccountId) missing.push("user.id");
if (rawTotal !== undefined && rawTotal !== null && !amount) missing.push("total");
if (rawDate !== undefined && rawDate !== null && !occurredAt) missing.push(config.occurred_at_field);
if (src.currency !== undefined && src.currency !== null && !currency) missing.push("currency");
if (src.success !== undefined && src.success !== null && success === null) missing.push("success");
if (missing.length) fail(missing);

const data = compact({
  sale_id: saleId,
  status,
  occurred_at: occurredAt,
  amount,
  currency,
  external_account_id: externalAccountId,
  email: text(user.email ?? src.email, 320),
  is_autocharge: flag(src.isAutocharge ?? src.is_autocharge),
  category,
  sandbox: flag(src.sandbox),
  success,
});

return [{ json: { event: envelope("purchase", data), status } }];
