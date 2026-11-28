// «Configuración» of CRM - Compra → CRM. No secrets: the token lives in the Header Auth credential.
return [
  {
    json: {
      crm_webhook_url: "https://crm.example.test/api/webhooks/purchase",
      // Field (name or dotted path) of compra-exitosa with the effective purchase instant (P-07). The observed payload of the source purchase workflow has none: the
      // purchase is sent without it and the CRM keeps it pending_review until an admin captures the date (D-014-13).
      occurred_at_field: "occurred_at",
      // Switch (Sprint 014, fail-closed): only true sends; anything else answers status "disabled".
      enabled: false,
      // Account gate: only these synthetic external_account_id pass; the rest answer status "skipped". Empty = deny all.
      allowed_user_ids: [],
    },
  },
];
