# Impacto de la especificación en el plan de sprints

**Estado:** resumen para planificación; **no es el plan de sprints**. Los sprints detallados se crearán después de aprobar esta especificación (fase 4).

## 1. Bloques de trabajo derivados y relación con los hitos de responsable del producto

| Hito (responsable del producto-PLA-*) | Trabajo que exige la especificación | Dependencias externas | Riesgo |
|---|---|---|---|
| Día 1: página desplegada (PLA-002) | Ninguno nuevo: el bootstrap está en `main` (`50e9e20`). | Autorizar el primer despliegue en Vercel y retirar el Ignored Build Step (P-10); acceso de responsable del producto a GitHub (P-11). | **Alto:** depende solo de autorizaciones; sigue sin cumplirse. |
| Día 3: login, interfaz inicial y base de datos (PLA-003) | Tablas de acceso; Supabase Auth con allowlist ([auth](../specs/auth-email-allowlist.md), ADR-004 rev. 2, DC-05 rev. 2, DC-15); primera migración; conexión a Supabase; layout base según [design-system](../architecture/design-system.md). | SMTP para confirmación y recuperación (P-17); cinco correos (P-01); autorización de Supabase (P-10); portabilidad de Supabase Auth en Docker (P-18). | **Alto:** el correo transaccional del MVP depende de un proveedor SMTP y del DNS del remitente (revisión del 2026-10-28: Google OAuth descartado). |
| Día 7: pipeline y seguimientos (PLA-004) | Contactos con identificadores; oportunidades, etapas y transiciones (`ganada` solo de sistema, DC-13); actividades; próxima fecha; listados de vencidas, abandonadas y pendientes. | Aprobación de R-01 a R-06, R-12 y R-13 (P-08). | Medio |
| Día 11: Crisp y webhooks de prueba (PLA-005) | Endpoints de webhooks con autenticación del emisor y bandeja idempotente (ADR-003, DC-14); receptores de signup y compra probados con eventos sintéticos; flujo de Crisp en `workflow de integración de Crisp existente` (DC-11). | Payload de `crm_info` (P-04); autorización de responsable del producto para modificar y activar `workflow de integración de Crisp existente` y para leer la API del sistema de origen en producción (P-05); variante HMAC o token según la verificación en n8n (P-15). | **Alto:** la demo de Crisp exige un cambio productivo autorizado. |
| Día 15: indicadores y demo (PLA-006) | Atribución a una oportunidad previa (abierta más reciente o, si no hay, cerrada más reciente) y ganada automática solo si estaba abierta (DC-12, DC-13), DC-16, R-09, R-11; dashboard; datos de demo sintéticos; README del modelo; ensayo de la secuencia de demo ([criterios](../specs/02-criterios-aceptacion.md#demo-final-prd-dem-001007)). | Semántica de compra (P-07) para cerrar el contrato; sin ella, la demo usa el contrato propuesto. | Medio |

## 2. Orden recomendado y dependencias técnicas
1. **Antes de la primera migración:** corregir los hallazgos QA F-03 (`migrate.mjs` informa éxito desde otro directorio) y F-01 (la prueba de persistencia solo reinicia el contenedor). Afectan directamente a migraciones y datos reales. F-02, F-06 y F-07 pueden ir después.
2. Acceso y despliegue (día 3) antes de cualquier pantalla de negocio: sin login no hay hito utilizable (PRD-OPE-003).
3. El modelo de contactos e identificadores antes que las oportunidades: los webhooks y Crisp dependen de la identidad.
4. La bandeja idempotente es un componente común para los tres webhooks; se construye una vez.
5. El dashboard, al final, sobre datos persistidos.

## 3. Cambios de alcance respecto a lo planificado hasta ahora
- **Principio de simplicidad (DC-10)** como criterio de desempate en todo el diseño.
- **Se incorporan al MVP:**
  - La atribución a una sola oportunidad previa, abierta o cerrada, y la ganada automática solo si estaba abierta (DC-12, DC-13); una compra atribuida por oportunidad.
  - La vista de `admin` de eventos `needs_review`.
  - El registro de accesos.
- **Pasan explícitamente a fase avanzada:**
  - La conexión productiva de signup y compra.
  - La fusión de contactos.
  - La conciliación de ventas sin evento.
  - Los reembolsos.
  - Los recordatorios y notificaciones.
  - El resumen con LLM.
  - Kanban con arrastrar y soltar.
  - La atribución múltiple o de recompras por oportunidad.
  - Vincular varias conversaciones a una oportunidad.
  - La ganada manual o por ventas sin evento.
  - La relación con CRM externo.
- **Sin tareas programadas:** se reduce la infraestructura (R-17).

## 4. Consultas técnicas a responsable del producto (máximo 3; ninguna usada)
Ninguna consulta se envía sin aprobación de responsable del proyecto (PRD-OPE-006/007). Candidatas, en orden de impacto:
1. Autorizar la modificación y activación de `workflow de Crisp existente (identificador omitido)` en producción y las lecturas asociadas de la API del sistema de origen (P-05). Bloquea el día 11.
2. La semántica de «compra» para atribución: estados, recargas automáticas, moneda, ventas sin evento y fecha efectiva (P-07).
3. Reservada.

## 5. Riesgos nuevos detectados
- **Dominio del Workspace:** si el equipo usa alias o dominios secundarios, el claim `hd` puede diferir del esperado (P-02). Hay que verificarlo antes del día 3.
- **Pooler de Supabase con postgres.js:** puede requerir desactivar las sentencias preparadas; hay que probarlo antes del día 3.
- **Adaptador de Auth.js con usuarios preaprovisionados:** el vínculo de cuentas debe probarse explícitamente (ADR-004).
- **Contratos de signup y compra sin marca de tiempo verificada:** la atribución depende de `occurred_at`, y por DC-12 no se sustituye por la hora de recepción. Si el origen no la aporta, la compra confirmada se registra **sin atribución** y queda marcada para revisión (`needs_review`), según el contrato §3. Que el origen aporte la fecha está pendiente de verificar (P-07).
- **Ventas sin evento (#5040) u oportunidades sin compra registrada:** no pueden quedar `ganada` (DC-13) y seguirán abiertas o se cerrarán como perdidas. Conviene explicarlo a los usuarios.
- **Recompras y límite de una compra por oportunidad (C-12):** se cuentan en ventas atribuibles según PRD-RB-003 (DC-16, aprobada), pero no generan conversiones nuevas.
- **Compras sin fecha efectiva:** quedan sin atribución y en revisión; un reenvío con la fecha es `duplicate` (contrato §3). Hay que pedir al emisor que siempre envíe la fecha.
