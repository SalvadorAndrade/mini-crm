# Sprint 008 — evidencia: activación controlada de Crisp

Entregable ([plan maestro](../planning/plan-maestro-sprints.md) §1): el botón «Datos CRM» de una conversación crea la
oportunidad en evaluación. Flujo: Crisp → n8n (`workflow de Crisp existente (identificador omitido)`, `datos-crm.json` v1.2) → OpenAI → `POST
/api/webhooks/crisp` (ADR-005).

## Prueba en el entorno de evaluación (2026-11-06)

- **responsable del proyecto** corrigió en n8n «Configuración» → `crisp_website_id` (website ID de Crisp, UUID; causa descrita en
  [CHANGELOG](../../integrations/n8n/history/CHANGELOG.md) v1.2) y pulsó «Datos CRM» en una conversación real de Crisp.
  Respuesta del CRM informada por responsable del proyecto: `status: processed`, `stage: nueva`, `ai_status: ok`, `crisp_errors: []`.
- **Agente**, postcheck en Supabase (MCP, solo lectura; formatos, claves y conteos, sin valores ni contenido):

| Comprobación | Resultado |
|---|---|
| Oportunidad | `source = crisp`, `stage = nueva`, vinculada a un contacto (1 identificador) |
| Vínculo con la conversación | `crisp_session_id` con formato `session_<uuid>`, único (1 oportunidad para esa sesión) |
| Website ID | UUID y distinto del `session_id` (el defecto de v1.1 ya no se reproduce) |
| Insights de OpenAI | `crisp_insights` objeto con las 8 claves del contrato (`company`, `business_activity`, `need`, `service_interest`, `estimated_volume`, `summary`, `interest_level`, `missing_info`); 3 de 5 hechos presentes, resumen presente, `interest_level` válido, 3 elementos en `missing_info` |
| Evento | 1 `integration_events` `crisp` `processed` para esa sesión; `processing.insights_status = ok`, `crisp_errors = []`; `session_id` y `website_id` del evento iguales a los de la oportunidad; mismo contacto |
| Timeline | actividad de sistema `created` |

## Notas

- El plan preveía una conversación interna de prueba; se usó una conversación real. El repositorio no guarda datos
  de ella (solo la estructura verificada arriba).
- Pendiente no bloqueante: exportar la versión activa del workflow a `integrations/n8n/history/crisp-plugin/`
  (responsable del proyecto, sanitizada).

**Estado:** Sprint 008 cerrado.
