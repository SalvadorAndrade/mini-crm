# Criterios de aceptación del Mini CRM

**Estado:** propuesta para revisión. Cada criterio es verificable, cita sus requisitos `responsable del producto-*` y la regla aplicada, e indica el nivel de prueba previsto. Una prueba planificada no equivale a una prueba ejecutada ([03-traceability.md](../requirements/03-traceability.md)).

**Niveles de prueba:**
- `U`: unitaria (Vitest).
- `I`: integración con PostgreSQL real (Docker).
- `E`: E2E (Playwright).
- `D`: demostración en la URL desplegada (PRD-OPE-003).

Datos siempre sintéticos.

## Acceso (PRD-RNF-001, DC-05)

| ID | Criterio | Regla | Prueba |
|---|---|---|---|
| AC-AUTH-01 | Una persona de la allowlist se registra con su correo, confirma el enlace, elige su contraseña, inicia sesión y ve el pipeline. | DC-05 | E, D |
| AC-AUTH-02 | Un correo fuera de la allowlist no puede registrarse (no se crea usuario en Supabase Auth); un correo sin confirmar, un usuario de Supabase Auth sin fila activa vinculada o un prerregistro con contraseña de un tercero no acceden al CRM. Los mensajes no revelan si un correo está autorizado. | DC-05 | U, I, E |
| AC-AUTH-03 | Desactivar a un usuario o cerrar su sesión invalida el acceso: su siguiente petición devuelve 401 o redirige al login, incluso reproduciendo la cookie anterior. | R-15 | I, E |
| AC-AUTH-04 | Sin sesión, las páginas redirigen al login y las API internas responden 401; un `user` en una función de `admin` recibe 403. | R-16 | I, E |
| AC-AUTH-05 | Una petición de mutación con un `Origin` ajeno es rechazada. | [auth §6](auth-email-allowlist.md#6-sesiones-cookies-csrf-y-revocación) | I |

## Oportunidades y pipeline (PRD-RF-001, PRD-RF-002, PRD-DEM-002)

| ID | Criterio | Regla | Prueba |
|---|---|---|---|
| AC-OPP-01 | Crear, editar y consultar una oportunidad persiste los cambios, que siguen visibles tras cerrar sesión y volver a entrar. | PRD-RF-015 | E, D |
| AC-OPP-02 | Toda nueva oportunidad empieza en `nueva`; mover entre etapas abiertas genera una actividad de sistema con la etapa anterior y la nueva. | R-01, R-02 | I |
| AC-OPP-03 | Cerrar como `perdida` sin motivo es rechazado; con motivo, se registra `lost_at` y se borra la próxima fecha. Reabrir una `perdida` exige nota y la deja en `contactada`; reabrir una `perdida` con compra atribuida es rechazado. | R-02 | I |
| AC-OPP-04 | Un usuario no puede marcar una oportunidad como `ganada` ni modificar o reabrir una `ganada`: la petición es rechazada y no cambia nada. | DC-13, R-02 | I |
| AC-OPP-05 | Asignar o reasignar el responsable a un usuario activo queda registrado; asignarlo a uno inactivo es rechazado. | R-16 | I |
| AC-OPP-06 | Dos ediciones simultáneas de la misma oportunidad no se sobrescriben en silencio: la segunda recibe un conflicto. | [modelo-datos §6](../architecture/modelo-datos.md#6-transacciones-y-concurrencia) | I |

## Seguimientos y reglas temporales (PRD-RF-005–007, PRD-RB-001/002, PRD-DEM-003)

| ID | Criterio | Regla | Prueba |
|---|---|---|---|
| AC-FUP-01 | Registrar una actividad manual actualiza `last_followup_at`; una actividad de sistema no lo hace. | R-03 | I |
| AC-FUP-02 | Fijar una próxima fecha en el pasado es rechazado. | Esp. §4 | U, I |
| AC-FUP-03 | Con `next_contact_at = ahora − 1 s` la oportunidad es vencida; con `= ahora` no lo es. | PRD-RB-001, R-04 | I, E |
| AC-FUP-04 | Con una referencia de `ahora − 14 d` la oportunidad es abandonada; con `ahora − 14 d + 1 s` no lo es. Sin seguimientos, la referencia es `created_at`. | PRD-RB-002, R-04 | I, E |
| AC-FUP-05 | Las oportunidades `ganada` y `perdida` nunca aparecen como vencidas, abandonadas ni pendientes. | R-05 | I |
| AC-FUP-06 | Los listados de vencidas, abandonadas y pendientes coinciden con las reglas sobre un conjunto sintético con casos límite, sin ejecutar ninguna tarea programada. | R-17 | I, D |

Nota (2026-11-02): la clasificación temporal y la validación de «fecha futura» usan el instante de PostgreSQL y solo existen en SQL ([Sprint 004, D-004-1, D-004-10 y D-004-13](../planning/sprints/sprint-004.md#6-decisiones-aprobadas-por-responsable-del-proyecto-2026-11-02)). Por eso la columna «Prueba» cambia: AC-FUP-02 de «U» a «U, I» (formato en unitarias; rechazo de fechas no futuras en integración), AC-FUP-03 y AC-FUP-04 de «U» a «I, E» y AC-FUP-05 de «U, I» a «I». El texto de los criterios no cambia.

## Contactos e identidad (PRD-RF-004, PRD-RF-009)

| ID | Criterio | Regla | Prueba |
|---|---|---|---|
| AC-CON-01 | `Ana@Example.com ` y `ana@example.com` resuelven al mismo contacto. | R-06 | U |
| AC-CON-02 | Dos eventos concurrentes con el mismo correo nuevo crean un solo contacto. | R-06 | I |
| AC-CON-03 | Un evento cuyos identificadores apuntan a contactos distintos queda como `needs_review` sin reasignar identificadores ni fusionar contactos. | R-06 | I |
| AC-CON-04 | Dos contactos con el mismo nombre y sin identificadores comunes no se fusionan. | R-06 | U |

## Crisp (PRD-RF-003, PRD-RF-004, PRD-DEM-001, PRD-RNF-004)

| ID | Criterio | Regla | Prueba |
|---|---|---|---|
| AC-CRP-01 | Un evento `crm_info` válido y autenticado de una conversación no vinculada crea un contacto y una oportunidad en `nueva`, origen `crisp`, con el `crisp_session_id` consultable desde la ficha. | DC-03, DC-11 | I, D |
| AC-CRP-02 | Enviar el mismo evento 3 veces, o en paralelo, deja una sola oportunidad para esa conversación. | DC-11, DC-14 | I |
| AC-CRP-03 | Un evento de una conversación ya vinculada reutiliza su oportunidad aunque esté `perdida` o `ganada`: responde `duplicate` con ese ID y no crea otra. | DC-11 | I |
| AC-CRP-04 | Una conversación nueva de un contacto existente crea otra oportunidad del mismo contacto, sin duplicarlo. | DC-11, R-06 | I |
| AC-CRP-05 | Con `enrichment.status = error` o `not_found` la oportunidad se crea igualmente y el contacto queda como prospecto. | DC-09 | I |
| AC-CRP-06 | Una credencial inválida (firma o token, según P-15) o un timestamp fuera de tolerancia devuelve 401 sin ningún efecto. | DC-14 | I |

## Signup y compra (PRD-RF-008, PRD-RF-009, PRD-DEM-004, PRD-DEM-005, PRD-RNF-004)

| ID | Criterio | Regla | Prueba |
|---|---|---|---|
| AC-SGN-01 | Un signup sintético de un contacto existente le asigna `external_account_id` y `signed_up_at` y lo marca como `registrado`, con una actividad de sistema en sus oportunidades abiertas. | Contrato §2 | I, D |
| AC-SGN-02 | Repetir el mismo signup no cambia nada y responde `duplicate`. | DC-14, ADR-003 | I |
| AC-PUR-01 | Una compra confirmada de un contacto con una oportunidad abierta creada antes de la fecha efectiva crea una venta y una atribución, y pasa la oportunidad a `ganada` con `won_at` igual a la fecha de la compra. | DC-12, DC-13 | I, D |
| AC-PUR-02 | La misma compra enviada 5 veces, o en paralelo, deja una venta, una atribución y una conversión. | DC-12, DC-14 | I, D |
| AC-PUR-03 | Una compra `pending_review` no atribuye ni gana. Si después llega la `confirmed` del mismo `sale_id`, cuenta una sola vez. Una `pending_review` que llega después de la confirmada no la degrada. | DC-12 | I |
| AC-PUR-04 | Una compra anterior a toda oportunidad del contacto queda sin atribución, aunque la oportunidad se registre después, y no se crea ninguna oportunidad. | DC-12 | U, I |
| AC-PUR-05 | Con varias oportunidades abiertas elegibles, se atribuye a la de `created_at` más reciente (empate: menor ID), aunque exista una cerrada más reciente. | DC-12 | U |
| AC-PUR-06 | Si el contacto solo tiene oportunidades cerradas previas sin compra, la compra se atribuye a la cerrada más reciente. Una `perdida` **sigue `perdida`** con su `lost_at` y su motivo, sin `won_at`, y la compra cuenta en conversiones y ventas atribuibles. | DC-12, DC-13, PRD-RB-003 | U, I |
| AC-PUR-07 | Una segunda compra del mismo contacto excluye las oportunidades que ya tienen compra: se atribuye a la siguiente elegible según la prioridad y, si no queda ninguna, queda sin atribución. Ninguna oportunidad tiene más de una compra atribuida. | DC-12 | I |
| AC-PUR-08 | Una compra confirmada cuya identidad de contacto está en conflicto se registra sin atribución y el evento queda `needs_review`. | DC-12, R-06 | I |
| AC-PUR-09 | Una compra confirmada sin importe o moneda se rechaza con 400 sin ningún efecto. | DC-12 | I |
| AC-PUR-10 | Dos compras confirmadas concurrentes del mismo contacto con una sola oportunidad elegible producen una atribución y una venta sin atribuir, sin errores de integridad visibles. | DC-12, modelo §6 | I |
| AC-PUR-11 | Una compra confirmada sin fecha efectiva se registra **sin atribución**, sin marcar `ganada` y con el evento `needs_review`; la hora de recepción no se usa como fecha. | DC-12 | I |

## Dashboard (PRD-RF-010–014, PRD-DEM-006)

| ID | Criterio | Regla | Prueba |
|---|---|---|---|
| AC-DSH-01 | Sobre un conjunto sintético con valores esperados calculados a mano, los indicadores coinciden exactamente. | Esp. §9 | I |
| AC-DSH-02 | Tras procesar en la demo un signup y una compra repetidos, los indicadores reflejan una sola conversión y una sola venta atribuible. | PRD-DEM-005/006 | D |
| AC-DSH-03 | Una compra atribuida a una oportunidad `perdida` cuenta en conversiones (desglose «`perdida` con compra»), en ventas atribuibles, en el tiempo hasta la compra y en los seguimientos hasta convertir, y la oportunidad no cambia de etapa. | DC-12, DC-13, R-09 | I |
| AC-DSH-04 | Una recompra sin atribución por el límite de una por oportunidad, de un contacto con oportunidades previas, cuenta en ventas atribuibles («sin atribución») pero no crea una conversión nueva. Una compra sin fecha efectiva (desde el Sprint 014, venta `pending_review`) no cuenta en ventas ni en la conversión y aparece en el contador «Compras por validar» de Inicio, con enlace a la revisión para admin. | DC-16, PRD-RB-003 | I |

## Operación (PRD-RNF-002/003/005, PRD-DEM-007, DC-01)

| ID | Criterio | Regla | Prueba |
|---|---|---|---|
| AC-OPS-01 | La aplicación desplegada responde sin intervención del desarrollador después de un reinicio del servicio. | PRD-RNF-005 | D |
| AC-OPS-02 | El README documenta el arranque, las variables, el modelo de datos y las decisiones; un tercero levanta el entorno con Docker Compose siguiéndolo. | PRD-RNF-002, DC-01 | I (smoke) |
| AC-OPS-03 | Existe un conjunto de datos de demo sintético que se carga de forma explícita, nunca automática en el despliegue. | PRD-RNF-003 | I |
| AC-OPS-04 | La aplicación es accesible desde los equipos del personal con login. | PRD-DEM-007 | D |

## Demo final (PRD-DEM-001–007)

Secuencia de aceptación de extremo a extremo en la URL desplegada:

| Paso | Criterio |
|---|---|
| 1 | Una conversación de Crisp crea una oportunidad (AC-CRP-01). |
| 2 | Se administra en el pipeline (AC-OPP-01–05). |
| 3 | Se registran seguimientos y se ven vencidas y abandonadas (AC-FUP-06, con datos de demo). |
| 4 | Un signup actualiza al prospecto (AC-SGN-01). |
| 5 | Una compra repetida cuenta como una conversión y la oportunidad queda `ganada` (AC-PUR-01, AC-PUR-02). |
| 6 | El dashboard lo refleja (AC-DSH-02). |

Los pasos 4 y 5 usan eventos sintéticos autenticados (DC-14) mientras la integración productiva siga en fase avanzada.
