# Sprint 014 — Guía de ejecución para Claude Code

**Estado:** backlog operativo. No autoriza implementación ni cambios productivos. Fuente normativa: [plan Sprint 014](sprint-014.md).

## Instrucción principal

El repositorio es la fuente de verdad. Antes de editar, lee `CLAUDE.md`, `docs/operations/autonomia-operativa.md`, este plan, contratos, ADR-003, modelo de datos y evidencias de los sprints 007, 009, 010 y 013.

Distingue hechos confirmados por código/exportaciones, ejemplos de ejecución, hipótesis y decisiones pendientes. No inventes campos, estados, timestamps, importes ni reglas. La moneda del dominio está fijada en MXN por decisión de responsable del proyecto.

### Prohibiciones

- No modificar ni ejecutar workflows productivos workflows de signup y compra de origen, workflow de compra normal, workflow de suscripción, workflow de revisión de compra, workflow de registro de cuenta de origen, router de eventos de Crisp de origen o ruta alternativa de signup.
- No importar/activar workflows en n8n.
- No escribir en Supabase alojado, ejecutar migraciones alojadas, cambiar secretos ni desplegar Render.
- No enviar datos reales de clientes a evaluación.
- No fusionar PR sin autorización expresa de responsable del proyecto.
- No reintroducir `auth-e2e` en GitHub Actions.

## Tarea 1 — Auditoría de solo lectura (primera tarea ejecutable)

Inspecciona:
- `src/app/api/webhooks/purchase` y servicios invocados;
- `src/db/schema.ts`, migraciones y restricciones de `sales`, `attributions`, `integration_events`;
- servicios de identidad, atribución y actividades;
- indicadores del dashboard;
- `integrations/n8n/`, fixtures y scripts de comercio;
- pruebas `purchase.int`, `conversion.int`, `commerce-n8n.int` y relacionadas.

Entrega una matriz con capacidad, archivo/función/constraint, prueba, brecha, riesgo y cambio mínimo propuesto.

Pregunta crítica: ¿puede el mismo `external_sale_id` pasar de `pending_review` a `confirmed` sin violar unicidad, devolver duplicate incorrectamente ni duplicar venta/atribución/actividad? Demuéstralo con código y pruebas. No escribas código en esta tarea.

## Decisiones aprobadas D-014-08 a D-014-12

responsable del proyecto aprobó:
- Confirmación manual: admin.
- Rechazo: manual por admin.
- Sandbox: descartar sin efectos comerciales.
- `success=false`: ignorar como resultado comercial, reconocer/idempotentizar sin crear ventas ni efectos CRM.
- Fecha efectiva: permitir reparación posterior sobre la misma venta.

Reglas de implementación:
- Solo `requireAdmin`; rechazo con motivo obligatorio; actor y fecha auditados.
- Confirmación requiere amount y occurred_at verificados. Si faltan, admin puede capturarlos con evidencia y registrar procedencia en review_note. MXN es moneda fija del dominio: no se solicita al admin ni se muestra repetidamente en UI.
- Operaciones condicionales sobre `pending_review`; conflicto concurrente explícito.
- Rechazada no se reactiva por reenvío automático.
- Sandbox filtra en backend antes de resolver identidad.
- `success=false` no crea venta/contacto/actividad/atribución; se reconoce de forma idempotente.
- Auditoría por columnas reviewed_by/reviewed_at/review_note; una sola resolución terminal en MVP.
- Sandbox: responder ignored sin persistir ninguna fila y antes de resolver identidad.
- success ausente: compatibilidad legacy temporal; success=false: no-op comercial con traza técnica mínima.
- Rechazada es terminal; webhook posterior queda en needs_review sin reactivación.
- Reparación solo completa occurred_at nulo de la misma venta, sin discrepancias de importe/MXN/identidad; reparación + atribución atómicas.

## Tarea 2 — Cierre de contrato

Compara fixtures sanitizados con `docs/specs/03-contratos-integracion.md`. Mantén como bloqueos:
- Signup: timestamp, sandbox, ruta alternativa de signup y punto de enganche workflow de signup de origen.
- Compra: formato/semántica de total, timestamp, estados/riesgo, sandbox y punto de enganche en el workflow de compra de origen. `isAutocharge=true` confirmado cuenta como venta (C-5 cerrado); conservar categoría/tipo para segmentar indicadores. Moneda fija MXN por D-014-14.
- Correspondencia entre `user_id` Signup y `user.id` Purchase.
- Destino inicial autorizado: Render/Supabase de evaluación solo con datos sintéticos. Prohibido enviar datos reales de clientes. Producción requiere autorización separada de responsable del producto.

No sustituyas timestamps de negocio por hora de ejecución. El dominio usa MXN fijo; no conviertas monedas ni solicites moneda manualmente. No uses `ticket` como ID de transacción sin evidencia. No cambies contrato/ruta existente sin justificar compatibilidad.

## Tarea 3 — Contrato de revisión manual, sandbox y reparación

Diseña migración aditiva y API admin para confirmar/rechazar ventas pendientes. No la implementes hasta aprobar el diseño. Usa columnas `reviewed_by`, `reviewed_at`, `review_note` para una única resolución terminal por compra en el MVP. Define concurrencia, transiciones terminales y pruebas. Especifica el no-op idempotente de sandbox y success=false y la reparación de occurred_at sin duplicar venta/atribución.

## Tarea 4 — UX/UI de revisión de compras (antes de implementar)

Audita la UI de Administración y determina si existe una capacidad real para revisar una venta `pending_review`. No confundas `integration_events.needs_review` con `sales.pending_review`.

Entrega primero un flujo y prototipo para aprobación de responsable del proyecto: lista/detalle, campos visibles, acciones, permisos, confirmación, auditoría, concurrencia y estados carga/vacío/error/sin permisos/éxito. Reutiliza el design system y lenguaje UX/UI. Incluye skeleton loading en tablas/tarjetas/paneles solo cuando la estructura esté cargando; no uses cifras ficticias ni skeletons en botones. No agregues tokens nuevos sin aprobación. No implementes UI hasta recibir aprobación de responsable del proyecto.

## Tarea 5 — Backend (solo tras aprobar auditoría y cerrar contrato)

Implementa únicamente brechas demostradas:
- validación estricta y normalización;
- identidad de transacción separada de idempotencia de evento;
- transición pendiente→confirmada con auditoría;
- transacción PostgreSQL atómica;
- reutilización de DC-12/DC-13 y AC-PUR-06;
- revisión manual con trazabilidad del administrador, si falta;
- indicadores solo con ventas confirmadas.

Antes de migrar: justificar necesidad, proponer migración aditiva, revisar SQL/permisos, probar en PostgreSQL efímero y preparar evidencia/rollback.

## Tarea 6 — W2/W3 local

### Reglas de seguridad obligatorias para pull request
- Antes de rebasar/corregir, inspecciona los 13 archivos y la configuración efectiva de ambos workflows.
- Defaults seguros: `enabled=false`; `allowed_user_ids=[]` significa denegar todo (fail-closed), nunca permitir todos. La habilitación requiere lista explícita de cuentas sintéticas autorizadas.
- `require_occurred_at=true` no debe descartar una compra que deba entrar a revisión. Distingue: una compra confirmada sin fecha no se confirma ni atribuye; un evento incompleto/sospechoso puede entrar a `pending_review` para captura admin con evidencia. No inventar fecha.
  - **Resuelto en A1.2 (decisión de responsable del proyecto, 2026-11-13), en revisión en el pull request:** se elimina `require_occurred_at`. W3 solo transporta: envía la confirmación sin fecha con `status=confirmed` y nunca la rebaja. El backend la registra como `sales.status=pending_review` (`missing_occurred_at`), conservando `confirmed` en el evento del origen, sin atribución y fuera de métricas. La fecha la captura un admin con evidencia, o la repara un reenvío de la misma venta. MXN se asigna en el backend. No se consulta `/user/payments/list` ni se usa la hora de ejecución como fecha. Detalle: [contratos §3](../../specs/03-contratos-integracion.md#3-compra--post-apiwebhookspurchase-ruta-propuesta).
- `isAutocharge=true` no es motivo de exclusión: si el origen confirma éxito, es una venta normal con tipo `autocharge`, mismo sale_id idempotente, misma atribución DC-12/DC-13. Una recarga fallida/no confirmada no cuenta.
- Mantener W2/W3 locales y sintéticos; no importar, activar ni modificar workflows productivos.
- Actualizar pull request respecto de `main`, resolver CHANGELOG y ejecutar CI/pruebas relevantes. No fusionar sin autorización de responsable del proyecto.


Solo después de aprobar contrato:
- W2 `CRM - Signup → CRM` adapta la forma real de workflow de signup de origen.
- W3 `CRM - Compra → CRM` adapta la forma real del workflow de compra de origen.
- conservar interruptor, compuerta por cuentas internas, sandbox y protección de fecha;
- no esperar al CRM desde los workflows origen;
- retry solo para errores transitorios, máximo 3 intentos con espera mínima de 5 s;
- no incluir secretos ni datos reales en JSON versionados;
- probar importación/exportación en instancia local/aislada.

## Tarea 7 — Validación

Ejecuta unitarias, integración PostgreSQL, lint, typecheck, build, Compose smoke y pruebas n8n locales. E2E con sesión: `./scripts/auth-e2e.sh docker` local si cambia Auth/UI; no existe job auth-e2e remoto.

Matriz mínima: créditos, suscripción, recarga automática exitosa, recarga automática fallida/no confirmada, sospechosa, revisión manual, pendiente→confirmada, duplicado secuencial/concurrente, mismo saleId con dos estados, sin oportunidad, oportunidad abierta, oportunidad perdida, sandbox, payload inválido, conflicto de identidad, CRM caído/reintento y no bloqueo del origen.

## Formato de reporte obligatorio

Al terminar cada tarea informa:
- commit y archivos modificados;
- comandos y resultados reales;
- pruebas ejecutadas/omitidas;
- hallazgos por severidad;
- decisiones pendientes y responsable;
- riesgos residuales;
- siguiente tarea recomendada.

No declares terminado algo que solo esté documentado o simulado.
