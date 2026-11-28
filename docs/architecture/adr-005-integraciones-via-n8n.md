# ADR-005 — Integraciones externas solo a través de n8n; workflows administrados como JSON versionado

**Estado:** decisión de responsable del proyecto (2026-11-04, ratificada el 2026-11-05). Obligatoria para los Sprints 005–013.
**Relacionadas:** ADR-003 (recepción idempotente), `integrations/n8n/README.md`, `docs/specs/crisp-alta-automatica-oportunidad.md`.

## Contexto
- El CRM necesita datos de Crisp (conversación), OpenAI (extracción comercial) y, más adelante, de los sistemas internos de
  el sistema de origen (signup, compra).
- Las credenciales de esos sistemas ya existen en n8n. Duplicarlas en el CRM ampliaría la superficie de secretos y el
  número de integraciones que mantener.

## Decisión
1. **n8n** consulta las APIs externas e internas con sus credenciales existentes, procesa con OpenAI, normaliza y envía
   webhooks autenticados al CRM, y gestiona reintentos y errores.
2. **El Mini CRM** no llama a Crisp, OpenAI ni a las APIs internas y no guarda sus credenciales. Solo autentica los
   webhooks entrantes, valida el contrato, identifica contactos, aplica idempotencia (ADR-003), crea y actualiza
   oportunidades, registra actividades, calcula indicadores y persiste.
3. **GitHub es la fuente de verdad de los workflows** (`integrations/n8n/`). El agente no se conecta a n8n ni usa API keys
   de n8n; responsable del proyecto importa, asigna credenciales, activa y exporta desde el portal.
4. Workflows: solo se modifica el existente `workflow de Crisp existente (identificador omitido)` «Datos CRM» (excepción autorizada). Los nuevos llevan el
   prefijo exacto `CRM -` (`CRM - Signup`, `CRM - Compra`, receptores en los Sprints 007 y 008). Los workflows productivos
   de registro y compra no se modifican.

## Consecuencias
- El único secreto de integración en el CRM es el del webhook por origen (`CRM_WEBHOOK_SECRET_<ORIGEN>`).
- La lógica de los nodos Code se prueba sin n8n (`test/n8n-datos-crm.test.ts`, `src/integrations/crisp-n8n.int.test.ts`).
- Cada cambio de workflow pasa por PR y por la importación manual de responsable del proyecto; la exportación posterior se guarda en
  `history/` para que el repositorio refleje lo que corre.
