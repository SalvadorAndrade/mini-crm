// Shared field readers for «CRM - Signup → CRM» and «CRM - Compra → CRM» (prepended by scripts/n8n-build.mjs).
// Errors name the field, never its value (D-010-8). Nothing here guesses a value the source did not send (D-010-3).
/* eslint-disable @typescript-eslint/no-unused-vars -- used by the Code node this prelude is prepended to */
const missing = [];
const fail = (fields) => {
  throw new Error(`CRM: no se envía el evento; faltan o son inválidos: ${fields.join(", ")}`);
};
// source signup and purchase workflows receive the event from a webhook: the payload may be the item itself or its body (D-010-2).
const origin = (item) => (item && typeof item.body === "object" && item.body !== null && !Array.isArray(item.body) ? item.body : item ?? {});
const text = (v, max = 200) => {
  if (typeof v === "number" && Number.isFinite(v)) v = String(v);
  return typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;
};
const id = (v, max = 100) => {
  const s = text(v, max + 1);
  return s && s.length <= max ? s : null;
};
const flag = (v) => {
  if (v === true || v === 1 || v === "1" || v === "true") return true;
  if (v === false || v === 0 || v === "0" || v === "false") return false;
  return null;
};
// ISO-8601 with an explicit zone, or epoch seconds/milliseconds; anything else is treated as absent.
const instant = (v) => {
  let d = null;
  if (typeof v === "number" && Number.isFinite(v) && v > 0) d = new Date(v < 1e11 ? v * 1000 : v);
  else if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/.test(v.trim())) d = new Date(v.trim());
  return d && !Number.isNaN(d.getTime()) ? d.toISOString() : null;
};
// Decimal with at most two places, never rounded (D-010-5).
const decimal = (v) => {
  const s = typeof v === "number" && Number.isFinite(v) ? String(v) : typeof v === "string" ? v.trim() : "";
  return /^\d{1,12}(\.\d{1,2})?$/.test(s) ? s : null;
};
// A field by name or dotted path (`user.registration_date`), for the date fields of «Configuración» (P-06/P-07).
const pick = (src, path) => (typeof path === "string" && path ? path.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), src) : undefined);
const envelope = (eventType, data) => ({ schema_version: "1", event_type: eventType, occurred_at: new Date().toISOString(), source: "n8n", data });
const compact = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));
// An account id of the allowlist: a non-empty string (trimmed) or a non-negative safe integer; anything else is null.
const accountId = (v) => (typeof v === "number" ? (Number.isSafeInteger(v) && v >= 0 ? String(v) : null) : typeof v === "string" ? id(v) : null);
// Switch and account gate of «Configuración» (Sprint 014, fail-closed): rollback and gradual rollout happen here, never
// by editing upstream workflows again. Anything but `enabled: true` is "disabled". Only an account explicitly listed in
// `allowed_user_ids` passes: an empty list denies all, and a list that is not an array or holds an invalid entry
// denies all too ("skipped"). Returns the reason not to send, or null.
const gate = (config, userId) => {
  if (config.enabled !== true) return "disabled";
  const list = config.allowed_user_ids;
  if (!Array.isArray(list) || list.length === 0) return "skipped";
  const allowed = list.map(accountId);
  if (allowed.includes(null)) return "skipped";
  const account = typeof userId === "string" ? id(userId) : null;
  return account && allowed.includes(account) ? null : "skipped";
};
