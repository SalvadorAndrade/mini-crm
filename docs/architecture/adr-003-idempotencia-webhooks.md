# ADR-003 — Recepción idempotente y autenticada de webhooks

**Estado:** enfoque aprobado por responsable del proyecto el 2026-10-24 (DC-14, DC-10). La variante de autenticación queda pendiente de verificar en n8n (P-15).
**Requisitos:** PRD-RF-008, PRD-RF-009, PRD-RNF-004, PRD-DEM-005. **Relacionadas:** DC-11, DC-12, DC-13, R-18.

## Contexto
- responsable del producto probará reenviando el mismo evento varias veces.
- La auditoría de n8n muestra que el signup no tiene ID de evento y que una venta puede emitir dos eventos (revisión y confirmación).
- No se vio deduplicación en los workflows existentes, y muchos webhooks internos no se autentican (riesgo S4).
- El CRM recibe eventos desde n8n por HTTP y debe funcionar igual en Vercel y en Docker.
- Por DC-10, se busca la solución más simple que conserve la autenticación y la integridad.

## Decisión
1. **Autenticación del emisor**, con una sola variante implementada:
   - **A, preferida: HMAC-SHA256** de `"<timestamp>.<cuerpo crudo>"`, con un secreto por origen, enviado en `X-CRM-Timestamp` y `X-CRM-Signature: v1=<hex>`, y tolerancia de ±300 s.
   - **B, alternativa para el MVP: token aleatorio robusto** (≥ 32 bytes) en `Authorization: Bearer`, solo sobre HTTPS.
   - **Criterio de elección (P-15):** se adopta la A si en **nuestra** instalación de n8n se puede firmar el cuerpo exacto que envía el nodo HTTP (por ejemplo, cuerpo en crudo generado una vez y firmado con el nodo Crypto) **sin** habilitar módulos integrados, nodos comunitarios ni código complejo. Si no, la B.
   - No se afirma que haya soporte sin verificarlo en la instancia. En ambas variantes: comparación en tiempo constante, secretos fuera del repositorio y 401 sin efectos.
2. **Bandeja de idempotencia:** `integration_events` con `UNIQUE(source, idempotency_key)`. La clave usa el ID del origen si existe; si no, una clave determinista por tipo (`signup:<external_account_id>`, `purchase:<sale_id>:<status>`, `crisp:<session_id>:<occurred_at>`).
3. **Atomicidad:** el evento y todos sus efectos van en **una transacción**. Un duplicado devuelve `200 duplicate` con los IDs originales; un fallo revierte todo y responde 5xx para que el emisor reintente.
4. **Restricciones únicas sobre los efectos de negocio:**
   - Una oportunidad por `crisp_session_id`.
   - Una venta por `sale_id`.
   - Una atribución por venta y una por oportunidad.
5. **Procesamiento síncrono**, sin colas.

## Alternativas consideradas
- **Solo token, sin evaluar HMAC:** más simple, pero no protege la integridad del cuerpo. Queda como variante B.
- **mTLS o firma asimétrica:** desproporcionado para el MVP.
- **Deduplicar en n8n** (data tables): no garantiza que no haya efectos duplicados en el CRM.
- **Cola asíncrona:** añade infraestructura y un proceso en segundo plano no portable en Vercel. Contrario a DC-10.
- **Upsert por entidad sin bandeja de eventos:** pierde la trazabilidad y no permite responder `duplicate` con los mismos IDs.

## Consecuencias
- Antes del día 11 hay que verificar P-15 con un workflow `CRM -` de prueba que apunte a un endpoint de prueba, sin tocar workflows productivos.
- Se necesitan tres secretos por ambiente, gestionados fuera del repositorio.
- **Con la variante B:**
  - No hay protección de integridad del cuerpo más allá de TLS.
  - La filtración del token permite enviar eventos falsos hasta rotarlo. Se mitiga con un token por origen, HTTPS obligatorio y la posibilidad de rotarlo.
  - La repetición está cubierta por la idempotencia.
- **Límites de las claves deterministas:**
  - Un segundo signup legítimo del mismo usuario se trata como duplicado.
  - Dos pulsaciones de Crisp con distinto timestamp generan dos eventos, aunque una sola oportunidad.
- Las pruebas de integración necesitan PostgreSQL real.
