// «Datos sintéticos» of CRM - Pruebas | Demo Signup: ONE signup event for the end-to-end demo (README §6.4), shaped like
// the signup event of the source signup workflow (input contract of CRM - Signup → CRM, README §6.1) plus `_simulador`, which W2 ignores.
// The contact already exists in the CRM, created by W1 from Crisp; this event links it to the synthetic account.
// Before running, edit only the two constants below:
// - ENSAYO_KEY: one key per demo, <YYYYMMDD>-<label> (a-z, 0-9, up to 16), never one already assigned to a contact.
//   The account is syn-n8n-<ENSAYO_KEY>: the same in Demo Compra and in allowed_user_ids of W2 and W3.
// - CONTACT: email, phone or both, EXACTLY as W1 registered them in the CRM (contact card). A different value does not
//   link: the CRM would create another contact. fullname and company are optional and only name a new contact.
// Leave both as shipped in the repository: they fail before sending. Clear the contact data after the demo.
const ENSAYO_KEY = "REEMPLAZAR";
const CONTACT = {
  fullname: "",
  company: "",
  email: "",
  phone: "",
};

if (!/^\d{8}-[a-z0-9]{1,16}$/.test(ENSAYO_KEY)) throw new Error("ENSAYO_KEY: use <AAAAMMDD>-<etiqueta> (a-z, 0-9, hasta 16)");
const value = (v) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const email = value(CONTACT.email);
const phone = value(CONTACT.phone);
if (!email && !phone) throw new Error("CONTACT: indica email, phone o ambos, tal como W1 los registró en el CRM");
if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("CONTACT.email: formato no válido");
if (phone && !/^\+?[\d\s().-]{10,20}$/.test(phone)) throw new Error("CONTACT.phone: formato no válido");

const ACCOUNT = `syn-n8n-${ENSAYO_KEY}`;
// Only the fields W2 reads; an empty optional field is left out, not sent as "".
const item = {
  user_id: ACCOUNT,
  fullname: value(CONTACT.fullname),
  company: value(CONTACT.company),
  email,
  phone,
  sandbox: 0,
  signed_up_at: new Date().toISOString(), // explicit signup instant: here only, never in W2 (P-06)
};
for (const k of Object.keys(item)) if (item[k] === undefined) delete item[k];

return [{ json: { ...item, _simulador: { escenario: "Demo: alta del contacto de Crisp", esperado: "processed" } } }];
