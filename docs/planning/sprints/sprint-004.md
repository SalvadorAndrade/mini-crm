# Sprint 004 — Seguimientos y alertas

**Estado:** **PUBLICADO (fase B técnica, 2026-11-03); PENDIENTE EL RECORRIDO S004-AC-16.** Merge del pull request (`7a50fd4`), `0003` en Supabase alojado y despliegue `SERVICE_OR_DEPLOYMENT_ID_REDACTED`, con autorización individual de responsable del proyecto en cada paso; detalle en [sprint-004-evidence.md](../../testing/sprint-004-evidence.md#fase-b--publicación-2026-11-03). Plan aprobado (D-004-1…14, pull request, `0a42fce`) e implementación autorizada por responsable del proyecto el 2026-11-02 en `feature/004-seguimientos`; checkpoints en §15. La autorización de implementación **no** cubría migraciones o SQL en Supabase alojado, despliegues en Render, la creación de las oportunidades de control en la URL (§12.2), carga de datos de demo, purgas ni el merge; cada uno requiere autorización individual (§10).
**Base:** `main` @ `0d32949` (pull request; Sprint 003 publicado: pull request `c11df8e`, desplegado en Render, migración `0002` aplicada). **Plan maestro:** [§1](../plan-maestro-sprints.md#1-secuencia-de-sprints) (fila 004), [§5](../plan-maestro-sprints.md#5-recomendaciones-r--que-requieren-decisión-por-sprint) (R-03, R-04, R-05, R-12, R-17).
**Hito asociado:** **D7, martes 2026-11-10** — «crea, edita y mueve oportunidades; registra seguimientos; ve vencidas y abandonadas (con datos sintéticos de fechas anteriores, cargados por script)». **Rama de implementación prevista:** `feature/004-seguimientos`.

## 1. Objetivo demostrable

Con su cuenta autorizada, una persona del equipo puede, en la URL desplegada:
1. registrar en una oportunidad una **actividad manual** (`nota`, `llamada`, `correo`, `mensaje`, `reunion`, `otra`) con texto, que aparece en el historial con autor y fecha y actualiza «Último seguimiento»;
2. fijar, cambiar o quitar la **próxima fecha de contacto** (hora de `America/Mexico_City`; una fecha que no sea futura se rechaza);
3. **cerrar como `perdida`** con motivo obligatorio y **reabrir** una `perdida` con nota obligatoria (vuelve a `contactada`);
4. ver en **Seguimientos** las listas de **vencidas, abandonadas, pendientes y sin programar**, filtrables por responsable, calculadas al consultar (sin tareas programadas);
5. ver en cada tarjeta del pipeline la próxima fecha y el estado (vencida, abandonada, sin programar).

Además, el sprint entrega un **script de datos de demo `[syn-demo]`** y un **procedimiento de purga controlada**, probados solo en local y CI (D-004-8); no se usan en Supabase alojado.

**Alcance de D7 (D-004-11):** D7 es una **validación parcial**: responsable del producto comprueba en vivo, con su cuenta y datos que crea en ese momento, los puntos 1–5 salvo «Abandonadas», que en D7 se acredita con pruebas de integración y E2E en CI. La comprobación de «Abandonadas» en la URL se traslada a **D11** (§12). Es una desviación expresa del compromiso original de D7 del plan maestro y se comunica a responsable del producto por adelantado (PRD-OPE-005, §12.4).

### Trazabilidad

| Elemento | IDs |
|---|---|
| Requisitos | PRD-RF-002 (cierre y reapertura: etapas), PRD-RF-005, PRD-RF-006, PRD-RF-007, PRD-RB-001, PRD-RB-002, PRD-PLA-004 (completa con el 003; abandonadas en la URL en D11, D-004-11), PRD-DEM-002 (tarjeta), PRD-DEM-003, PRD-RNF-003 (datos de demo), PRD-OPE-003 (probar en la URL), PRD-OPE-005 (aviso anticipado de la desviación de D7) |
| Decisiones | DC-10, DC-13 (ningún usuario marca ni modifica `ganada`); DC-05 rev. 2 y DC-15 sin cambios |
| Recomendaciones decididas | R-03, R-04, R-05, R-12, R-17 (D-004-1); resto de R-02 (perdida y reapertura, ya aprobada en D-003-1) |
| Criterios del producto | AC-FUP-01…06, AC-OPP-03 (**salvo** la cláusula de compra atribuida, D-004-3), AC-OPP-04 (resto), AC-OPP-06 (acciones nuevas), AC-OPS-03 (datos de demo), AC-AUTH-04/05 (rutas y acciones nuevas) |
| Definiciones aprobadas por responsable del proyecto sin criterio AC previo | «Pendiente» (`next_contact_at ≥ ahora`; responsable del producto no la definió, es la interpretación de Esp. §5) y «Sin programar» (Esp. §5, recomendación) — D-004-7 |
| Ampliación menor de la especificación | Actividad de sistema `next_contact_changed` (Esp. §4 no la lista) — D-004-5 |
| Limitación explícita | AC-OPP-03: «reabrir una `perdida` con compra atribuida es rechazado» se implementa en el **Sprint 008** (D-004-3) |
| Cambio en el tipo de prueba | En [criterios](../../specs/02-criterios-aceptacion.md), sin cambiar su texto: AC-FUP-02 «U» → «U, I», AC-FUP-03 y AC-FUP-04 «U» → «I, E» (D-004-13), AC-FUP-05 «U, I» → «I»; consecuencia de que la clasificación y la validación de fecha futura solo existen en SQL |
| Pendiente nuevo | **P-20**: limpieza de los datos sintéticos del entorno de evaluación antes del uso real ([registro](../../specs/00-registro-decisiones.md)); no bloquea este sprint |
| Fuera de este sprint | Indicadores del Inicio (011); compras, atribución y `ganada` por el sistema (007–008); Crisp (005–006); gestión de usuarios (012) |
| ADR y guías | ADR-001, ADR-002, ADR-004; [modelo-datos §3–§6](../../architecture/modelo-datos.md), [design-system](../../architecture/design-system.md), [ux-ui-language](../../architecture/ux-ui-language.md) |
| Pendientes relacionados | P-01, P-17 (bloquean solo la validación de responsable del producto), P-11 (no bloquea D7) — §11; P-12 (sin sombras ni fondos semánticos); P-20 (limpieza antes del uso real) |

## 2. Estado de partida y lo que se preserva

Comprobado en `main` @ `0d32949`:

- **Esquema:** `opportunities` sin `next_contact_at`, `last_followup_at`, `lost_reason`, `lost_at` ni `won_at`; enum `activity_type` con `created`, `stage_changed`, `owner_changed`; `CHECK activities_body_check (kind = 'manual' or body is null)`; disparadores `activities_immutable` y `activities_no_truncate` (D-003-7).
- **Migrador:** `scripts/migrate.mjs` usa `migrate()` de `drizzle-orm/postgres-js`, que aplica **todas las migraciones pendientes en una sola transacción** (`drizzle-orm/pg-core/dialect.js`, `session.transaction`). Condiciona la migración `0003` (§5.1.1).
- **Permisos en Supabase:** `crm_poc_app` ya tiene `select, insert, update` en `opportunities` y `select, insert` en `activities`. **No hay tablas nuevas**: no se necesita script de permisos nuevo; tras `0003` se reejecuta la comprobación del 003 (`sprint-003-app-grants-check.sql` + `supabase-app-role-check.mjs`).
- **Dominio:** `src/crm/opportunities.ts` (`lockForEdit`, `bump`, `moveStage`, `assignOwner`, Kanban con cursor), `src/crm/rules.ts`. Se amplían; no se reescriben. La paginación del Kanban (§3.2.1 del 003) no cambia.
- **Interfaz:** se reutilizan `ActivityTimeline`, `StatusBadge`, `SelectField`, `TextField`, `FormMessage`, `FilterBar`, `Pagination`, `DataTable`, `EmptyState`, `OpportunityCard`.
- **Pruebas que cambian a propósito:** la aserción de navegación de `e2e/shell.spec.ts` pasa a «Inicio · Pipeline · Seguimientos · Contactos». `auth-supabase.spec.ts` no se modifica.
- **Inicio:** las 6 tarjetas siguen vacías (datos en 011); solo se corrige el texto que quedaría falso («Los seguimientos llegan en la próxima entrega») por un acceso a Seguimientos.
- **No se toca:** `src/auth/*`, `src/proxy.ts`, rutas `api/health*`, n8n, configuración de Render o Supabase.

## 3. Pantallas y navegación (checkpoint visual 0)

Esquemas de baja fidelidad con los tokens existentes. Los textos `[ejemplo]` solo existen en el esquema.

### 3.1 Navegación y rutas

Sidebar: **Inicio · Pipeline · Seguimientos · Contactos** (Reportes sigue oculto, D-002-4).

| Ruta | Pantalla | Tipo |
|---|---|---|
| `/app/seguimientos?vista=vencidas\|abandonadas\|pendientes\|sin-programar&responsable=…&pagina=N` | Listas de seguimiento por pestaña, con contador por pestaña | Server Component |
| `/app/oportunidades/[id]` (ampliada) | Bloque «Seguimiento», registro de actividad, próxima fecha, cerrar como perdida, reabrir; historial con actividades manuales | Server Component + formularios |
| `/app/pipeline` (ampliada) | Tarjeta con próxima fecha y estado | Sin cambios de ruta |

### 3.2 Seguimientos (1440 px)

```
Seguimientos
Responsable [Todos ▾]                                            (FilterBar, GET)
[ Vencidas (3) ] [ Abandonadas (2) ] [ Pendientes (5) ] [ Sin programar (4) ]   pestañas = enlaces
Una oportunidad puede aparecer en más de una lista.                              (texto de ayuda)
┌────────────────────────┬──────────────┬──────────────┬──────────────────┬──────────────┬─────────────┐
│ Oportunidad            │ Contacto     │ Responsable  │ Próxima fecha    │ Últ. seguim. │ Estado      │
├────────────────────────┼──────────────┼──────────────┼──────────────────┼──────────────┼─────────────┤
│ [ejemplo] Plan SMS     │ Contacto de ejemplo     │ Responsable  │ 30-oct 10:00     │ 15-oct       │ ▲ Vencida   │
│                        │              │              │ (hace 3 días)    │              │ ◆ Abandonada│
└────────────────────────┴──────────────┴──────────────┴──────────────────┴──────────────┴─────────────┘
« Anterior   Página 1 de 1   Siguiente »
```

- Pestañas como enlaces (`aria-current="page"`), sin JavaScript. Filtro de responsable igual al del pipeline (`todos`, `yo`, `sin`, `<id>`); **por defecto «Todos»** (D-004-7), para que las oportunidades sin responsable no queden ocultas al entrar.
- **Las listas se solapan:** abandonada puede coincidir con vencida, pendiente o sin programar; vencida, pendiente y sin programar son excluyentes entre sí. La suma de los contadores no es el total de oportunidades abiertas y la interfaz no lo sugiere.
- Orden por urgencia: vencidas por `next_contact_at` ascendente (la más atrasada primero); abandonadas por referencia ascendente; pendientes por `next_contact_at` ascendente; sin programar por `created_at` ascendente. Desempate por `id`.
- Estado con texto y forma (design-system §4), nunca solo color: «Vencida», «Abandonada», «Pendiente», «Sin próxima fecha».
- 50 filas por página con `Pagination` (volumen del MVP bajo). A 375 px, `DataTable` en su versión apilada.
- Vacío por pestaña: «No hay oportunidades vencidas.» (etc.).

### 3.3 Detalle de oportunidad (ampliado)

```
← Pipeline
[ejemplo] Plan SMS anual                                             [Editar]
Contacto · Origen · Creada                                                  (sin cambios)
┌ Seguimiento ─────────────────────────────────────────────────────────────────┐
│ Próxima fecha: 05-nov-2026 10:00 (Ciudad de México)   ● Pendiente           │
│ Último seguimiento: 02-nov-2026 18:40                                         │
│ [fecha y hora ____] [Guardar fecha]  [Quitar fecha]                           │
└──────────────────────────────────────────────────────────────────────────────┘
┌ Etapa ──────────────────┐  ┌ Responsable ─────────────┐                       (sin cambios)
┌ Registrar actividad ─────────────────────────────────────────────────────────┐
│ Tipo [Llamada ▾]                                                              │
│ Descripción * [_____________________________________________]                 │
│ Próxima fecha (opcional) [fecha y hora ____]                                  │
│ [Registrar]                                                                   │
└──────────────────────────────────────────────────────────────────────────────┘
Historial                                                         ActivityTimeline
 ● 02-nov 18:40  responsable del proyecto registró una llamada y fijó la próxima fecha a 05-nov 10:00:
                 «[ejemplo] Acordamos propuesta»                    (una entrada, D-004-5)
 ● 02-nov 12:05  responsable del proyecto cambió la próxima fecha a 04-nov 09:00    (next_contact_changed)
 ● 02-nov 10:15  responsable del proyecto creó la oportunidad (origen: manual)
▸ Cerrar como perdida                                          (<details>, al final)
   Motivo * [______________________]  [Cerrar como perdida]
```

- **Perdida:** encabezado con `StatusBadge` «Perdida», motivo y fecha de cierre; sin formularios de etapa, próxima fecha ni registro de actividad (D-004-9); solo **«Reabrir»** (nota obligatoria → `contactada`). Tras reabrir no tiene próxima fecha y la reapertura no es seguimiento (R-03): aparece en «Sin programar» y, si su referencia supera 336 h, en «Abandonadas». Es el comportamiento esperado de las reglas.
- **Ganada** (solo vía datos de prueba hasta el 008): solo lectura.
- Fecha y hora con `<input type="datetime-local">` (precisión de minutos), interpretada como hora de `America/Mexico_City` con la etiqueta visible «Hora de Ciudad de México», aunque el navegador esté en otra zona. El servidor la convierte a instante UTC y la valida contra el instante de referencia de PostgreSQL (§5.3). Error: «Elige una fecha y hora futuras.».
- Conflicto de `version`: mismo `FormMessage` del 003; **el formulario conserva lo escrito** (texto, fecha, motivo, nota).

### 3.4 Pipeline: tarjeta

Se añade a `OpportunityCard` «Próxima: 05-nov 10:00» o «Sin próxima fecha», y las marcas «Vencida» / «Abandonada» con texto y forma, **calculadas en la misma consulta SQL** del Kanban (§5.3). Sin cambios en columnas, filtro ni «Cargar más».

### 3.5 Componentes

Nuevos: `DateTimeField` (etiqueta visible, ayuda «Hora de Ciudad de México», error con `aria-describedby`; mismo estilo que `TextField`), `TextAreaField`, `FollowUpBadge` (variantes del `StatusBadge` con forma propia) y `TabLinks`. Ninguna librería nueva.

## 4. Alcance y fuera de alcance

**En alcance:** lo del §1; migración `0003`; ampliación de `supabase-app-role-check.mjs`; rol de pruebas `crm_app_test` y conexión `E2E_APP_DB_URL` (§8.0); prueba `schema-contract` (D-004-14); `seed-demo.mjs` y `purge-demo.mjs` con sus pruebas (solo local y CI); pruebas y evidencias.

**Fuera de alcance:** cifras del Inicio (011); alertas por correo o notificaciones; recordatorios automáticos o cron (R-17); edición o borrado de actividades (R-12); fechas retroactivas en actividades; listado de oportunidades cerradas (se consultan desde la ficha del contacto); vista agenda/calendario; arrastrar y soltar; `ganada` por el sistema y la regla de compra atribuida en la reapertura (008, D-004-3); `crisp_session_id` (005); ejecutar la demo o la purga en Supabase alojado (D-004-8).

## 5. Modelo de datos y migración

### 5.1 Cambios (migración `0003`, solo aditiva salvo el tipo de actividad)

| Objeto | Cambio |
|---|---|
| `opportunities` | `next_contact_at timestamptz null`, `last_followup_at timestamptz null`, `lost_reason text null`, `lost_at timestamptz null`, `won_at timestamptz null` |
| `CHECK` en `opportunities` | `stage = 'perdida'` ⇔ (`lost_at` no nulo y `lost_reason` con 1–500 caracteres tras `btrim`); `stage = 'ganada'` ⇒ `won_at` no nulo; `stage in ('ganada','perdida')` ⇒ `next_contact_at` nulo |
| Índices | Parciales sobre las etapas abiertas (§5.4); sustituyen a `(stage, next_contact_at)` y `(stage, last_followup_at)` de modelo-datos §3 y §5 |
| `activity_type` | Valores nuevos: manuales `nota`, `llamada`, `correo`, `mensaje`, `reunion`, `otra`; de sistema `next_contact_changed`, `closed_lost`, `reopened` (§5.1.1) |
| `CHECK` en `activities` | Sustituye `activities_body_check`: manual ⇒ tipo manual y `body` con 1–2000 caracteres tras `btrim`; sistema ⇒ tipo de sistema y `body` nulo **salvo** `closed_lost` (motivo) y `reopened` (nota), que lo exigen (D-004-2). Los literales se comparan con `type::text` |

`last_followup_at` es desnormalizado: se escribe en la misma transacción que la actividad manual, con su `occurred_at` (modelo-datos §4). Las filas existentes (todas abiertas) cumplen los `CHECK` nuevos.

#### 5.1.1 Valores nuevos del enum (corrección obligatoria 1)

**Restricción:** PostgreSQL no permite *usar* un valor añadido con `ALTER TYPE … ADD VALUE` a un enum existente hasta que la transacción que lo añade se confirma, y el migrador aplica todas las migraciones pendientes en **una** transacción (§2). **Se descarta separar en `0003`/`0004`**: ambas correrían en la misma transacción y no resuelve nada.

Se evalúan dos opciones en el paso 1 del §7 y se elige con el criterio de abajo; la elegida y el resultado se registran en la evidencia:

| Opción | Cómo | A favor | En contra |
|---|---|---|---|
| **A — `ADD VALUE`** | La que genera `db:generate`; los `CHECK` comparan `type::text` con literales de texto, de modo que ningún valor nuevo se usa como enum dentro de la transacción | SQL generado, sin reescritura de tabla | Depende de que ninguna sentencia de la misma transacción convierta un literal nuevo al enum; los valores no se pueden retirar |
| **B — tipo nuevo (`activity_type_v2`)** | `create type activity_type_v2 as enum (todos los valores)` → `alter table activities alter column type type activity_type_v2 using type::text::activity_type_v2` → `drop type activity_type` → `alter type activity_type_v2 rename to activity_type` (el nombre final no cambia, así que `src/db/schema.ts` y `db:check` siguen alineados) | Los valores de un tipo creado en la transacción son utilizables en ella; reversible antes de datos reales | SQL escrito a mano; reescribe `activities` con bloqueo `ACCESS EXCLUSIVE` (tabla pequeña); hay que comprobar que el snapshot de Drizzle no ve diferencias |

**Criterio:** se elige **A** si supera todas las comprobaciones siguientes; si alguna falla, **B**. Comprobaciones, ambas en PostgreSQL efímero y en el Supabase local de CI:
1. **Desde cero:** `0000`–`0003` en una sola ejecución del migrador.
2. **Desde `0002` con datos:** base con `0002` y oportunidades y actividades sintéticas de los tres tipos actuales → `0003`.
3. **Preservación:** mismo número de filas en `activities` y mismo resultado de `md5(string_agg(id || type::text || coalesce(body,'') || occurred_at::text, ',' order by id))` antes y después; `created_at` de `opportunities` sin cambios (es la referencia de «abandonada» de las oportunidades sin seguimientos, D-004-11); disparadores `activities_immutable` y `activities_no_truncate` presentes y habilitados; `sprint-003-app-grants-check.sql` y `supabase-app-role-check.mjs` en verde (permisos y RLS intactos); `db:check` sin diferencias.
4. Tras la migración, insertar una actividad de cada tipo nuevo funciona y los `CHECK` rechazan las combinaciones inválidas.

### 5.2 Reglas de escritura (servidor, `src/crm/followups.ts` y `opportunities.ts`)

Todas en una transacción con `lockForEdit(version)` (D-004-6) y `requireUser()` en la Server Action. «Ahora» es `now()` de esa transacción (§5.3).

| Acción | Precondición | Efecto | Actividades (una por acción, D-004-5) |
|---|---|---|---|
| `addActivity(type, body, nextContactAt?)` | Abierta; tipo manual; texto 1–2000; fecha opcional `> now()` | `last_followup_at = occurred_at = now()` (R-12); si trae fecha, `next_contact_at`; `bump(version)` | **Una** actividad manual; si cambió la fecha, `metadata: {next_contact_from, next_contact_to}` (ISO UTC) |
| `setNextContact(at \| null)` | Abierta; fecha `> now()` o quitar | `next_contact_at`; **no** toca `last_followup_at` (Esp. §4) | `next_contact_changed` con `metadata: {from, to}` (ampliación menor de Esp. §4) |
| `closeAsLost(reason)` | Abierta; motivo 1–500 | `stage = 'perdida'`, `lost_reason`, `lost_at = now()`, `next_contact_at = null` | `closed_lost` con `body = motivo`, `metadata: {from}` |
| `reopen(note)` | `perdida`; nota 1–2000; `hasAttributedPurchase()` falso (hoy siempre, D-004-3) | `stage = 'contactada'`, `lost_at = null`, `lost_reason = null` | `reopened` con `body = nota`; no cuenta como seguimiento |
| Cualquier escritura sobre `ganada` o, salvo `reopen`, sobre `perdida` | — | Rechazada sin cambios (AC-OPP-04, D-004-9) | Ninguna |

`metadata` solo contiene etapas e instantes ISO; nunca nombres, correos ni teléfonos. Los textos libres (cuerpo, motivo, nota) viven en `body`, como en las actividades manuales.

### 5.3 Clasificación temporal: SQL como única fuente (corrección obligatoria 3)

- **Un único módulo** `src/crm/followup-rules.ts` exporta los predicados SQL (constructores de Drizzle) y la expresión de marcas; los usan los listados, los contadores, la tarjeta del Kanban y el detalle. **No hay clasificación en TypeScript**: así no hay discrepancias de precisión (PostgreSQL guarda microsegundos; `Date`, milisegundos).
- Reglas, con `$ahora` y solo en etapas abiertas (R-05), escritas con la lista literal de etapas abiertas para que coincidan con el predicado de los índices parciales (§5.4):

  | Indicador | SQL |
  |---|---|
  | Vencida | `next_contact_at is not null and next_contact_at < $ahora` |
  | Pendiente | `next_contact_at >= $ahora` |
  | Sin programar | `next_contact_at is null` |
  | Abandonada | `coalesce(last_followup_at, created_at) + interval '336 hours' <= $ahora` |

- **Instante de referencia único:** en lecturas, la página obtiene una vez `select now()` y lo pasa como parámetro `$ahora::timestamptz` a todas sus consultas (lista, contadores, marcas), de modo que todo lo que ve una persona en una página usa el mismo instante. En escrituras, la validación de «fecha futura» usa `now()` de la transacción de escritura (constante durante la transacción).
- **`interval '336 hours'`** (R-04, 14 × 24 h exactas), nunca `'14 days'`, cuyo resultado sobre `timestamptz` depende de la zona horaria de la sesión.
- **Verificación de AC-FUP-03 y AC-FUP-04 (D-004-13):** como la regla solo existe en SQL, no hay prueba unitaria posible; se verifican con integración en los límites con `$ahora` fijo, con varias zonas horarias de sesión y con el reloj real de PostgreSQL, y con E2E de presentación (§8.2, §8.3). Su columna «Prueba» en [criterios](../../specs/02-criterios-aceptacion.md) pasa a «I, E» sin cambiar el texto de los criterios.

### 5.4 Índices (corrección obligatoria 2)

| Índice | Definición | Consultas que lo usan |
|---|---|---|
| `opportunities_open_next_contact_idx` | `(next_contact_at, id) where stage in ('nueva','contactada','en_negociacion') and next_contact_at is not null` | Vencidas y pendientes (rango y orden por `next_contact_at`) |
| `opportunities_open_followup_ref_idx` | `((coalesce(last_followup_at, created_at)), id) where stage in ('nueva','contactada','en_negociacion')` | Abandonadas (la expresión del índice es la misma que la de la regla) |

- Sustituyen a `(stage, next_contact_at)` y `(stage, last_followup_at)` previstos en modelo-datos §3 y §5: el segundo no sirve para `coalesce(...)`. El cambio se registra en [modelo-datos.md](../../architecture/modelo-datos.md) según D-004-14 (§5.8), con el resultado de la validación.
- Sin índice por responsable ni para «Sin programar» (volumen del MVP); si `EXPLAIN` lo justificara, se consulta antes de añadirlo.
- Las consultas usan la lista literal de etapas abiertas: con un parámetro (`stage = any($1)`) el planificador no puede demostrar que el predicado del índice parcial se cumple.
- **Validación con `EXPLAIN (ANALYZE, BUFFERS)`** en PostgreSQL efímero con datos representativos sintéticos: ~10 000 oportunidades (≈70 % abiertas repartidas en las tres etapas, ≈30 % cerradas; ~5 % vencidas, ~10 % abandonadas, ~40 % sin próxima fecha), `ANALYZE` previo. Criterio: las listas de vencidas, pendientes y abandonadas usan el índice parcial correspondiente (Index Scan / Bitmap) y no un `Seq Scan` sobre `opportunities`. Los planes se guardan en la evidencia. No se ejecuta en Supabase alojado.

### 5.5 Migración, permisos y aplicación

1. `drizzle/0003_*.sql` según la opción elegida en §5.1.1; `CHECK` e índices revisados a mano en el PR. No toca `users`, `contacts` ni `contact_identifiers`.
2. **Sin script de permisos nuevo.** `supabase-local-setup.mjs` mantiene el orden del 003; `supabase-app-role-check.mjs` añade, como `crm_poc_app` y dentro de `ROLLBACK`: insertar una actividad manual, fijar la próxima fecha, cerrar y reabrir una oportunidad sintética.
3. **Supabase alojado:** nada sin autorización. Fase B (§10): comprobación de solo lectura → respaldo → `0003` → comprobación del 003 → despliegue.
4. **Rollback:** hacia adelante. Emergencia antes de datos reales y con autorización: `drop` de las cinco columnas, los dos índices y los `CHECK` nuevos y restauración del `CHECK` anterior; con la opción A los valores del enum no se pueden retirar y quedan sin uso; con la opción B se puede recrear el tipo con los tres valores originales mientras no existan actividades de los tipos nuevos.

### 5.6 Datos de demo (AC-OPS-03, D-004-8)

`scripts/seed-demo.mjs`:
- Solo se ejecuta a mano con `--confirm` y la URL en una variable de entorno explícita; **nunca** desde el despliegue, `migrate` ni CI salvo su propia prueba. **En este sprint solo se ejecuta en local y CI**; rechaza hosts que no sean de loopback (mismo patrón que `supabase-local-setup.mjs`).
- Se conecta con el rol de la aplicación (`crm_poc_app` en Supabase local), que ya tiene los permisos necesarios; no requiere una credencial administrativa.
- Inserta en una transacción ~12 oportunidades con contactos `[syn-demo] …`, títulos `[syn-demo] …`, correos `@example.test` y teléfonos `+52 55 0000 xxxx`, con fechas relativas a `now()`: vencida por 1 min y por 3 días; abandonada sin seguimientos (`created_at` hace 15 d) y con seguimiento de hace 15 d; en el límite (336 h − 1 min); pendiente; sin programar; vencida y abandonada a la vez; una `perdida`. Las actividades manuales se insertan con `occurred_at` pasado coherente con `last_followup_at` (único camino con fechas anteriores; la aplicación no lo permite, R-12).
- **Idempotente:** si existe algún contacto `[syn-demo]`, no inserta nada e informa.

### 5.7 Purga controlada de datos de demo (corrección obligatoria 4)

`scripts/purge-demo.mjs` (con su SQL en `docs/operations/sql/purge-demo.sql`) y su procedimiento en `docs/operations/purga-datos-demo.md`. **No se ejecuta en Supabase alojado**: el script rechaza hosts que no sean de loopback; usarlo fuera de local exigiría cambiar el plan y una autorización expresa.

1. **Alcance estricto:** solo contactos cuyo `display_name` empieza por `[syn-demo]`, sus identificadores, sus oportunidades y las actividades de esas oportunidades.
2. **Validaciones previas** (si alguna falla, aborta sin escribir):
   - todas las oportunidades de esos contactos tienen título `[syn-demo]`;
   - todos sus identificadores son correos `@example.test` o teléfonos `+5255 0000 xxxx`;
   - ningún contacto sin marca comparte oportunidad, identificador o actividad con el conjunto (comprobación de FK en ambos sentidos);
   - informe con los recuentos por tabla (modo de ensayo, por defecto).
3. **Confirmación explícita:** solo escribe con `--confirm=<recuentos>`, que debe coincidir exactamente con los del ensayo (p. ej. `--confirm=12c-12o-30a-20i`); si los datos cambiaron entre el ensayo y la ejecución, aborta.
4. **Transacción única:** `alter table activities disable trigger activities_immutable` (DDL transaccional) → `delete` de actividades, oportunidades, identificadores y contactos marcados, en ese orden → `enable trigger` → comprobación de que quedan 0 filas marcadas y de que ambos disparadores existen y están habilitados → `commit`. Cualquier error hace `rollback` y los disparadores siguen habilitados.
5. **Ejecución por el propietario de la tabla** (en local, `postgres`); `crm_poc_app` no puede deshabilitar disparadores ni borrar.
6. **Prueba de integración:** con datos `[syn-demo]` y datos sin marca, la purga borra exactamente los marcados, deja intactos los demás (mismo `md5` de sus filas) y deja los disparadores habilitados; un `--confirm` incorrecto o un dato marcado relacionado con uno no marcado abortan sin cambios.

### 5.8 Sincronía de `modelo-datos.md` con `0003` (D-004-14)

- **Cuándo:** solo en el PR de implementación que incorpora `0003`, después de fijar la opción del enum (tarea 1) y de validar los índices con `EXPLAIN` (tarea 6). Nunca antes ni en otro PR, para que `main` no tenga nunca la documentación y la migración en desacuerdo.
- **Contenido mínimo:**
  - §3 y §3.1 (pasa a «Implementado en los Sprints 003 y 004»): las cinco columnas nuevas, cada `CHECK` con su nombre exacto, tipos de actividad manuales y de sistema, regla de `body`, los dos índices parciales con su definición exacta, y en lista aparte lo que sigue pendiente (`crisp_session_id`, ventas, atribuciones, eventos de integración, campos de contacto de sprints posteriores).
  - §5: las cuatro reglas en SQL, `interval '336 hours'`, instante único de PostgreSQL, lista literal de etapas abiertas, motivo de la sustitución de `(stage, last_followup_at)` y enlace a los planes `EXPLAIN` de la evidencia.
  - §7: `0003`, opción del enum elegida (A o B) con su motivo, irreversibilidad de los valores de enum y rollback.
- **Garantía de coincidencia:**
  - `db:check` (existente): `src/db/schema.ts` ↔ migraciones.
  - Prueba de integración **`schema-contract`** sobre la base migrada, que comprueba en el catálogo de PostgreSQL: columnas y tipos (`information_schema.columns`), nombre y definición de cada `CHECK` (`pg_get_constraintdef`), definición completa de los índices parciales incluido el `WHERE` (`pg_get_indexdef`), valores del enum `activity_type` en orden (`pg_enum`) y disparadores `activities_immutable` y `activities_no_truncate` habilitados (`pg_trigger`). Sus valores esperados son exactamente las definiciones citadas en `modelo-datos.md`.
  - Lista de revisión del PR: cada nombre de objeto citado en `modelo-datos.md` aparece en `schema-contract`.

## 6. Decisiones (aprobadas por responsable del proyecto, 2026-11-02)

| ID | Decisión aprobada |
|---|---|
| D-004-1 | **R-03, R-04, R-05, R-12 y R-17** según Esp. §4–§5 y modelo-datos §5, con dos precisiones: abandonada = **336 horas** (`interval '336 hours'`) y **un único instante de referencia obtenido de PostgreSQL** por operación (§5.3) |
| D-004-2 | Motivo de pérdida y nota de reapertura en el `body` de las actividades inmutables `closed_lost` y `reopened`; el motivo vigente también en `lost_reason`, que se limpia al reabrir |
| D-004-3 | La regla «reabrir una `perdida` con compra atribuida es rechazado» se aplaza al **Sprint 008**; `hasAttributedPurchase()` devuelve `false` hasta entonces. **AC-OPP-03 queda parcial** y la limitación se mantiene explícita en este plan, en la evidencia y en el plan del 008 |
| D-004-4 | Se incorporan `won_at` y su `CHECK` para probar AC-OPP-04 completo con filas `ganada` sintéticas |
| D-004-5 | **Una actividad por acción.** Si el cambio de próxima fecha acompaña una actividad manual, la fecha va en su `metadata`; los cambios independientes usan `next_contact_changed`, documentada como ampliación menor de Esp. §4 |
| D-004-6 | Control optimista de `version` en **todas** las escrituras; el formulario conserva lo escrito si hay conflicto |
| D-004-7 | Cuatro listas (vencidas, abandonadas, pendientes, **sin programar**), filtro por defecto **«Todos»**, 50 por página. Se aprueban explícitamente las definiciones de **Pendiente** (`next_contact_at ≥ ahora`) y **Sin programar** (`next_contact_at` nulo), ambas solo en abiertas. Se documenta que las listas pueden solaparse (§3.2) |
| D-004-8 | Script de demo idempotente (§5.6) y procedimiento de purga controlada (§5.7). **Ninguno se ejecuta en Supabase alojado** |
| D-004-9 | Las oportunidades cerradas no admiten actividades nuevas ni próxima fecha hasta su reapertura |
| D-004-10 | Entrada `datetime-local` en hora de Ciudad de México (precisión de minutos, conversión con `Intl`, sin librería), validada contra el instante de referencia de PostgreSQL |
| D-004-11 | **D7 sin datos de demo en el entorno alojado** (opción C, con condiciones): D7 es una validación parcial de lo que responsable del producto comprueba en vivo; «Abandonadas» se acredita en D7 con integración y E2E en CI y su comprobación en la URL se traslada a D11 con oportunidades de control creadas **desde la aplicación**, nunca por SQL ni scripts administrativos en el alojado; su creación requiere aprobación expresa posterior. Desviación documentada y comunicada a responsable del producto (PRD-OPE-005); S004-AC-18. Detalle en §12 |
| D-004-12 | **Roles por tipo de prueba** (§8.0): E2E con `crm_poc_app`, RLS y autenticación real local; datos con fechas pasadas mediante `E2E_APP_DB_URL` (`crm_poc_app`); integración del 004 con `crm_app_test` (`nosuperuser`, `nobypassrls`) y comprobación automática de que no tiene privilegios elevados; PostgreSQL administrador solo para infraestructura. Se distinguen las pruebas de permisos de base de datos de las de autorización de usuario en la aplicación |
| D-004-13 | **Pruebas de fechas:** límites ± 1 s y ± 1 µs, 336 h exactas, zonas de sesión `UTC`, `America/Mexico_City` y `America/New_York` con el cambio de horario del 2026-11-01, reloj real de PostgreSQL y E2E de presentación de las marcas. AC-FUP-03 y AC-FUP-04 pasan a «I, E» en criterios, con su texto intacto |
| D-004-14 | **`modelo-datos.md`** se actualiza solo en el PR de implementación que incorpora `0003`, tras validar migración e índices, con la prueba `schema-contract` (§5.8) |

## 7. Tareas

Pasos de 20–90 min con checkpoint en este documento. **Auto** = agente sin intervención; **Revisión** = responsable del proyecto (no cuenta en las horas del agente, §14).

| # | Tarea | Depende de | Agente | Modo |
|---|---|---|---|---|
| 0 | **Checkpoint 0:** autorización de implementación (decisiones ya aprobadas) | — | — | Revisión |
| 1 | Esquema Drizzle (§5.1), `CHECK`; evaluación de las opciones A y B del enum con las cuatro comprobaciones del §5.1.1; `0003` definitiva y `db:check` | 0 | 75–90 min | Auto |
| 2 | `supabase-app-role-check.mjs` (§5.5) y `test/db.ts`; rol `crm_app_test` en la base efímera con su comprobación automática de privilegios y la conexión `E2E_APP_DB_URL` (§8.0) | 1 | 60–75 min | Auto |
| 3 | Conversión `datetime-local` ↔ instante y validaciones de formulario, con unitarias (§8.1) | 0 | 30–40 min | Auto |
| 4 | `followup-rules.ts` (predicados SQL, `336 hours`, `$ahora`) y pruebas de integración de AC-FUP-03…05: límites, zonas horarias de sesión y reloj real (§8.2) | 1, 2 | 60–75 min | Auto |
| 5 | Dominio: `addActivity`, `setNextContact`, `closeAsLost`, `reopen`, rechazos sobre cerradas; integración (§8.2) | 1, 3, 4 | 60–75 min | Auto |
| 6 | Consultas de Seguimientos (lista, contadores, filtro, paginación), prueba de coincidencia (AC-FUP-06), índices parciales y `EXPLAIN (ANALYZE)` con ~10 000 filas (§5.4) | 4, 5 | 60–75 min | Auto |
| 6b | Prueba de integración `schema-contract` (§5.8) | 1, 6 | 30 min | Auto |
| 7 | Componentes `DateTimeField`, `TextAreaField`, `FollowUpBadge`, `TabLinks`; navegación con Seguimientos; texto de Inicio | 0 | 40–45 min | Auto |
| 8 | Detalle de oportunidad: bloque Seguimiento, registrar actividad, próxima fecha, cerrar y reabrir, historial; estados de error y conflicto | 5, 7 | 60 min | Auto |
| 9 | Pantalla Seguimientos y marcas en la tarjeta del pipeline | 6, 7 | 60 min | Auto |
| 10 | **Checkpoint visual:** capturas de Seguimientos (4 pestañas, 1440/1024/375), detalle abierto y perdida, conflicto, tarjeta | 8, 9 | — | Revisión |
| 11 | `seed-demo.mjs` y su prueba de integración (§5.6) | 4, 6 | 40–45 min | Auto |
| 12 | `purge-demo.mjs`, `purge-demo.sql`, `purga-datos-demo.md` y su prueba de integración (§5.7) | 11 | 45–60 min | Auto |
| 13 | E2E sin sesión y fase `crm` con `e2e/followups.spec.ts` (§8.3), incluidas las marcas con el reloj real y los datos insertados como `crm_poc_app`; aserción de navegación en `shell.spec.ts` | 2, 8, 9 | 90–105 min | Auto |
| 14 | `compose-smoke.sh`: `0003` aplica y persiste tras recrear el contenedor | 1 | 20 min | Auto |
| 15 | Documentación: `modelo-datos.md` según D-004-14 y §5.8, design-system §10, `sprint-004-evidence.md` (incluida la limitación de AC-OPP-03 y la desviación de D7), runbook de fase B, plan maestro §8 | 6b, 13, 14 | 30–45 min | Auto |
| 16 | Verificación completa (§8.4), búsqueda de secretos y datos personales, PR. Sin merge ni despliegue | 15 | 30 min | Auto + Revisión |

```
0 ─┬─► 1 ─┬─► 2 ─► 4 ─┬─► 5 ─┬─► 6 ─┬─► 6b ──────────────┐
   │      │           │      │      ├─► 9 ──┐            │
   ├─► 3 ─┼───────────┘      │      └─► 11 ─► 12         │
   │      └─► 14             └─► 8 ─────────┤            │
   └─► 7 ───────────────────────► 8, 9      ├─► 10 ─► 13 ─┴─► 15 ─► 16
                                            └─────────┘
```

## 8. Pruebas

Datos solo sintéticos (`[syn] …` / `[syn-demo] …`, `@example.test`, `+52 55 0000 xxxx`). Integración en PostgreSQL efímero; E2E en Supabase local con `crm_poc_app` y RLS. Ninguna prueba toca el proyecto alojado.

### 8.0 Roles por tipo de prueba (D-004-12)

Ninguna prueba funcional usa un rol con superusuario ni con `BYPASSRLS`. Se distinguen dos clases de prueba que no se mezclan:
- **Permisos de base de datos** (qué puede hacer cada rol de PostgreSQL): `sprint-003-app-grants-check.sql`, `supabase-app-role-check.mjs` y la comprobación de `crm_app_test`.
- **Autorización de usuario en la aplicación** (qué puede hacer una persona con sesión): `requireUser()`, fila activa en `public.users`, redirección sin sesión; se prueban por la interfaz (E2E) y en las Server Actions.

| Prueba | Rol de base de datos | RLS | Autenticación | Permisos que necesita |
|---|---|---|---|---|
| E2E por la interfaz (fase `crm`, `followups.spec.ts`) | `crm_poc_app` (la aplicación, `DATABASE_URL` de `auth-e2e.sh`) | Activa (`crm_app_*`) | Sesión real de Supabase Auth local: cuenta sintética de la allowlist, confirmada con Mailpit, `storageState` de la fase `main`; `requireUser()` + fila activa | `select, insert, update` en `opportunities`; `select, insert` en `activities`; `select` en `users`, `contacts` y `contact_identifiers` (todos existentes) |
| Datos E2E con fechas pasadas (vencida y abandonada) | `crm_poc_app` mediante **`E2E_APP_DB_URL`** (credencial local de la app, solo loopback) | Activa | Solo conexión a la base; no es un usuario de la aplicación | `insert` en `contacts`, `opportunities` y `activities` con `created_at`, `next_contact_at` y `last_followup_at` explícitos |
| Integración del dominio 004 (Vitest) | **`crm_app_test`**: `login nosuperuser nocreatedb nocreaterole nobypassrls noinherit`, con los permisos de `crm_poc_app` sobre las tablas de negocio y `select, update (auth_user_id, active)` en `users`, y una política RLS propia por tabla | Activa | Ninguna: llamadas directas al dominio con un `actorId` sintético | Los mismos que `crm_poc_app` |
| `CHECK`, disparadores sobre tipos nuevos, `EXPLAIN` y `schema-contract` | `crm_app_test` | Activa | — | Los mismos (el catálogo es legible por cualquier rol) |
| `seed-demo.mjs` (local) | `crm_poc_app` | Activa | — | `insert` en las tablas de negocio |
| Infraestructura, **no funcional** (solo local y CI) | Propietario o `postgres` | — | — | Migraciones; creación de `crm_app_test`, de sus permisos y de su RLS; datos de usuarios de prueba en `public.users` (allowlist); comprobaciones de privilegios; pruebas de denegación con `SET ROLE anon/authenticated/service_role`; prueba de que el disparador frena al propietario; limpieza entre pruebas (`test/db.ts`); `purge-demo.mjs` |
| Validación de responsable del producto en la URL | `crm_poc_app` (Render) | Activa | Supabase Auth alojado; requiere P-01 y P-17 | Los mismos; la fila de su allowlist la carga responsable del proyecto como tarea de administración autorizada, fuera de la prueba |

**Comprobación automática de `crm_app_test`:** la configuración de las pruebas de integración consulta `pg_roles` y `has_table_privilege` al arrancar y **aborta** si `crm_app_test` tiene `rolsuper`, `rolbypassrls`, `rolcreaterole`, `rolcreatedb`, si es propietario de alguna tabla de negocio, si tiene `DELETE` sobre `contacts`, `opportunities` o `activities`, o `UPDATE` sobre `activities`. Las pruebas del 003 conservan su conexión actual; adaptarlas es una mejora aparte.

### 8.1 Unitarias

| Caso | Criterio |
|---|---|
| `datetime-local` de Ciudad de México ↔ UTC (medianoche, fin de mes, fin de año), formato inválido rechazado, formateo | AC-FUP-02 (formato), R-04, D-004-10 |
| Validación de tipo manual, texto (vacío, solo espacios, > 2000), motivo (> 500) y nota | §5.1 |

### 8.2 Integración

| Caso | Criterio |
|---|---|
| Las cuatro comprobaciones de `0003` del §5.1.1 (desde cero, desde `0002` con datos, preservación de actividades, disparadores, permisos y RLS; tipos nuevos utilizables) | Modelo §7, corrección 1 |
| **Límites con `$ahora` fijo:** `next = $ahora − 1 s` y `− 1 µs` → vencida; `next = $ahora` → no vencida, pendiente; `$ahora + 1 µs` y `+ 1 s` → pendiente | AC-FUP-03 |
| **Límites con `$ahora` fijo, 336 h exactas:** referencia `= $ahora − 336 h` → abandonada; `− 336 h + 1 µs` y `+ 1 s` → no; `− 336 h − 1 µs` y `− 1 s` → sí; sin seguimientos usa `created_at`; con seguimiento usa `last_followup_at` aunque `created_at` sea antiguo | AC-FUP-04 |
| **Zona horaria de la sesión:** los dos casos anteriores repetidos con `SET TIME ZONE` en `UTC`, `America/Mexico_City` y `America/New_York` dan el mismo resultado | AC-FUP-03/04, D-004-13 |
| **Cambio de horario de verano:** en `America/New_York`, referencia `2026-10-25 12:00-04` y `$ahora = 2026-11-08 11:00-05` (exactamente 336 h, cruzando el fin del horario de verano de EE. UU. del 2026-11-01) → abandonada; un `$ahora` 1 µs anterior → no. Con `'14 days'` el resultado sería 337 h; la prueba falla si alguien sustituye `336 hours` | AC-FUP-04, D-004-13 |
| **Reloj real de PostgreSQL:** sin `$ahora` inyectado, por la misma función que usa la página, `next = now() − 1 s` aparece en vencidas, `now() + 1 h` en pendientes y referencia `now() − 337 h` en abandonadas | AC-FUP-03/04, D-004-13 |
| `ganada` y `perdida` con fechas que las harían vencidas o abandonadas no aparecen en ninguna lista ni marca | AC-FUP-05 |
| Fecha `≤ now()` de la transacción rechazada sin escribir nada (en `addActivity` y `setNextContact`) | AC-FUP-02 |
| Actividad manual: fija `last_followup_at = occurred_at`; las de sistema (etapa, responsable, fecha, cierre, reapertura) no lo cambian | AC-FUP-01, R-03 |
| Actividad manual con fecha: una sola actividad, con `next_contact_from/to` en `metadata`; `setNextContact`: una `next_contact_changed` | D-004-5 |
| Cerrar sin motivo → rechazo; con motivo → `perdida`, `lost_at`, `next_contact_at` nulo, `closed_lost` con motivo | AC-OPP-03 |
| Reabrir sin nota → rechazo; con nota → `contactada`, `lost_at` y `lost_reason` nulos, `reopened` con nota, `last_followup_at` sin cambios; el motivo anterior sigue en el historial | AC-OPP-03, D-004-2 |
| Reabrir con compra atribuida | **Pendiente, Sprint 008** (prueba marcada `todo`, D-004-3) |
| Sobre `ganada` (por SQL): mover, cerrar, reabrir, fijar fecha y registrar actividad se rechazan sin cambios; sobre `perdida`: fecha y actividad rechazadas | AC-OPP-04, D-004-9 |
| Conflicto de `version` en las cuatro acciones (secuencial y `Promise.all`): una gana, la otra no escribe actividad | AC-OPP-06, D-004-6 |
| `CHECK` en SQL directo: perdida sin motivo, ganada sin `won_at`, cerrada con próxima fecha, manual sin texto, sistema con texto (salvo cierre/reapertura), tipo manual con `kind = system` → `23514` | Integridad |
| `UPDATE`/`DELETE` de actividades de los tipos nuevos falla (disparador) | R-12 |
| **Coincidencia de listas:** conjunto sintético con todos los límites, etapas cerradas y responsables distintos; cada lista contiene exactamente los `id` esperados por la definición del caso en la prueba; contadores = filas; filtro de responsable conservado; solapamientos esperados; paginación 50 + resto sin duplicados ni omisiones; marcas de la tarjeta iguales a las listas con el mismo `$ahora` | AC-FUP-05, AC-FUP-06 |
| `EXPLAIN (ANALYZE)` con ~10 000 filas: índices parciales usados (§5.4) | Corrección 2 |
| `schema-contract`: columnas, `CHECK`, índices parciales (con `WHERE`), valores del enum y disparadores coinciden con las definiciones de `modelo-datos.md` (§5.8) | D-004-14 |
| Comprobación de `crm_app_test` sin privilegios elevados (§8.0): un rol con `rolsuper` o `rolbypassrls` hace fallar la configuración | D-004-12 |
| `seed-demo.mjs`: sin `--confirm` no escribe; host no loopback rechazado; dos ejecuciones insertan una vez; cada caso aparece en su lista | AC-OPS-03 |
| `purge-demo.mjs`: casos del §5.7.6 | D-004-8 |
| `metadata` sin correos, teléfonos ni nombres | Privacidad |

### 8.3 E2E (Playwright)

| Fase | Casos |
|---|---|
| Job `app` | `/app/seguimientos` sin sesión → `/login`, sin marcado del shell |
| `auth-e2e (docker)`, fase `crm` (`followups.spec.ts`) | Crear oportunidad → «Sin próxima fecha» en la tarjeta y en «Sin programar» → registrar llamada con fecha futura → una entrada en el historial con autor, «Último seguimiento» actualizado y aparece en «Pendientes» → fecha pasada rechazada con mensaje → **marcas con el reloj real:** oportunidad sintética con `next_contact_at = now() − 1 min` y `created_at` de hace 15 días, insertada como `crm_poc_app` mediante `E2E_APP_DB_URL`, aparece en «Vencidas» y «Abandonadas» con las dos marcas en la lista y en la tarjeta del pipeline, con filtro «Todos» por defecto; otra con fecha futura muestra «Pendiente» → cerrar sin motivo (error) y con motivo → desaparece del pipeline y de Seguimientos → reabrir con nota → `contactada` y en «Sin programar» → conflicto con dos contextos sin perder el texto → cerrar sesión y volver a entrar: todo persiste → axe sin infracciones y sin desplazamiento horizontal a 1440, 1024 y 375 px → capturas |
| Fase `shell` | Solo la aserción de navegación |
| Autenticación | Los 18 + 1 casos sin modificar |

### 8.4 Comandos de verificación

```sh
npm ci && npm run lint && npm run typecheck && npm test && npm run test:integration \
  && npm run db:check && npm run build && npm run test:e2e
./scripts/compose-smoke.sh
./scripts/pooler-smoke.sh
./scripts/auth-e2e.sh docker
```

CI: `app`, `compose-smoke`, `auth-e2e (docker)` y `repository-guardrails` en verde en el PR.

## 9. Criterios de aceptación del sprint

| ID | Criterio | Verificación |
|---|---|---|
| S004-AC-01 | Registrar una actividad manual la muestra en el historial con tipo, texto, autor y fecha (una entrada por acción) y actualiza «Último seguimiento»; las actividades de sistema no lo hacen | I, E (AC-FUP-01) |
| S004-AC-02 | Fijar, cambiar y quitar la próxima fecha queda registrado; una fecha que no sea posterior al instante de PostgreSQL se rechaza | U, I, E (AC-FUP-02) |
| S004-AC-03 | Vencida, abandonada (336 h), pendiente y sin programar siguen exactamente las reglas en sus límites (± 1 s, ± 1 µs), con cualquier zona horaria de sesión y con el reloj real de PostgreSQL, solo en abiertas, calculadas solo en SQL | I, E (AC-FUP-03…05, D-004-13) |
| S004-AC-04 | Seguimientos muestra las cuatro listas con contador, filtro «Todos» por defecto y orden por urgencia; las listas coinciden con las reglas y pueden solaparse | I, E (AC-FUP-06) |
| S004-AC-05 | Cerrar como perdida exige motivo, borra la próxima fecha y la saca del pipeline y de Seguimientos; reabrir exige nota y la deja en `contactada`; el historial conserva motivos y notas. **Sin** la regla de compra atribuida (Sprint 008) | I, E (AC-OPP-03 parcial) |
| S004-AC-06 | Ninguna acción de usuario modifica una `ganada`; una `perdida` solo admite reabrir | I (AC-OPP-04, D-004-9) |
| S004-AC-07 | Las escrituras concurrentes reciben conflicto visible sin perder lo escrito | I, E (AC-OPP-06) |
| S004-AC-08 | `0003` aplica desde cero y desde `0002` preservando actividades, disparadores, permisos y RLS; las restricciones rechazan estados inválidos aunque se omita la aplicación | I + comprobación del 003 |
| S004-AC-09 | Las consultas de vencidas, pendientes y abandonadas usan los índices parciales con datos representativos (`EXPLAIN ANALYZE` en la evidencia) | I |
| S004-AC-10 | Sin sesión, `/app/seguimientos` redirige a `/login`; las acciones nuevas exigen `requireUser()`; los E2E de autenticación pasan sin cambios | E |
| S004-AC-11 | En Supabase local, `crm_poc_app` puede registrar, fijar fecha, cerrar y reabrir con RLS, y la comprobación del 003 sigue en verde | `sprint-003-app-grants-check.sql` + `supabase-app-role-check.mjs` + E2E |
| S004-AC-12 | Interfaz con tokens y componentes existentes; estados con texto o forma; axe sin infracciones; sin desplazamiento horizontal a 1440, 1024 y 375 px; navegación «Inicio · Pipeline · Seguimientos · Contactos» | E + checklist design-system §9 + checkpoint visual |
| S004-AC-13 | `seed-demo.mjs` solo escribe con `--confirm` en loopback, es idempotente y produce al menos una oportunidad en cada lista; `purge-demo.mjs` borra solo `[syn-demo]`, exige confirmación con recuentos y deja los disparadores habilitados | I |
| S004-AC-14 | Lint, typecheck, unitarias, integración, `db:check`, build, E2E, `compose-smoke`, `pooler-smoke` y `auth-e2e (docker)` en verde en CI | Run de CI |
| S004-AC-15 | Sin secretos ni datos personales en diff, fixtures, `metadata` ni datos de demo; sin cambios en `src/auth`, `src/proxy.ts` ni configuración externa | Diff + búsqueda de patrones |
| S004-AC-16 (B) | Tras `0003` y el despliegue autorizados, responsable del proyecto registra un seguimiento, ve una vencida en vivo (fecha a 2–3 minutos), cierra y reabre en la URL de Render | Evidencia en la URL |
| S004-AC-17 (B, D7, parcial) | responsable del producto, con su cuenta y datos `[syn]` que crea en ese momento, registra un seguimiento, ve una vencida en vivo, una pendiente y una sin programar, y cierra y reabre en la URL. «Abandonadas» queda acreditada en D7 por S004-AC-03 y el E2E de CI (D-004-11) | Depende de P-01 y P-17 |
| S004-AC-18 (B, D11) | Las oportunidades de control `[syn] Control de abandono — no tocar`, creadas desde la aplicación (§12.2), aparecen en «Abandonadas» y con la marca en la tarjeta en la URL a partir de `created_at + 336 h`, y responsable del producto lo comprueba con su cuenta | Evidencia en la URL; depende de P-01, P-17 y de la autorización de §12.2 |
| S004-AC-19 | Ninguna prueba funcional usa un rol con superusuario o `BYPASSRLS`: E2E con `crm_poc_app` y sesión real; datos E2E mediante `E2E_APP_DB_URL`; integración del 004 con `crm_app_test`, cuya comprobación automática de privilegios pasa | I, E, configuración de pruebas (D-004-12) |
| S004-AC-20 | `schema-contract` pasa y `modelo-datos.md`, actualizado en el mismo PR que `0003`, cita exactamente sus objetos | I + lista de revisión del PR (D-004-14) |

## 10. Fase B — Ejecutar (responsable del proyecto, con autorización individual, tras el merge)

1. Comprobación de solo lectura de Supabase alojado (migraciones `0000`–`0002`, rol, permisos).
2. Respaldo fuera del repositorio (como en el 003).
3. Aplicar `0003` (autorización explícita) y reejecutar `sprint-003-app-grants-check.sql`; comprobar disparadores habilitados.
4. Despliegue manual en Render del SHA de `main` ([runbook](../../operations/render-evaluacion.md)).
5. El agente comprueba los GET públicos y la redirección sin sesión; responsable del proyecto hace S004-AC-16 con datos `[syn]`. Una vencida se demuestra sin datos de demo (fijar una fecha a 2–3 minutos y esperar).
6. **No se carga la demo ni se ejecuta la purga en el alojado** (D-004-8, D-004-11).
7. **Oportunidades de control (§12.2):** solo con la aprobación expresa de responsable del proyecto y desde la aplicación. No dependen de `0003`: pueden crearse con la versión ya desplegada del 003, porque la referencia es `created_at`.
8. **D11:** responsable del producto comprueba S004-AC-18 en la URL.

## 11. Riesgos y dependencias

### 11.1 Dependencias P-01, P-11, P-17

| Pendiente | ¿Bloquea el desarrollo? | ¿Bloquea la validación de responsable del producto? |
|---|---|---|
| P-01 allowlist en cada ambiente | No (E2E con Supabase local y cuentas sintéticas; responsable del proyecto ya tiene acceso al alojado) | **Sí**: sin su correo en la allowlist alojada, responsable del producto no entra |
| P-11 acceso de responsable del producto en GitHub | No | No para probar D7 en la URL; sí para comprobar commits (PRD-PLA-002) |
| P-17 SMTP propio | No (correo local de la CLI de Supabase) | **Sí**: el SMTP por defecto solo entrega a miembros del equipo del proyecto; cualquier alternativa cambia la configuración de Supabase y requiere autorización |

### 11.2 Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| **D7 (2026-11-10)** con ~5 días hábiles, incluida la fase B | Hito en riesgo | Alcance cerrado; un checkpoint visual; si el PR no está listo el 2026-11-06, comunicar a responsable del producto con datos (PRD-OPE-005) |
| **P-01 y P-17** sin resolver | D7 no cuenta (PRD-OPE-003) | Resolverlos en paralelo, antes de la fase B |
| **Abandonadas no demostrables en la URL en D7** (D-004-8 y D-004-11 excluyen datos de fechas anteriores en el alojado) | D7 parcial | Desviación aceptada por responsable del proyecto (D-004-11): CI en D7, URL en D11 (S004-AC-18); aviso a responsable del producto (§12.4) |
| **Oportunidades de control creadas tarde o modificadas** | S004-AC-18 no se cumple en D11 | Plazo calculado en §12.3; no registrar actividades manuales en ellas ni cerrarlas |
| Restos de datos de prueba en el entorno de evaluación (R-13, actividades inmutables) | Ruido antes del uso real | P-20: primera alternativa, reconstruir el entorno con las migraciones validadas |
| `0003` y valores nuevos del enum en la transacción única del migrador | Migración fallida | §5.1.1: opción A o B elegida con cuatro comprobaciones en CI antes de la fase B |
| Índices parciales no usados por el planificador (consulta con parámetro o con predicado distinto) | Listas lentas con volumen | Lista literal de etapas abiertas; `EXPLAIN ANALYZE` en la evidencia |
| Zona horaria: entrada local, almacenamiento UTC | Fechas desplazadas | Conversión centralizada con pruebas en límites; `Intl`, no desfase fijo; validación con el instante de PostgreSQL |
| La purga deshabilita temporalmente la inmutabilidad | Borrado de historial real si se usa mal | Solo loopback, solo `[syn-demo]`, validaciones de relaciones, confirmación por recuentos, transacción única con comprobación de disparadores |
| Inestabilidad del E2E (en el 003 hizo falta `489cb79`) | Iteraciones de CI | Reserva de 2 h (§14) |
| Arranque en frío de Render | Primera acción lenta | Abrir la URL antes de la revisión |

## 12. D7 parcial y abandonadas en D11 (D-004-11)

### 12.1 Desviación respecto al compromiso original de D7

| | Compromiso original ([plan maestro §2](../plan-maestro-sprints.md#2-hitos-comprobables-por-responsable-del-producto), D7, 2026-11-10) | Compromiso vigente (D-004-11, aprobado por responsable del proyecto el 2026-11-02) |
|---|---|---|
| Vencidas | En la URL, con datos de fechas anteriores cargados por script | En la URL, **en vivo**, con datos que responsable del producto crea (fecha a 2–3 minutos) |
| Abandonadas | En la URL, con datos de fechas anteriores cargados por script | **D7:** acreditadas por integración y E2E en CI (S004-AC-03 y `followups.spec.ts`). **D11 (2026-11-17):** en la URL, con oportunidades de control que envejecen de forma natural (S004-AC-18) |
| Datos de demo en el alojado | Cargados por script | **Ninguno** (D-004-8): sin SQL ni scripts administrativos en Supabase alojado |

Motivo: la aplicación no admite fechas pasadas (R-12), no hay borrado (R-13) y las actividades son inmutables; cargar datos con fechas anteriores en el alojado dejaría datos sintéticos permanentes o exigiría una purga con privilegios de propietario. D7 se considera **validación parcial**; el hito queda completo en D11 con S004-AC-18.

### 12.2 Oportunidades de control

- **No autorizado todavía:** se crean solo con la aprobación expresa de responsable del proyecto, una vez revisado este plan.
- **Cómo:** desde la aplicación en la URL, con la sesión de responsable del proyecto, como cualquier alta (contacto `[syn] Control de abandono` y dos oportunidades `[syn] Control de abandono — no tocar`, sin responsable). Nunca por SQL, `seed-demo.mjs` ni scripts administrativos en el alojado. La versión ya desplegada (003) basta: la referencia es `created_at`, que existe desde `0002` y que `0003` no modifica (§5.1.1, comprobación 3).
- **Qué no se debe hacer con ellas** hasta D11: registrar actividades manuales (cambiarían la referencia a `last_followup_at`) ni cerrarlas (dejarían de estar abiertas). Mover de etapa o asignar responsable generan actividades de sistema y no cambian la referencia (R-03), pero se evita igualmente.
- **Evidencia:** responsable del proyecto anota la fecha y hora de creación que muestra el detalle (hora de Ciudad de México) para calcular el instante de entrada en «Abandonadas».

### 12.3 Cálculo de las 336 horas y relación con D11

- Regla: abandonada si `now() ≥ created_at + interval '336 hours'` (sin seguimientos manuales).
- `America/Mexico_City` está en UTC−06:00 todo el año (sin horario de verano desde 2022-10-30); por tanto, `created_at + 336 h` cae **a la misma hora de reloj de Ciudad de México, 14 días naturales después**.
- D11 es el **martes 2026-11-17**. Para que las oportunidades de control estén en «Abandonadas» a la hora H (Ciudad de México) en que responsable del producto revise D11, deben crearse **a más tardar el martes 2026-11-03 a la hora H** (`H − 336 h`).

| Creación (Ciudad de México) | Instante UTC | Entra en «Abandonadas» (Ciudad de México) | ¿Visible en D11 (2026-11-17)? |
|---|---|---|---|
| 2026-11-03 08:00 | 2026-11-03 14:00 | 2026-11-17 08:00 | Sí, desde las 08:00 |
| 2026-11-03 12:00 | 2026-11-03 18:00 | 2026-11-17 12:00 | Solo desde las 12:00 |
| 2026-11-03 18:00 | 2026-11-04 00:00 | 2026-11-17 18:00 | Solo desde las 18:00 |
| 2026-11-04 cualquier hora | — | 2026-11-18 | **No** |

- Recomendación operativa: crearlas el 2026-11-03 con al menos 1 h de margen antes de la hora prevista para la revisión de D11 (sin hora acordada, antes de las 08:00 de Ciudad de México). Si la autorización llega después del 2026-11-03, S004-AC-18 se desplaza al día en que se cumplan las 336 h y se comunica a responsable del producto (PRD-OPE-005).
- Comprobación previa en D11: en Seguimientos, «Abandonadas» con filtro «Todos» muestra las dos oportunidades de control con la marca; su «Último seguimiento» está vacío.

### 12.4 Mensaje para responsable del producto (borrador; lo envía responsable del proyecto)

> Hola, responsable del producto. Te adelanto un ajuste en el hito del martes 10 de noviembre (D7), para que lo tengas antes de la revisión.
>
> En D7 podrás comprobar en la URL, con tu cuenta, el registro de seguimientos, la próxima fecha de contacto, las oportunidades vencidas (en vivo: fijas una fecha a pocos minutos y la ves pasar a «Vencidas»), las pendientes, las que no tienen fecha, y el cierre como perdida y la reapertura.
>
> Las **abandonadas** (14 días sin seguimiento) no se pueden ver en la URL ese día sin cargar datos con fechas falsas en el entorno, y hemos decidido no hacerlo para no dejar datos de prueba permanentes. En D7 esa regla queda demostrada con las pruebas automáticas (te comparto la evidencia), y el **martes 17 de noviembre (D11)** podrás verla en la URL con unas oportunidades de control creadas desde la aplicación que para entonces habrán cumplido los 14 días.
>
> Para que puedas entrar con tu cuenta siguen pendientes de mi lado el alta de tu correo en la lista de acceso y el envío de correos de confirmación; te aviso en cuanto estén listos.

### 12.5 Inconsistencias de la revisión, resueltas

| Inconsistencia | Resolución |
|---|---|
| D7 y datos de demo en el alojado | D-004-11 (§12.1–§12.4); P-20 para la limpieza antes del uso real |
| Uso de `crm_poc_app` y roles de prueba | D-004-12 (§8.0) |
| Tipo de prueba de AC-FUP-03/04 | D-004-13 (§5.3, §8.2, §8.3); criterios a «I, E» |
| Momento y contenido de la actualización de `modelo-datos.md` | D-004-14 (§5.8) |

## 13. Evidencia necesaria

`docs/testing/sprint-004-evidence.md`: PR y SHA; runs de CI; SQL de `0003` revisado y opción del enum elegida con el resultado de las cuatro comprobaciones; planes `EXPLAIN (ANALYZE, BUFFERS)`; salida resumida de integración, `auth-e2e.sh docker`, `compose-smoke` y `pooler-smoke`; prueba de seed y purga; informe de axe; capturas sintéticas (Seguimientos en 4 pestañas a 1440/1024/375, detalle abierto y perdida, conflicto, tarjeta del pipeline); checklist design-system §9; limitación de AC-OPP-03 (D-004-3); salida de `schema-contract` y de la comprobación de `crm_app_test`; pruebas de zona horaria y de reloj real; desviación de D7 y mensaje enviado a responsable del producto (D-004-11). Tras B: comprobación SQL de solo lectura, SHA desplegado y recorrido de S004-AC-16; en D7, S004-AC-17; en D11, fecha y hora de creación de las oportunidades de control y S004-AC-18.

## 14. Estimación

| Dimensión | Estimación |
|---|---|
| Agente | **13–15 h** (tamaño **M**). Suma de las tareas Auto del §7: 13 h 10 min–15 h 30 min; incluye migración y evaluación del enum, RLS y permisos, rol `crm_app_test` y su comprobación, integración (límites, zonas horarias, reloj real), `EXPLAIN`, `schema-contract`, seed y purga, E2E, Compose y documentación. Si se alcanza el tope de alguna tarea, se recorta primero en documentación, no en pruebas |
| Reserva para CI y revisión | **+2 h** adicionales: iteraciones de CI (`auth-e2e` es el job más largo) y correcciones tras la revisión del PR |
| Supervisión (responsable del proyecto), aparte | **~3 h 20 min**: autorización (15 min), checkpoint visual (20–30 min), revisión del PR y del SQL de `0003` (45–60 min), fase B con migración y despliegue (45–60 min), oportunidades de control y registro de su hora (10 min, si se autorizan), envío del mensaje a responsable del producto (5 min), comprobación de S004-AC-18 en D11 (10 min) |
| Calendario | ~2–2.5 días efectivos. Con autorización el 2026-11-03, PR hacia el 2026-11-05/06 y fase B el 2026-11-06/09, antes de D7. Las oportunidades de control no dependen del sprint y deben crearse el 2026-11-03 (§12.3) |

Estimaciones orientativas, no garantías.

## 15. Checkpoints de implementación

| Fecha | Bloque | Hecho | Pruebas | Siguiente |
|---|---|---|---|---|
| 2026-11-02 | 0 | Plan fusionado (pull request, `0a42fce`); `feature/004-seguimientos` creada desde `main` | — | Tarea 1 |
| 2026-11-02 | 1–9 | `0003` (opción A del §5.1.1), dominio (`followups.ts`, `followup-rules.ts`, `datetime.ts`), `crm_app_test`, detalle, Seguimientos, tarjeta, navegación e Inicio (`352bd8c`) | Unitarias 111; integración 116 + 1 `todo`; `db:check` | Scripts y E2E |
| 2026-11-02 | 10–15 | `supabase-app-role-check.mjs` (004), `compose-smoke.sh` (0003), `seed-demo.mjs`, `purge-demo.mjs` con su SQL y procedimiento, `followups.spec.ts`, navegación y rutas sin sesión, `modelo-datos.md` (§3.2, §5, §7), design-system §10 y evidencias | Integración 121 + 1 `todo`; `auth-e2e` local y CI en el PR ([evidencias](../../testing/sprint-004-evidence.md)) | Revisión de responsable del proyecto; fase B con autorización |
