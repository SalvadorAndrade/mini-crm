// «Configuración»: non-secret settings of Datos CRM. Secrets live only in n8n credentials. scripts/n8n-build.mjs
// prepends SYSTEM_PROMPT (prompt.txt) and INSIGHTS_SCHEMA (schemas/openai-insights.schema.json) to this code.
// Before activating: replace crisp_website_id with the Crisp website id (the one the other Crisp workflows use).
return [
  {
    json: {
      crisp_website_id: "REEMPLAZAR_CON_EL_WEBSITE_ID_DE_CRISP",
      crm_webhook_url: "https://crm.example.test/api/webhooks/crisp",
      openai_model: "gpt-4.1-mini",
      max_messages: 40,
      max_chars: 8000,
      system_prompt: SYSTEM_PROMPT,
      insights_schema: INSIGHTS_SCHEMA,
    },
  },
];
