// «Armar evento» of CRM - Signup → CRM: the signup item of the source signup workflow → body of POST /api/webhooks/signup (contratos §2).
// Allowlist only: utm_*, ip, useragent, fb, affil and any other field stay in n8n (D-010-2).
const config = $("Configuración").first().json;
const src = origin($("When Executed by Another Workflow").first().json);

const externalAccountId = id(src.user_id ?? src.external_account_id);
// Checked before validating: a gated account is skipped, not failed, even when the source signup event lacks the date.
const skipped = gate(config, externalAccountId);
if (skipped) return [{ json: { skipped } }];
// S-2: a sandbox signup is a test of the source and the CRM has no sandbox rule for signups: never sent.
if (flag(src.sandbox) === true) return [{ json: { skipped: "sandbox" } }];
const signedUpAt = instant(pick(src, config.signed_up_at_field));
if (!externalAccountId) missing.push("user_id");
if (!signedUpAt) missing.push(config.signed_up_at_field);
if (missing.length) fail(missing);

const data = compact({
  external_account_id: externalAccountId,
  signed_up_at: signedUpAt,
  name: text(src.fullname ?? src.name),
  email: text(src.email, 320),
  phone: text(src.phone, 40),
  company: text(src.company),
  sandbox: flag(src.sandbox),
});

return [{ json: { event: envelope("signup", data) } }];
