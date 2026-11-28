# Dudas, datos pendientes y supuestos

## Propósito
Registrar lo que falta verificar para especificar el CRM. Una duda documentada no autoriza a inventar una respuesta. Resolverla mediante inspección, decisión técnica o consulta a responsable del producto según corresponda.

## Estado de resolución (consolidación 2026-10-24)
Las respuestas son decisiones de responsable del proyecto (`DC-*`) o recomendaciones `R-*` pendientes de aprobación ([registro de decisiones](../specs/00-registro-decisiones.md)); ninguna se atribuye a responsable del producto. El texto original de cada duda se conserva abajo.

| Duda | Estado | Dónde se trata |
|---|---|---|
| Q-001 Payload de Crisp | Pendiente | P-04; [contratos §1](../specs/03-contratos-integracion.md#1-crisp--datos-crm) |
| Q-002 Workflow Datos CRM | Inspeccionado en solo lectura (2026-10-21): `workflow de Crisp existente (identificador omitido)` está vacío y lo lanza router de eventos de Crisp de origen con `crm_info` y `session_id`; modificación autorizada por responsable del proyecto (DC-04) | [auditoría n8n](../integrations/research/n8n/crisp-followups-y-datos-crm.md); P-05 |
| Q-003 Signup y compra | Localizados: `signup` (flujo de registro → signup de origen) y `compra-exitosa` del workflow de compra de origen; transporte del CRM pendiente | DC-06; P-06, P-07 |
| Q-004 Acceso de responsable del producto | Pendiente | P-11 |
| Q-005 Etapas | Recomendación | R-01, R-02 |
| Q-006 Identidad | Recomendación; regla de Crisp decidida | R-06, R-19; DC-11 |
| Q-007 Idempotencia | Enfoque decidido por responsable del proyecto; variante de autenticación por verificar | DC-14, P-15; [ADR-003](../architecture/adr-003-idempotencia-webhooks.md) |
| Q-008 Atribución | Decidido por responsable del proyecto y alineado con PRD-RB-003 (P-14 cerrado) | DC-12, DC-13, DC-16, R-09 (C-11 y C-12 resueltas) |
| Q-009 Primer contacto y seguimientos | Recomendación | R-03, R-11 |
| Q-010 14 días y zona horaria | Recomendación | R-04 |
| Q-011 Oportunidades cerradas | Recomendación | R-05 |
| Q-012 Entornos | Sin cambios | P-10 |

## Inspecciones y material pendiente

### Q-001 — Payload de ejemplo de Crisp
- **Estado:** pendiente de obtener.
- responsable del producto mencionó un ejemplo, pero no aparece en el material recibido.
- **Necesidad:** verificar campos, tipos, IDs de contacto y conversación, fechas y estructura.
- **Acción:** recuperar el ejemplo o inspeccionar una ejecución autorizada, ocultando datos personales y secretos.
- No asumir campos, autenticación ni semántica de IDs.

### Q-002 — Workflow Datos CRM
- **Estado:** acceso a n8n confirmado; workflow no inspeccionado.
- **Referencia:** instancia de n8n de origen (URL e identificador omitidos)
- Verificar disparador, payload, transformaciones, credenciales referenciadas y entrega.
- No modificar workflows existentes; no ejecutar pruebas que afecten producción sin autorización.
- Próxima acción: inspección de solo lectura mediante MCP/API cuando el acceso esté preparado.

### Q-003 — Flujos de signup y compra
- **Estado:** por localizar en n8n.
- Identificar origen, contrato del evento, ID estable, fecha efectiva, identidad del contacto y datos comerciales disponibles.
- Buscar en modo de solo lectura; no modificar workflows existentes.

### Q-004 — Acceso de responsable del producto a GitHub
- Repositorio privado creado en `SalvadorAndrade/mini-crm`.
- responsable del proyecto indicó que envió invitación a `servicio de origen`; una consulta de permisos anterior devolvió `none`.
- Verificar aceptación y permiso efectivo.

## Ambigüedades para especificar

### Q-005 — Etapas y estados del pipeline
responsable del producto exige etapas, responsable y estado, pero no define nombres ni transiciones. Proponer un pipeline mínimo y documentarlo como decisión de producto, no como instrucción original. No parece necesario consultar a responsable del producto inicialmente, pues delegó decisiones y pidió elegir la solución simple.

### Q-006 — Identidad entre sistemas
No se define identificador maestro ni resolución de conflictos si Crisp, signup y compra tienen correo/teléfono diferentes. Diseñar correlación auditable con datos reales; no fusionar personas solo por nombre.

### Q-007 — Idempotencia
responsable del producto exige que los reintentos no dupliquen información, pero no especifica ID de evento. Verificar si el origen proporciona un ID estable; si no, proponer clave determinista y documentar sus límites. Evitar duplicar cualquier efecto de negocio, no solo el registro del evento.

### Q-008 — Compras y atribución
La regla explícita es que exista una oportunidad del contacto antes de la compra. No se define atribución si hay varias oportunidades, varias compras o una oportunidad cerrada como perdida. Definir regla determinista que no multiplique ventas ni conversiones; no inventar una relación oportunidad-compra si los datos no la demuestran.

### Q-009 — Primer contacto y conteo de seguimientos
No se define si el primer contacto es la primera conversación de Crisp, primera interacción comercial registrada o creación de oportunidad. Tampoco se especifica qué actividad cuenta como seguimiento. Elegir y documentar una definición verificable antes de implementar el dashboard.

### Q-010 — Ventana de 14 días y zona horaria
No se especifica zona horaria ni inclusividad del límite temporal. Precisar comparación y pruebas del límite sin cambiar la regla de 14 días.

### Q-011 — Oportunidades cerradas
No se indica si oportunidades ganadas/perdidas aparecen también como vencidas o abandonadas. Proponer un comportamiento simple en especificación, conservando historial y sin atribuirlo a responsable del producto.

### Q-012 — Entornos y autorización
Se permiten workflows nuevos `CRM -`, pero no modificar existentes; todo cambio productivo requiere autorización. Clasificar recursos como prueba o producción antes de actuar. Existen los proyectos de evaluación `mini-crm` (Vercel) y `mini-crm-dev` (Supabase).

## Decisiones técnicas delegadas
Por defecto no requieren consulta a responsable del producto: framework y librerías, arquitectura, modelo de datos, estrategia de secretos, elección entre procesar Crisp en n8n o en la app y mecanismo de idempotencia después de verificar el contrato real. Documentar y justificar las decisiones; no eludir restricciones de seguridad ni autorización.

## Registro de consultas a responsable del producto
No se ha registrado ni consumido ninguna consulta técnica a responsable del producto en este documento. Máximo permitido: tres. Cada consulta futura debe registrar fecha, pregunta, intentos, fallo, propuesta y respuesta.

| ID | Fecha | Pregunta | Intentos y resultado | Propuesta | Respuesta |
|---|---|---|---|---|---|
| — | — | Ninguna registrada | — | — | — |
