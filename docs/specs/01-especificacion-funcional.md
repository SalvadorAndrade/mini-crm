# Especificación funcional consolidada del Mini CRM

**Estado:** propuesta para revisión; no autoriza implementación.

**Origen de cada regla** ([registro](00-registro-decisiones.md)):
- `responsable del producto-*`: requisitos de responsable del producto ([01-product-directives.md](../requirements/01-product-directives.md)).
- `DC-*`: decisiones confirmadas por responsable del proyecto.
- `R-*`: recomendaciones pendientes de aprobación.

**Principio rector (DC-10, PRD-RST-005):** entre dos soluciones que cumplen los requisitos, se elige la más sencilla de implementar, operar y mantener, sin renunciar a los controles de seguridad e integridad.

## 1. Alcance

**Objetivo (PRD-BIZ-002):** que ninguna oportunidad comercial se pierda por falta de seguimiento. El CRM:
- Registra contactos y oportunidades, sus seguimientos y su próxima fecha.
- Recibe oportunidades desde Crisp y eventos de signup y compra.
- Mide conversiones y ventas atribuibles.

**Fuera de alcance:**
- CRM comercial completo (PRD-DEC-004).
- Envío de mensajes a clientes.
- Automatización de follow-ups con LLM.
- Modificación de workflows existentes (PRD-RST-002, salvo DC-04).
- Cambios en la API del sistema de origen o en el core.

## 2. Actores y entidades

| Entidad | Descripción | Requisitos |
|---|---|---|
| Usuario | Miembro autorizado del equipo (`admin` o `user`). | PRD-RNF-001, DC-05 |
| Contacto | Persona o empresa, prospecto o cliente registrado; tiene identificadores normalizados. | PRD-RF-004, PRD-RF-009 |
| Oportunidad | Posibilidad comercial de un contacto: etapa, estado, responsable, próxima fecha, origen y, si viene de Crisp, la referencia a la conversación. | PRD-RF-001–004 |
| Actividad | Hecho fechado de una oportunidad: seguimiento manual o evento de sistema. | PRD-RF-005 |
| Venta | Compra recibida por integración, con estado `pending_review` o `confirmed`. | PRD-RF-008, PRD-RF-014 |
| Atribución | Relación de una venta confirmada con una sola oportunidad. | PRD-RB-003, DC-12 |
| Evento de integración | Registro idempotente de cada evento recibido. | PRD-RNF-004 |

## 3. Oportunidades, etapas y transiciones

**Etapas (R-01):**

| Etapa | Estado derivado | Significado |
|---|---|---|
| `nueva` | abierta | Recién creada. Etapa inicial siempre. |
| `contactada` | abierta | Hubo al menos un contacto comercial. |
| `en_negociacion` | abierta | Propuesta, cotización o negociación en curso. |
| `ganada` | ganada | Estaba abierta cuando se le atribuyó una compra confirmada (DC-13). La fija solo el sistema. |
| `perdida` | perdida | Cerrada sin éxito; exige motivo. |

**Transiciones (R-02, DC-13).** No hay una máquina de estados explícita: solo estas reglas.

| Desde | Hacia | Quién / condición | Registro |
|---|---|---|---|
| — | `nueva` | Alta manual o desde Crisp. | Actividad de sistema «creada» con su origen. |
| Abierta | Otra abierta | Usuario; libre. | Actividad de sistema con etapa anterior y nueva. |
| Abierta | `perdida` | Usuario, con motivo obligatorio. | `lost_at`, motivo; actividad de sistema. |
| `perdida` | `contactada` | Usuario, con nota obligatoria (reapertura), **solo si no tiene compra atribuida**. | Se limpia `lost_at`; actividad de sistema. |
| Abierta | `ganada` | **Solo el sistema**, al atribuirle una compra confirmada (§8). Un usuario no puede marcarla. | `won_at = occurred_at` de la compra; actividad de sistema. |
| Cerrada | (sin cambio) | El sistema le atribuye una compra (§8): **conserva su etapa**, `won_at` y `lost_at`. | Solo la atribución. |
| `ganada` | — | Definitiva en el MVP: no se reabre ni se cambia. | — |

- Al cerrar una oportunidad (`ganada` o `perdida`) se borra su próxima fecha.
- **Responsable:**
  - Usuario activo o «sin asignar».
  - Cualquier usuario puede asignar o reasignar (R-16); el cambio queda registrado.
  - No se infieren responsables.
- **Campos mínimos:** título, contacto, etapa, responsable, próxima fecha, origen (`manual` / `crisp`), `crisp_session_id` si existe, fechas de creación y cierre, y motivo de pérdida.
- **Borrado:** no hay borrado físico en el MVP (R-13).

## 4. Seguimientos, actividades y próxima fecha

- **Tipos de actividad manual:** `nota`, `llamada`, `correo`, `mensaje`, `reunion`, `otra`. Texto obligatorio; pueden fijar una próxima fecha.
- **Actividades de sistema:** creación, cambio de etapa, asignación, signup recibido, compra atribuida o ganada, reapertura y reutilización desde Crisp.
- **Seguimiento registrado (R-03):** cualquier actividad manual. Las de sistema no cuentan.
- **Marca de tiempo (R-12):** `occurred_at` es el momento del registro, sin fechas retroactivas. Las actividades son inmutables.
- **Próxima fecha de contacto (PRD-RF-006):**
  - Fecha y hora en `America/Mexico_City`, guardada como instante.
  - Al fijarla debe ser futura. Puede quitarse.
  - Cambiarla sin una actividad manual no cuenta como seguimiento.
- `last_followup_at` = `occurred_at` de la última actividad manual.

## 5. Reglas temporales: vencida, abandonada, pendiente

Solo sobre oportunidades **abiertas** (R-05), con `ahora` = instante de la consulta (R-17).

| Indicador | Regla | Fuente |
|---|---|---|
| **Vencida** | `next_contact_at IS NOT NULL` y `next_contact_at < ahora`. | PRD-RB-001 + R-04 |
| **Abandonada** | `ahora ≥ referencia + 14 × 24 h`, con `referencia = last_followup_at` o, si no hay seguimientos, `created_at`. | PRD-RB-002 + R-04 |
| **Pendiente** | `next_contact_at ≥ ahora`. | PRD-RF-007 + R-05 |
| **Sin programar** | Sin `next_contact_at`; se muestra como alerta. | Recomendación |

Una oportunidad puede estar vencida y abandonada a la vez.

## 6. Contactos, identidad y deduplicación

- **Datos:** nombre, empresa, correos, teléfonos, `external_account_id`, tipo (`prospecto` o `registrado`, derivado), `signed_up_at` y `first_contact_at`.
- **Normalización:**
  - Correo: recortado y en minúsculas.
  - Teléfono: E.164 (R-19).
  - `external_account_id`: sin cambios.
- **Unicidad (R-06):** cada identificador normalizado pertenece a un solo contacto.
- **Orden de identificación:**
  1. Contacto de la oportunidad ya vinculada a la conversación de Crisp (solo eventos de Crisp).
  2. `external_account_id`.
  3. Correo.
  4. Teléfono.
  - Nunca se identifica por nombre.
  - Si no hay coincidencia, se crea un contacto.
- **Conflicto:** si los identificadores apuntan a contactos distintos:
  - Se usa la coincidencia de mayor prioridad, sin reasignar identificadores.
  - El evento queda `needs_review`.
  - No hay fusión automática.
  - En una compra con conflicto **no se atribuye** la venta (§8): la atribución exige un contacto inequívoco.
- **Riesgo heredado:** la búsqueda por correo de la API del sistema de origen puede devolver otro usuario (L3). n8n envía `external_account_id` solo si el correo coincide.

## 7. Alta desde Crisp

Flujo (DC-03): «Datos CRM» → `crm_info` → n8n (`workflow de Crisp existente (identificador omitido)`, DC-04, sujeto a P-05) → CRM. Contrato: [03-contratos-integracion.md §1](03-contratos-integracion.md#1-crisp--datos-crm).

**Regla (DC-11):**

| Situación | Resultado |
|---|---|
| La conversación (`crisp_session_id`) ya está vinculada a una oportunidad | Se **reutiliza** esa oportunidad, en cualquier etapa; no se crea otra. Respuesta `duplicate` con su ID y su etapa. Si está `perdida`, un usuario puede reabrirla a mano. |
| La conversación no está vinculada | Se **crea** una oportunidad en `nueva`, origen `crisp`, vinculada a la conversación. El contacto se identifica o se crea (§6). |
| Varias oportunidades candidatas | En el MVP, la restricción única sobre `crisp_session_id` permite **como máximo una** oportunidad por conversación, así que no hay varias candidatas. Si en el futuro se permitiera vincular una conversación a varias (función avanzada), se elegiría la **abierta más reciente** (`created_at`, desempate por menor ID); sin abierta, la más reciente. |
| El enriquecimiento falló o no encontró usuario | Se crea igualmente; el contacto queda como prospecto (DC-09). |
| El operador es un usuario activo identificable | Se asigna como responsable; si no, queda sin asignar. |

- Otra conversación del mismo contacto crea **otra** oportunidad del mismo contacto. No se vincula automáticamente a una existente (DC-10, DC-11).
- Los duplicados se evitan con la referencia externa (`crisp_session_id`) y su restricción única, además de la idempotencia del evento.

## 8. Ventas y atribución

**Venta:**
- Solo una compra `confirmed` puede atribuirse.
- Un evento preliminar (`pending_review`) se registra pero **no** se considera confirmado (DC-12).
- No se inventan datos: una compra confirmada sin importe o moneda se rechaza; una sin fecha efectiva se registra **sin atribución** y queda en revisión (contrato §3).
- La misma transacción (`sale_id`) se registra una sola vez: identificador estable y restricción única.

**Regla de atribución (DC-12, revisada para respetar PRD-RB-003).** Se aplica al confirmarse cada compra; en el MVP con eventos sintéticos y en la fase productiva con eventos reales:
1. **Requisito previo:** la compra tiene fecha efectiva (`occurred_at`) y el contacto es inequívoco (§6). Si falta la fecha, **no hay atribución automática**: la venta se registra sin atribución y el evento queda `needs_review` (contrato §3); la hora de recepción no la sustituye. Si hay conflicto de identidad, tampoco se atribuye.
2. **Elegibles:** oportunidades del mismo contacto con `created_at < occurred_at` y **sin compra atribuida** (límite del MVP: una compra por oportunidad).
3. **Selección**, con desempate por menor ID:
   1. La **abierta** con `created_at` más reciente.
   2. Si no hay abiertas elegibles, la **cerrada** (`ganada` o `perdida`) con `created_at` más reciente.
4. Si no hay elegibles, la venta queda **sin atribución**. **Nunca** se crea una oportunidad retroactiva.

**Efecto (DC-13)**, en la misma transacción:
- **Elegida abierta:** pasa a `ganada` con `won_at = occurred_at`.
- **Elegida cerrada:** conserva su etapa y sus fechas de cierre; solo se crea la atribución.
  - En el MVP la cerrada elegible es en la práctica una `perdida`: toda `ganada` ya tiene su compra atribuida y queda excluida.
  - Una `perdida` con compra atribuida no se puede reabrir (R-02).
- Los eventos repetidos son `duplicate` y no repiten efectos.

**Compras posteriores y simultáneas:**
- Una segunda compra del mismo contacto excluye las oportunidades que ya tienen compra y aplica la misma prioridad sobre las restantes. Si no queda ninguna, la compra queda sin atribución; el indicador de ventas atribuibles la sigue contando según PRD-RB-003 (DC-16, §9).
- La atribución múltiple por oportunidad (recompras, LTV) es una función avanzada y no se implementa ahora.
- Las compras del mismo contacto se procesan en serie mediante un bloqueo por contacto (modelo §6). El resultado depende del orden de procesamiento cuando compiten por las mismas oportunidades; es un límite aceptado por DC-10.
- La elegibilidad se evalúa al procesar y no se recalcula después.

## 9. Indicadores del dashboard

Filtro por periodo, con días en `America/Mexico_City`. Todo se calcula sobre datos persistidos (PRD-DEM-006).

| Indicador | Definición | Requisito |
|---|---|---|
| Oportunidades generadas | Oportunidades con `created_at` en el periodo, por origen. | PRD-RF-010 |
| Conversiones | Oportunidades del periodo **con una compra atribuida**, en cualquier etapa (R-09), y su tasa sobre las generadas. Se desglosan en `ganada` y «`perdida` con compra». | PRD-RF-011 |
| Tiempo desde la primera oportunidad registrada hasta la compra | Para cada compra atribuida: `occurred_at` de la compra menos el `created_at` de la oportunidad más antigua del contacto (R-11 modificada: no se llama «primer contacto»). Mediana y promedio. Incluye las atribuidas a oportunidades cerradas. | PRD-RF-012 |
| Seguimientos hasta convertir | Para cada oportunidad con compra atribuida: actividades manuales con `occurred_at` anterior a la compra. Mediana y promedio. | PRD-RF-013 |
| Ventas atribuibles | Compras confirmadas **con fecha efectiva** cuyo contacto tenía al menos una oportunidad creada antes de esa fecha (PRD-RB-003, DC-16): número e importe por moneda. Se desglosan en «con atribución», incluidas las de oportunidades cerradas, y «sin atribución» (por el límite de una por oportunidad o por identidad en revisión). Se compara con el total de compras confirmadas. Las compras sin fecha efectiva se cuentan aparte como «pendientes de revisión». | PRD-RF-014 |
| Vencidas / abandonadas / pendientes | Conteos actuales con enlace al listado. | PRD-RF-007 |

## 10. Funcionalidad inicial frente a avanzada

| Inicial (MVP, demo del día 15) | Avanzada (posterior; requiere aprobación) |
|---|---|
| Login con correo y contraseña (Supabase Auth), registro restringido a la allowlist y roles fijos | Motor de permisos configurable (descartado por DC-15) |
| Contactos con deduplicación por identificadores | Fusión manual de contactos y resolución de conflictos |
| Pipeline: alta, edición, etapas, responsable y cierre como perdida | Kanban con arrastrar y soltar, campos personalizados |
| Actividades, próxima fecha y listados de vencidas, abandonadas y pendientes | Recordatorios y notificaciones |
| Alta y reutilización desde Crisp (una oportunidad por conversación) | Vincular varias conversaciones a una oportunidad; resumen con LLM (PRD-DEC-003) |
| Receptores de signup y compra probados con eventos sintéticos | **Conexión productiva** de signup y compra (P-05, P-06) |
| Atribución a una oportunidad previa (abierta o cerrada), una compra por oportunidad, y dashboard | Atribución múltiple o recompras; ganada por ventas sin evento (#5040); reembolsos; varias monedas |
| Datos de demo sintéticos (PRD-RNF-003) | Reproceso de eventos desde la interfaz, exportaciones |
| README con arranque, variables, modelo y decisiones (PRD-RNF-002) | Relación con CRM externo |

## 11. Requisitos no funcionales aplicables

- **PRD-RNF-005:** funciona sin el desarrollador y sin procesos programados (R-17).
- **PRD-RF-015:** todo se persiste en PostgreSQL y se consulta desde la interfaz.
- **Accesibilidad e identidad visual:** según [design-system.md](../architecture/design-system.md).
- **Privacidad:** [modelo-datos.md §8](../architecture/modelo-datos.md#8-privacidad-errores-observabilidad-y-recuperación).

Criterios verificables: [02-criterios-aceptacion.md](02-criterios-aceptacion.md).
