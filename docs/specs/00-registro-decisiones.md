# Registro de decisiones del Mini CRM

**Estado:** propuesta para revisión (pull request). Base: `main` @ `50e9e20`. Actualizado el 2026-10-24 con las decisiones DC-10 a DC-16 de responsable del proyecto (incluida la revisión de DC-12/DC-13 que cierra P-14, y DC-16 que cierra C-12).

**Clasificación:**
- `responsable del producto-*`: requisito de responsable del producto.
- `DC-*`: decisión confirmada por responsable del proyecto.
- `R-*`: recomendación técnica pendiente de aprobación.
- `P-*`: pendiente.

Ninguna `DC-*` ni `R-*` se atribuye a responsable del producto. Cuando una decisión de responsable del proyecto acota una definición de responsable del producto, se señala como divergencia (§4).

## 1. Decisiones confirmadas

| ID | Decisión | Fuente |
|---|---|---|
| DC-01 | Hosting de evaluación Vercel + Supabase, con despliegue alternativo Docker Compose/PostgreSQL; portabilidad solo con prueba real. | [ADR-001](../architecture/adr-001-deployment-portability.md) |
| DC-02 | Stack: Next.js + TypeScript, Tailwind, PostgreSQL + Drizzle con migraciones versionadas, Vitest, Playwright, Docker. Autenticación: Supabase Auth (revisión del 2026-10-28; antes Auth.js + Google). | [ADR-002](../architecture/adr-002-application-stack.md); bootstrap en pull request; [ADR-004](../architecture/adr-004-sesiones-autorizacion.md) rev. 2 |
| DC-03 | El botón «Datos CRM» (`crm_info`) crea la oportunidad automáticamente, sin confirmación; n8n enriquece con la API del sistema de origen cuando corresponde. | [crisp-alta-automatica-oportunidad.md](crisp-alta-automatica-oportunidad.md) (2026-10-23) |
| DC-04 | Excepción acotada: se puede modificar `workflow de Crisp existente (identificador omitido)`; no otros workflows. No sustituye la autorización operativa de responsable del producto. | Ídem; `CLAUDE.md` |
| DC-05 | **Revisión 2 (responsable del proyecto, 2026-10-28):** correo y contraseña con Supabase Auth; autorregistro solo para correos de la allowlist (rechazados antes de crear el usuario); la persona elige su contraseña tras verificar el correo; allowlist manual en Supabase con cinco entradas; roles `admin` y `user` asignados solo desde el backend; sin registro público ni Google. Sustituye a la revisión 1 (Google OAuth con el Workspace de la organización), descartada por falta de permisos de administración del Workspace. | [auth-email-allowlist.md](auth-email-allowlist.md) |
| DC-06 | Signup y compra en alcance; responsable del proyecto define origen y transporte. No bloquean pipeline ni seguimientos; sí la activación productiva. | [eventos-signup-compra-pendientes.md](eventos-signup-compra-pendientes.md) |
| DC-07 | Aceptación temporal de GHSA-67mh-4wv8-2f99 (dev), revisión 2026-11-23. | [sprint-000-evidence.md](../testing/sprint-000-evidence.md) |
| DC-08 | Guía visual basada en la identidad del sistema de origen. | [design-system.md](../architecture/design-system.md) (pull request) |
| DC-09 | Un prospecto sin cuenta en el sistema de origen puede registrarse desde Crisp. | Criterio de la especificación de Crisp y regla de la de eventos |
| DC-10 | **Principio de simplicidad:** entre dos soluciones que cumplen los requisitos, elegir la más sencilla de implementar, operar y mantener. Sin complejidad anticipada, pero conservando los controles esenciales de seguridad e integridad. Coincide con PRD-RST-005. | responsable del proyecto, 2026-10-24 (pull request) |
| DC-11 | **Crisp (antes R-07):** si la conversación ya está vinculada a una oportunidad, se reutiliza; si no, se crea una. Ante varias candidatas, regla determinista. Los duplicados se evitan con la referencia externa y una restricción única. | responsable del proyecto, 2026-10-24; detalle en [Esp. §7](01-especificacion-funcional.md#7-alta-desde-crisp) |
| DC-12 | **Atribución (antes R-08; revisada para cerrar P-14 y respetar PRD-RB-003):** cada compra confirmada se atribuye **como máximo a una** oportunidad del mismo contacto **creada antes de la fecha efectiva de compra** y **sin compra atribuida** (en el MVP, una compra atribuida por oportunidad). Prioridad: 1) la **abierta** más reciente; 2) si no hay abiertas elegibles, la **cerrada** más reciente; 3) sin oportunidad previa elegible, la compra queda **sin atribución** y nunca se crea una oportunidad retroactiva. Se mantienen la idempotencia, la restricción única por `sale_id` y el tratamiento de compras simultáneas. Un evento preliminar no es una compra confirmada. **Sin fecha efectiva no hay atribución automática**: la hora de recepción no la sustituye. | responsable del proyecto, 2026-10-24; [Esp. §8](01-especificacion-funcional.md#8-ventas-y-atribución) |
| DC-13 | **Ganada (antes R-10; revisada):** si la oportunidad elegida por DC-12 está abierta, el sistema la marca `ganada`. Si ya está cerrada, **conserva su etapa** y solo se registra la atribución. Los usuarios no marcan `ganada`. Los duplicados no producen efectos duplicados. Sin máquina de estados compleja. | responsable del proyecto, 2026-10-24; [Esp. §3](01-especificacion-funcional.md#3-oportunidades-etapas-y-transiciones) |
| DC-14 | **Autenticación de webhooks (antes R-14):** evaluar primero HMAC-SHA256 sobre el cuerpo exacto. Si en n8n exige un desarrollo desproporcionado, se usa en el MVP un token aleatorio robusto en un header sobre HTTPS. En ambos casos se mantienen la autenticación del emisor, la validación, la idempotencia y la protección de secretos. No se afirma que n8n soporte una opción sin verificarlo (P-15). | responsable del proyecto, 2026-10-24; [ADR-003](../architecture/adr-003-idempotencia-webhooks.md) |
| DC-15 | **Sesiones y permisos (enfoque de R-15/R-16):** sesiones de Supabase Auth validadas en servidor en cada petición (`getUser()`) más la fila activa de `public.users` (revisión del 2026-10-28; antes Auth.js con sesiones en PostgreSQL); solo los roles `admin` y `user`; permisos validados en servidor; sin motor configurable de permisos. | responsable del proyecto, 2026-10-24; [ADR-004](../architecture/adr-004-sesiones-autorizacion.md) |
| DC-16 | **Indicador de ventas atribuibles (antes R-20):** PRD-RF-014 sigue la definición de PRD-RB-003: cuenta las compras confirmadas con fecha efectiva cuyo contacto tenía alguna oportunidad creada antes, **aunque** la compra no pueda vincularse a una oportunidad por el límite del MVP de una compra por oportunidad (DC-12). Se desglosa en «con atribución» y «sin atribución» (por el límite o por identidad en revisión). | responsable del proyecto, 2026-10-24; [Esp. §9](01-especificacion-funcional.md#9-indicadores-del-dashboard) |
| DC-17 | **Altas escalonadas y riesgo residual aceptado (responsable del proyecto, 2026-10-28):** se mantiene el autorregistro restringido por allowlist (sin invitaciones manuales) y se acepta para el MVP el riesgo residual de prerregistro por terceros y de enumeración de la allowlist por la API. Mitigación: las direcciones se cargan una a una justo antes de que su dueño se registre (etapa 1: responsable del proyecto, `admin`; etapa 2: segundo `admin`; etapa 3: tres `user`), con comprobación posterior. La verificación del correo no elimina ese riesgo. | [auth §2.2 y §4.1](auth-email-allowlist.md#22-riesgo-residual-aceptado-dc-17-responsable-del-proyecto-2026-10-28) |

## 2. Recomendaciones técnicas pendientes de aprobación

| ID | Recomendación | Motivo | Detalle |
|---|---|---|---|
| R-01 | Etapas `nueva`, `contactada`, `en_negociacion`, `ganada`, `perdida`; estado derivado `abierta` / `ganada` / `perdida`. | Q-005. | [Esp. §3](01-especificacion-funcional.md#3-oportunidades-etapas-y-transiciones) |
| R-02 | Movimiento libre entre etapas abiertas. `perdida` es manual, exige motivo y puede reabrirse con nota **salvo que tenga una compra atribuida**. `ganada` la fija solo el sistema (DC-13) y es definitiva. Todo cambio queda en el historial. | Simplicidad (DC-10) y coherencia con DC-12/DC-13: una oportunidad con compra no vuelve a abrirse. | Esp. §3 |
| R-03 | «Seguimiento registrado» = actividad manual de un usuario. Los eventos de sistema no cuentan. | Q-009. | [Esp. §4](01-especificacion-funcional.md#4-seguimientos-actividades-y-próxima-fecha) |
| R-04 | Instantes en UTC y presentación en `America/Mexico_City`. Vencida: `próxima fecha < ahora`. Abandonada: `ahora ≥ referencia + 14 × 24 h`. | Q-010. | [Esp. §5](01-especificacion-funcional.md#5-reglas-temporales-vencida-abandonada-pendiente) |
| R-05 | Vencida, abandonada y pendiente solo en oportunidades abiertas. | Q-011. | Esp. §5 |
| R-06 | Identificadores normalizados únicos por tipo; prioridad `external_account_id` > email > teléfono; nunca por nombre; sin fusión automática. | Q-006. | [Esp. §6](01-especificacion-funcional.md#6-contactos-identidad-y-deduplicación) |
| R-09 | **Aprobada por responsable del proyecto (2026-11-08, sprint-011 S-2).** Conversión = oportunidad **con al menos una compra confirmada atribuida**, en cualquier etapa: `ganada`, o `perdida` que recibió la atribución (DC-13). Varias compras no cuentan como varias oportunidades convertidas. Se muestran desglosadas. | PRD-RF-011 sin definición; coherencia con DC-12. | [Esp. §9](01-especificacion-funcional.md#9-indicadores-del-dashboard) |
| R-11 | ~~Primer contacto = la oportunidad más antigua del contacto (`created_at`).~~ **Modificada por responsable del proyecto (2026-11-08, sprint-011 S-3):** la creación de una oportunidad no equivale al primer contacto real. En el MVP la métrica usa la primera oportunidad registrada del contacto y se llama «Tiempo desde la primera oportunidad registrada hasta la compra». | Q-009. | Esp. §9 |
| R-12 | Actividades sin fechas retroactivas e inmutables. | Métricas verificables. | Esp. §4 |
| R-13 | Sin borrado físico de contactos ni oportunidades en el MVP. | Historial. | Esp. §3 |
| R-15 | Duración de sesión: 8 h deslizantes, renovación cada 1 h. | Detalle de DC-15. | [ADR-004](../architecture/adr-004-sesiones-autorizacion.md) |
| R-16 | **Aprobada por responsable del proyecto (2026-11-09, sprint-012 A-1).** Tabla de permisos: ambos roles operan el pipeline; `admin` además gestiona usuarios (alta, desactivación y reactivación; el cambio de rol queda fuera de la interfaz del MVP, A-2) y consulta eventos de integración (solo lectura, A-3). | Detalle de DC-15. | [auth §5](auth-email-allowlist.md#5-roles-y-permisos) |
| R-17 | Vencida y abandonada calculadas al consultar, sin tareas programadas. | Portabilidad y DC-10. | [modelo-datos §5](../architecture/modelo-datos.md#5-reglas-calculadas-sin-tareas-programadas) |
| R-18 | Rutas `POST /api/webhooks/crisp`, `/api/webhooks/signup` y `/api/webhooks/purchase`. | Propuesta. | [Contratos](03-contratos-integracion.md) |
| R-19 | Teléfono en E.164; 10 dígitos sin prefijo se interpretan como +52. | Supuesto por mercado. | Esp. §6 |

R-07, R-08, R-10, R-14 y R-20 quedan sustituidas por DC-11 a DC-14 (DC-12 y DC-13 en su versión revisada) y DC-16. El enfoque de R-15/R-16 lo confirma DC-15 y solo su detalle sigue pendiente.

## 3. Decisiones pendientes

| ID | Pendiente | Responsable | Bloquea |
|---|---|---|---|
| P-01 | Correos de las cinco personas autorizadas y su rol (solo en el entorno seguro). **Definidos por responsable del proyecto el 2026-10-28** (dos `admin`, tres `user`); falta cargarlos en cada ambiente, fuera de Git. | responsable del proyecto | Login (día 3) |
| P-02 | ~~Valor real del claim `hd`.~~ **Obsoleto el 2026-10-28** (DC-05 rev. 2, sin Google). | — | — |
| P-03 | ~~Cliente OAuth y pantalla de consentimiento.~~ **Obsoleto el 2026-10-28** (DC-05 rev. 2); el correo transaccional pasa a P-17. | — | — |
| P-04 | Payload real de `crm_info`: campos, operador, ID de evento y timestamp. | Inspección autorizada | Contrato de Crisp |
| P-05 | Autorización de responsable del producto para modificar y activar `workflow de Crisp existente (identificador omitido)` en producción y para las lecturas de la API del sistema de origen que escriben en `datos de configuración de cuenta del sistema de origen`. | responsable del producto (vía responsable del proyecto) | Demo de Crisp (día 11) |
| P-06 | Origen y transporte de signup y compra, y aprobación de las rutas R-18. | responsable del proyecto | Integración productiva |
| P-07 | Semántica de compra: estados confirmados, reembolsos, recargas automáticas, ventas sin evento (#5040), moneda, importe y fecha efectiva (el payload observado no muestra una fecha). | responsable del proyecto / backend | Contrato de compra |
| P-08 | Aprobación de las recomendaciones `R-*` que siguen vigentes (R-01–R-06, R-09, R-11–R-13, R-15–R-19), en especial R-02 y R-09, ligadas a DC-12/DC-13. Cerradas: R-09 y R-11 (2026-11-08), R-16 (2026-11-09). | responsable del proyecto | Implementación |
| P-09 | Retención de los payloads minimizados (se recomiendan 90 días) y del registro de accesos. | responsable del proyecto | Privacidad |
| P-10 | Primer despliegue en Vercel, conexión a Supabase y elegibilidad de Vercel Hobby. | responsable del proyecto | Días 1 y 3 |
| P-11 | Aceptación de responsable del producto en GitHub (Q-004). | responsable del proyecto | PRD-PLA-002 |
| P-12 | Variantes del logo (claro/oscuro, isotipo) y tokens visuales faltantes. El logo oficial horizontal ya está en `main` (pull request, `docs/architecture/assets/mini-crm-logo.svg`). | Diseño | Cierre visual |
| P-13 | Si se aceptan eventos con `sandbox=true` en evaluación. | responsable del proyecto | Pruebas con n8n |
| P-14 | ~~Alcance de «ventas atribuibles» frente a DC-12.~~ **Cerrado el 2026-10-24:** responsable del proyecto revisa DC-12/DC-13 para respetar PRD-RB-003 (también se atribuyen compras a oportunidades cerradas previas). | — | — |
| P-15 | Verificar en **nuestra** instalación de n8n si se puede firmar con HMAC el cuerpo exacto que envía el nodo HTTP (por ejemplo, cuerpo en crudo y nodo Crypto) sin módulos ni nodos adicionales. Si no, usar el token (DC-14). | Desarrollador, en el diseño del workflow | Webhooks (día 11) |
| P-16 | ~~Compatibilidad de Auth.js y su adaptador Drizzle.~~ **Cerrado**: verificada en la PoC (pull request) y después obsoleto por DC-05 rev. 2. | — | — |
| P-17 | SMTP propio para confirmaciones y recuperación de contraseña en el MVP: proveedor, remitente y registros DNS (SPF/DKIM) en un dominio controlado. El SMTP por defecto de Supabase solo entrega a miembros del equipo del proyecto y a 2 correos por hora. Opciones en [smtp-mvp.md](../operations/smtp-mvp.md). | responsable del proyecto (y quien administre el DNS) | Login del MVP |
| P-18 | Portabilidad de Supabase Auth: GoTrue autoalojado en Docker Compose, demostrado con una prueba real (ADR-001). | Desarrollador | Portabilidad |
| P-19 | Protección contra abuso de `/signup`, `/forgot-password` y `/login` (CAPTCHA de Supabase con Turnstile o limitador propio) y efecto de los límites por IP de Supabase Auth cuando las llamadas salen del Worker (hallazgo H-3). | responsable del proyecto | Login del MVP |
| P-20 | Limpieza de los datos sintéticos (`[syn]`, oportunidades de control) que las pruebas dejan en el entorno de evaluación, que no pueden borrarse desde la aplicación (R-13, actividades inmutables). **Primera alternativa a evaluar:** reconstruir el entorno desde cero con las migraciones validadas en CI (base nueva, permisos, allowlist y despliegue), sin migrar datos de prueba. La purga controlada de datos marcados es solo una alternativa más y no se asume preferida. Registrado el 2026-11-02 ([Sprint 004, D-004-11](../planning/sprints/sprint-004.md#12-d7-parcial-y-abandonadas-en-d11-d-004-11)). | responsable del proyecto | Uso real del CRM (no bloquea los sprints) |

## 4. Contradicciones y divergencias detectadas

| # | Contradicción | Resolución |
|---|---|---|
| C-01 | Los README de carpeta decían «Reservada; fase no iniciada». | Estado actualizado. |
| C-02 | `03-traceability.md` decía que no había código. | Matriz actualizada. |
| C-03 | Q-002 y Q-003 estaban desactualizadas frente a la auditoría del 2026-10-21. | Tabla de estado en `02-open-questions.md`. |
| C-04 | La matriz de n8n proponía añadir ramas en workflow de signup de origen y 17, que son productivos (PRD-RST-002). | Conexión productiva en fase avanzada (P-05, P-06). |
| C-05 | La investigación proponía una ventana de atribución de N días; responsable del producto no la definió. | DC-12 no usa ventana. |
| C-06 | El README decía que la inspección de n8n estaba pendiente. | Corregido. |
| C-07 | El estado de ADR-002 decía «implementación pendiente de PR». | Actualizado. |
| C-08 | responsable del producto pide «crear o vincular» (PRD-RF-003); DC-03 dice «crea automáticamente». | DC-11: una conversación ya vinculada reutiliza su oportunidad; si no lo está, se crea una. Vincular otra conversación a una oportunidad existente queda como función avanzada. |
| C-09 | La pregunta de n8n sobre prospectos sin cuenta ya estaba resuelta. | DC-09. |
| C-10 | El checkpoint de `sprint-000-evidence.md` describe el pull request en borrador. | Se conserva como histórico. |
| C-11 | PRD-RB-003 considera atribuible la compra de un contacto «que tenía una oportunidad registrada antes», sin exigir que estuviera abierta; la primera versión de DC-12 sí lo exigía. | **Resuelto (P-14 cerrado):** DC-12 revisada admite oportunidades cerradas previas sin cambiar su etapa (DC-13). |
| C-12 | Con el límite del MVP de una compra atribuida por oportunidad, una recompra de un contacto cuyas oportunidades previas ya tienen compra queda sin atribución, aunque PRD-RB-003 la consideraría atribuible. | **Resuelto (C-12 cerrada):** DC-16. El indicador sigue PRD-RB-003 y el vínculo con la oportunidad conserva el límite del MVP. |
