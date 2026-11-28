// «Configuración» of CRM - Signup → CRM. No secrets: the token lives in the Header Auth credential.
return [
  {
    json: {
      crm_webhook_url: "https://crm.example.test/api/webhooks/signup",
      // Field (name or dotted path) of the signup event with the effective signup instant (P-06). The observed payload of
      // the source event has no effective date: until the source sends one, the event is not sent (D-010-3). Never the execution time.
      signed_up_at_field: "signed_up_at",
      // Switch (Sprint 014, fail-closed): only true sends; anything else answers status "disabled".
      enabled: false,
      // Account gate: only these synthetic external_account_id pass; the rest answer status "skipped". Empty = deny all.
      allowed_user_ids: [],
    },
  },
];
