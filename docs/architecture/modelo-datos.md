# Modelo de datos del Mini CRM (PostgreSQL / Drizzle)

**Estado:** diseño de referencia alineado con DC-10 a DC-13; cada sprint añade sus tablas y columnas con migraciones aditivas (§3.1–§3.5). Reglas de negocio: [especificación funcional](../specs/01-especificacion-funcional.md).

| Migraciones | En la rama del pull request | Fusionadas en `main` | Aplicadas en Supabase de evaluación |
|---|---|---|---|
| `0000`–`0003` (acceso, negocio y seguimientos; Sprints 001–004) | Sí | Sí | Sí |
| `0004`–`0005` (webhook de Crisp e insights; Sprint 005) | Sí | Sí | Sí |
| `0006_signup_purchase` (signup, `sales`, `attributions`; Sprint 007) | Sí | Sí | Sí: `drizzle.__drizzle_migrations` = 7 ([evidencia 007](../testing/sprint-007-evidence.md), confirmada en la [del 009](../testing/sprint-009-evidence.md)) |
| `0007_sale_review` (revisión de ventas; Sprint 014, §3.5) | Sí | **No**: pull request abierto | **No**: requiere merge y autorización de responsable del proyecto |

Los Sprints 008–013 no añadieron migraciones. La tabla refleja el repositorio; antes de migrar, contrastarla con `drizzle.__drizzle_migrations` del entorno.

## 1. Modelo conceptual

```
usuario ──0..1 usuario de Supabase Auth (auth_user_id)
usuario 1──* oportunidad (responsable, opcional)
contacto 1──* identificador_contacto
contacto 1──* oportunidad 1──* actividad
oportunidad ── crisp_session_id (referencia externa única, 0..1)
contacto 1──* venta 1──0..1 atribución 0..1──1 oportunidad
venta *──0..1 usuario (revisor: reviewed_by, Sprint 014)
evento_integración ─(referencia)→ contacto / oportunidad / venta
```

## 2. Convenciones

- Claves primarias `uuid` con `gen_random_uuid()` (incluida en PostgreSQL ≥ 13; disponible en `postgres:17` y en Supabase).
- Fechas en `timestamptz`, siempre en UTC.
- `created_at` y `updated_at` en todas las tablas mutables.
- Importes en `numeric(14,2)`; moneda en `char(3)`.
- Enumeraciones como `pgEnum` de Drizzle; añadir un valor requiere migración.
- Sin funciones exclusivas de Supabase sin equivalente portable: ni Storage, Edge Functions ni `pg_cron`. **Excepción (DC-05 rev. 2):** Supabase Auth, con GoTrue autoalojado como equivalente en Docker (P-18). RLS se usa solo como defensa frente a la Data API en Supabase (A-5b), no como control de acceso de la aplicación.

## 3. Modelo lógico

### Acceso

| Tabla | Columnas principales | Restricciones e índices |
|---|---|---|
| `users` | `id`, `email` (normalizado, clave de la allowlist), `auth_user_id` (`uuid`, nulo hasta que la persona fija su contraseña; `auth.users.id`, sin FK entre esquemas), `name`, `role` (`admin` \| `user`), `active`, `last_login_at` | `UNIQUE(email)`, `UNIQUE(auth_user_id)`; `CHECK` de rol |
| `access_log` | `id`, `user_id` (nulo si se rechaza), `outcome` (`login_ok` \| `denied_*` \| `logout`), `at` | Índice `(at)`; sin tokens ni correos de terceros |

Credenciales y sesiones viven en Supabase Auth (esquema `auth`, gestionado por Supabase o por GoTrue en Docker). La migración `0001_supabase_auth` renombra `google_sub` a `auth_user_id` (`uuid`) y elimina `accounts` y `sessions` de Auth.js ([ADR-004](adr-004-sesiones-autorizacion.md) rev. 2).

### Negocio

| Tabla | Columnas principales | Restricciones e índices |
|---|---|---|
| `contacts` | `id`, `display_name`, `company`, `external_account_id`, `signed_up_at`, `first_contact_at`, `created_by` | `UNIQUE(external_account_id)` cuando no es nulo; el tipo (`prospecto` / `registrado`) se deriva |
| `contact_identifiers` | `id`, `contact_id → contacts`, `type` (`email` \| `phone`), `value_normalized`, `source`, `is_primary` | **`UNIQUE(type, value_normalized)`**; índice `(contact_id)` |
| `opportunities` | `id`, `contact_id → contacts`, `title`, `stage`, `owner_user_id → users` (nulo), `next_contact_at`, `last_followup_at`, `source` (`manual` \| `crisp`), `crisp_session_id` (referencia externa, nulo si es manual), `lost_reason`, `won_at`, `lost_at`, `version`, `created_by` | `CHECK(stage = 'perdida' ⇒ lost_reason no vacío)`; `CHECK(stage = 'ganada' ⇒ won_at no nulo)`; **`UNIQUE(crisp_session_id)`**: una oportunidad por conversación, en cualquier etapa (DC-11; PostgreSQL admite varios nulos); índices `(stage, next_contact_at)`, `(stage, last_followup_at)`, `(owner_user_id, stage)`, `(contact_id, created_at)` |
| `activities` | `id`, `opportunity_id → opportunities`, `kind` (`manual` \| `system`), `type`, `body`, `metadata` (jsonb sin datos personales), `occurred_at`, `created_by → users` (nulo si es de sistema) | Índice `(opportunity_id, occurred_at)`; solo inserción (sin `UPDATE` ni `DELETE` desde la aplicación) |
| `sales` | `id`, `contact_id → contacts`, `external_sale_id`, `status` (`pending_review` \| `confirmed` \| `rejected`; estado **comercial**, lo decide el backend), `amount`, `currency`, `occurred_at` (fecha efectiva; **nulo si el origen no la aporta**, nunca la hora de recepción), `received_at`, `is_autocharge`, `category`, `reviewed_by → users`, `reviewed_at`, `review_note` | **`UNIQUE(external_sale_id)`**; `CHECK(status = 'confirmed' ⇒ amount y currency no nulos)`; revisión con una sola resolución terminal (§3.5); índice `(contact_id, occurred_at)` |
| `attributions` | `sale_id → sales` (PK), `opportunity_id → opportunities`, `rule_version`, `attributed_at` | La PK garantiza **una atribución por venta**; **`UNIQUE(opportunity_id)`** garantiza **una compra atribuida por oportunidad** en el MVP (DC-12). Las ventas sin atribución no tienen fila. El desglose `ganada` / «`perdida` con compra» se deriva de `opportunities.stage` (DC-10: sin columnas redundantes) |

### 3.1 Implementado en el Sprint 003 (migración `0002_business_tables`)

Detalle y motivos en el [plan del Sprint 003 §5](../planning/sprints/sprint-003.md#5-modelo-de-datos-y-migración).

- **Creado:** `contacts` (`display_name`, `company`, `version`, `created_by`, fechas), `contact_identifiers` (todas las columnas de la tabla), `opportunities` (`contact_id`, `title`, `stage`, `owner_user_id`, `source`, `version`, `created_by`, fechas) y `activities` (todas las columnas; `type` solo con `created`, `stage_changed` y `owner_changed`).
- **Diferencias con la tabla anterior:**
  - `contacts.version`: la edición de contactos también usa concurrencia optimista;
  - correo con `CHECK` de un solo `@`, sin espacios y ≤ 254 caracteres; teléfono con `CHECK` E.164;
  - índice único parcial `(contact_id, type) WHERE is_primary`;
  - índices del Kanban `(stage, updated_at DESC, id DESC)` y `(owner_user_id, stage, updated_at DESC, id DESC)` para la paginación por cursor, en lugar de `(owner_user_id, stage)`;
  - disparadores `activities_immutable` (rechaza `UPDATE` y `DELETE` por fila) y `activities_no_truncate` (rechaza `TRUNCATE`, incluido el que llega en cascada), para cualquier rol, también el propietario (D-003-7).
- **Permisos en Supabase** (no portables): `docs/operations/sql/sprint-003-app-grants.sql` y su comprobación; en Docker Compose basta la migración.

### 3.2 Implementado en el Sprint 004 (migración `0003_followups`)

Detalle y decisiones en el [plan del Sprint 004 §5](../planning/sprints/sprint-004.md#5-modelo-de-datos-y-migración) (D-004-1…14). La prueba de integración `src/db/schema-contract.int.test.ts` comprueba en el catálogo de PostgreSQL cada objeto de esta sección (D-004-14).

- **Columnas nuevas de `opportunities`** (todas `timestamp with time zone` o `text`, nulas): `next_contact_at`, `last_followup_at` (desnormalizada: `occurred_at` de la última actividad manual, escrita en la misma transacción), `lost_reason`, `lost_at`, `won_at`.
- **`CHECK` de `opportunities`:**
  - `opportunities_lost_check`: `stage <> 'perdida'` o (`lost_at` no nulo y `lost_reason` con 1–500 caracteres tras `btrim`);
  - `opportunities_not_lost_check`: `stage = 'perdida'` o (`lost_at` y `lost_reason` nulos);
  - `opportunities_won_check`: `stage <> 'ganada'` o `won_at` no nulo (DC-13);
  - `opportunities_closed_next_contact_check`: etapa abierta o `next_contact_at` nulo.
- **Tipos de actividad** (`activity_type`, en este orden): de sistema `created`, `stage_changed`, `owner_changed`; manuales `nota`, `llamada`, `correo`, `mensaje`, `reunion`, `otra`; de sistema `next_contact_changed`, `closed_lost`, `reopened`.
- **`CHECK` de `activities`:**
  - `activities_kind_type_check`: `kind = 'manual'` si y solo si `type::text` es un tipo manual;
  - `activities_body_check` (sustituye a la del 003): manual y `reopened` con `body` de 1–2000 caracteres, `closed_lost` con `body` de 1–500 (motivo) y el resto con `body` nulo (D-004-2). `metadata` solo lleva etapas, IDs e instantes ISO.
- **Índices parciales** (sustituyen a `(stage, next_contact_at)` y `(stage, last_followup_at)` de la tabla anterior; el segundo no servía para la regla con `coalesce`):
  - `opportunities_open_next_contact_idx`: `(next_contact_at, id) WHERE stage IN ('nueva', 'contactada', 'en_negociacion') AND next_contact_at IS NOT NULL` (vencidas y pendientes);
  - `opportunities_open_followup_ref_idx`: `(COALESCE(last_followup_at, created_at), id) WHERE stage IN ('nueva', 'contactada', 'en_negociacion')` (abandonadas).
- **Permisos:** sin tablas nuevas; los privilegios del 003 bastan y su comprobación sigue en verde tras `0003`.
- **Pendiente para sprints posteriores:** `contacts.first_contact_at`. Las columnas de signup, `sales`, `attributions` y la regla de reapertura llegaron en el Sprint 007 (§3.4).

### 3.3 Implementado en el Sprint 005 (migración `0004_crisp_webhook`)

Decisiones D-005-1…9 y pruebas en la [evidencia del Sprint 005](../testing/sprint-005-evidence.md).

- **`opportunities.crisp_session_id`** (`text`, 1–200): `UNIQUE` `opportunities_crisp_session_id_key` (DC-11) y `opportunities_crisp_session_check`: presente si y solo si `source = 'crisp'`.
- **`integration_events`** como en la tabla «Integración», sin `sale_id` (llega con las ventas): enums `integration_source` e `integration_event_status`; `CHECK` de longitud de la clave (1–300), `payload_sha256` hexadecimal y `review_reason` presente si y solo si `needs_review`. `payload_minimized` no guarda valores de contacto (D-005-2).
- **`integration_failures`**: `http_status` 400–599 y `error_code` estable (`^[a-z_]{1,64}$`); la aplicación inserta y, desde el Sprint 012, lee los últimos 50 para la vista de administración (sin actualizar ni borrar).
- **Permisos en Supabase:** `docs/operations/sql/sprint-005-app-grants.sql` y su comprobación.
- **Migración `0005_crisp_insights`** (D-005-10): `opportunities.crisp_website_id` (`text`, 1–200) y `opportunities.crisp_insights` (`jsonb` objeto, ≤ 16 KiB), snapshot comercial de la primera pulsación de «Datos CRM» ([catálogo §5–§6](../integrations/source-system-api-catalog.md#5-enriquecimiento-de-una-oportunidad-qué-guardar)). `opportunities_crisp_snapshot_check`: ambos solo en oportunidades `crisp`. Aditiva y anulable; los permisos de tabla de 003 la cubren.

### 3.4 Implementado en el Sprint 007 (migración `0006_signup_purchase`)

Decisiones D-007-1…7 en el [plan del Sprint 007](../planning/sprints/sprint-007.md); pruebas en la [evidencia](../testing/sprint-007-evidence.md).

- **`contacts`:** `external_account_id` (`text`, 1–100, `UNIQUE` `contacts_external_account_id_key`; varios nulos) y `signed_up_at` (se conserva la más antigua). `first_contact_at` sigue pendiente.
- **`sales`** y **`attributions`** como en la tabla «Negocio»: `sale_status` (`pending_review` \| `confirmed`), `amount numeric(14,2) ≥ 0`, `currency ~ '^[A-Z]{3}$'`, `sales_confirmed_check`, `UNIQUE(external_sale_id)`; `attributions` con PK `sale_id`, `UNIQUE(opportunity_id)` y `rule_version` (`DC-12`).
- **`integration_events.sale_id`** → `sales`.
- **Tipos de actividad** de sistema `signed_up` y `purchase_attributed`; el paso a `ganada` registra `stage_changed`.
- **Atribución** según §6 (bloqueo del contacto, selección con `LIMIT 1 FOR UPDATE`); la reapertura de una `perdida` con compra atribuida se rechaza (AC-OPP-03).
- **Permisos en Supabase:** `docs/operations/sql/sprint-007-app-grants.sql` y su comprobación; administración (Sprint 012): `sprint-012-app-grants.sql` (`INSERT (id, email, role)` en `users`, `SELECT` en `integration_failures`).

### 3.5 Sprint 014: revisión de ventas (migración `0007_sale_review`, pull request, pendiente de merge)

Decisiones D-014-03, 08, 09, 12–18 en el [plan del Sprint 014](../planning/sprints/sprint-014.md); contrato en [contratos §3](../specs/03-contratos-integracion.md#3-compra--post-apiwebhookspurchase-ruta-propuesta). **No aplicada en Supabase alojado.**

- **Migración aditiva:**
  - `ALTER TYPE sale_status ADD VALUE 'rejected'`;
  - `sales.reviewed_by text` → `users(id)` `ON DELETE RESTRICT` (`sales_reviewed_by_users_id_fk`), `sales.reviewed_at timestamptz` y `sales.review_note text`, todas anulables.
  - No hay tabla `sale_reviews`, no se borra ni renombra nada y no cambian los permisos: `UPDATE` sobre `sales` ya es de tabla (`sprint-007-app-grants.sql`, `docker/db/app-grants.sql`).
- **`CHECK`** (comparan `status::text`, porque `rejected` se añade en la misma transacción, §7):
  - `sales_review_check`: `reviewed_by` y `reviewed_at` van juntos, y una `pending_review` no tiene revisor.
  - `sales_rejected_check`: `rejected` ⇒ `reviewed_by` y `review_note` no nulos (motivo obligatorio).
  - `sales_review_note_check`: `review_note` nula o de 1 a 1000 caracteres sin contar espacios exteriores.
- **Estado comercial frente al evento:** `integration_events.status` y su clave guardan lo que mandó el origen; `sales.status` es la clasificación del backend. Una confirmación del origen sin fecha, sin importe o en otra moneda deja la venta `pending_review` y el evento `needs_review` con `review_reason` `missing_occurred_at`, `missing_amount` o `unsupported_currency`; el evento conserva `status=confirmed` en `payload_minimized`. Otros motivos: `identity_conflict`, `amount_mismatch` y `sale_rejected` (confirmación del origen sobre una venta rechazada). `sandbox=true` no crea filas; `success=false` crea un evento `processed` con clave `purchase:<sale_id>:unsuccessful`, sin contacto ni venta.
- **Confirmar** (`confirmPendingSale`, `src/crm/sale-review.ts`): admin activo revalidado en la transacción; venta bloqueada; solo desde `pending_review` (`UPDATE … WHERE status = 'pending_review'`; la segunda resolución recibe `conflict`). Exige importe y fecha efectiva, de la venta o capturados; capturar exige evidencia en `review_note`; la fecha capturada se valida estrictamente (calendario real, zona explícita, no futura). `currency` queda `MXN`; un importe en otra moneda nunca se reetiqueta. Atribuye con DC-12/DC-13 en la misma transacción; las actividades llevan `created_by` = revisor.
- **Rechazar** (`rejectPendingSale`): mismo control de actor, bloqueo y condición; motivo obligatorio. `rejected` es terminal: ningún webhook posterior la cambia ni repara su fecha. No atribuye ni cuenta en los indicadores, que filtran `status = 'confirmed'`.
- **`reviewed_by` y `reviewed_at` los fija el servidor;** el cliente nunca los envía.

### Integración

| Tabla | Columnas principales | Restricciones e índices |
|---|---|---|
| `integration_events` | `id`, `source` (`crisp` \| `signup` \| `purchase`), `idempotency_key`, `external_event_id`, `schema_version`, `status` (`processed` \| `needs_review`; un duplicado no crea fila), `payload_minimized` (jsonb), `payload_sha256`, `received_at`, `processed_at`, `contact_id`, `opportunity_id`, `sale_id`, `review_reason` | **`UNIQUE(source, idempotency_key)`**; índices `(status)`, `(received_at)` |
| `integration_failures` | `id`, `source`, `idempotency_key_hash`, `http_status`, `error_code`, `at` | Índice `(at)`; se escribe **fuera** de la transacción de negocio; sin payload |

## 4. Integridad referencial

- Las relaciones son `ON DELETE RESTRICT`, salvo `sessions` (cascada). No hay borrado físico de negocio (R-13).
- `opportunities.version` es un entero que se incrementa en cada edición; se usa para la concurrencia optimista.
- `last_followup_at` y `contacts.first_contact_at` son valores desnormalizados. Se mantienen en la misma transacción que la actividad o la oportunidad que los origina.

## 5. Reglas calculadas sin tareas programadas

Vencida, abandonada, pendiente y sin programar se calculan en la consulta (R-17); no se guarda ningún estado temporal, así que no hace falta cron ni `pg_cron`, y el comportamiento es igual en Render/Supabase y en Docker. Implementado en el Sprint 004 (`src/crm/followup-rules.ts`, D-004-1, D-004-13):

- **SQL como única fuente:** los listados, sus contadores, las marcas de las tarjetas del Kanban y el detalle usan los mismos predicados; no hay copia en TypeScript.
- **Instante de referencia único:** cada página obtiene una vez `now()` de PostgreSQL (texto UTC con microsegundos) y lo pasa como `$ahora` a todas sus consultas. Las escrituras validan «fecha futura» con `now()` de su transacción.
- **Reglas**, solo en etapas abiertas (lista literal `stage IN ('nueva', 'contactada', 'en_negociacion')`, para que el planificador pueda usar los índices parciales):
  - vencida: `next_contact_at IS NOT NULL AND next_contact_at < $ahora`;
  - pendiente: `next_contact_at >= $ahora`;
  - sin programar: `next_contact_at IS NULL`;
  - abandonada: `COALESCE(last_followup_at, created_at) <= $ahora - interval '336 hours'` (14 × 24 h exactas; nunca `'14 days'`, que depende de la zona horaria de la sesión). Escrita contra la expresión indexada.
- **Índices:** los dos parciales del §3.2. Validados con `EXPLAIN (ANALYZE, BUFFERS)` sobre ~10 000 filas representativas ([evidencia del 004](../testing/sprint-004-evidence.md)): vencidas → `Bitmap Index Scan` en `opportunities_open_next_contact_idx`; pendientes → `Index Only Scan` en el mismo; abandonadas → `Index Scan` en `opportunities_open_followup_ref_idx`; ningún `Seq Scan` sobre `opportunities`.

## 6. Transacciones y concurrencia

- **Webhook** ([ADR-003](adr-003-idempotencia-webhooks.md)): una única transacción que:
  1. Inserta en `integration_events` con `ON CONFLICT (source, idempotency_key) DO NOTHING`. Si el evento ya existía, se devuelve `duplicate` con los IDs guardados.
  2. Resuelve la identidad.
  3. Aplica los efectos.
  4. Actualiza el evento con los IDs resultantes.

  Si algo falla, la transacción se revierte entera y el reintento parte de cero. Dos peticiones concurrentes iguales quedan serializadas por el índice único; la segunda ve el conflicto.
- **Identidad concurrente:** los identificadores se insertan con `ON CONFLICT (type, value_normalized) DO NOTHING`. Si no se insertó, se relee el dueño. Ante una violación de unicidad en otra tabla, la transacción se reintenta una vez.
- **Una oportunidad por conversación (DC-11):** la garantiza `UNIQUE(crisp_session_id)`. Si dos eventos concurrentes intentan crearla, el segundo choca con la restricción, relee y reutiliza la existente.
- **Atribución (DC-12, DC-13):** dentro de la transacción de la venta confirmada con `occurred_at` no nulo y contacto inequívoco:
  1. **Bloqueo por contacto:** `SELECT … FROM contacts WHERE id = $1 FOR UPDATE`. Serializa las compras del mismo contacto, sin bloquear a otros contactos.
  2. **Selección:** oportunidades del contacto con `created_at < occurred_at` y `NOT EXISTS` atribución, ordenadas por (abierta primero, `created_at DESC`, `id ASC`) con `LIMIT 1`.
  3. Se inserta la atribución. Si la oportunidad estaba abierta, se marca `ganada` con `won_at = occurred_at`; si estaba cerrada, no se toca su etapa ni sus fechas.
  - La PK `sale_id` impide atribuir dos veces una venta, y `UNIQUE(opportunity_id)` impide dos compras en una oportunidad, como red de seguridad si se omitiera el bloqueo.
  - Con compras concurrentes del mismo contacto, la segunda espera al bloqueo y ve ya la atribución de la primera, así que elige la siguiente elegible o ninguna.
  - Sin oportunidad elegible no se escribe en `attributions` y nunca se crea una oportunidad.
  - **Consultas de indicadores:** «ventas atribuibles» (DC-16) se calcula con `EXISTS` sobre oportunidades del contacto con `created_at < sales.occurred_at`, independiente de `attributions`. Las conversiones y los tiempos usan `attributions`. Índice `(contact_id, created_at)` en `opportunities` (ya previsto).
- **Compras (Sprint 014):** el webhook de compra bloquea primero la venta (`SELECT … FROM sales WHERE external_sale_id = $1 FOR UPDATE`) y después el contacto y la oportunidad; la revisión del admin sigue el mismo orden (venta → contacto → oportunidad). Así se serializan todas las entregas de un `sale_id` y la reparación de `occurred_at`: un reenvío con la clave `purchase:<sale_id>:confirmed` de una venta `pending_review` solo por `missing_occurred_at` completa la fecha en la misma venta y el mismo evento en lugar de responder `duplicate` (§3.5, contratos §3).
- **Edición desde la interfaz:** `UPDATE … WHERE id = $1 AND version = $2`. Si no actualiza ninguna fila, se devuelve 409 (AC-OPP-06).
- **Aislamiento:** `READ COMMITTED` por defecto. La corrección depende de las restricciones únicas, no del nivel de aislamiento.

## 7. Migraciones

- Se generan con `drizzle-kit generate` desde `src/db/schema.ts`. El SQL se revisa y se versiona en `drizzle/`.
- Se aplican **solo de forma explícita**, nunca durante el build ni el arranque:
  - Local y Docker: `npm run db:migrate` o `docker compose --profile tools run --rm migrate`.
  - Supabase de evaluación: el agente puede aplicar migraciones tras merge y CI verde, siguiendo íntegramente el procedimiento de [autonomia-operativa.md](../operations/autonomia-operativa.md). No requiere aprobación individual por migración.
- Toda migración destructiva (borrar o renombrar columnas, cambiar tipos con pérdida) requiere autorización expresa y un respaldo previo. Se prefiere migrar en varios pasos: añadir, rellenar y retirar.
- Antes de cada migración alojada: prueba local con PostgreSQL compatible, inspección del SQL, confirmación del proyecto de evaluación, respaldo verificable (pg_dump exitoso, SHA-256 y `pg_restore --list`; restauración desechable cuando sea viable), comprobación de compatibilidad y postchecks de esquema/datos/permisos/RLS.
- **Rollback:** por defecto se corrige hacia adelante con una nueva migración. Restaurar un respaldo sobre una base existente es destructivo y requiere autorización expresa; un rollback de aplicación no revierte el esquema.
- Los datos de demo se cargan con un script separado y explícito; no son una migración (`scripts/seed-demo.mjs`, solo loopback en el Sprint 004; su purga controlada, `scripts/purge-demo.mjs`, en [purga-datos-demo.md](../operations/purga-datos-demo.md)).
- **`0003_followups` (Sprint 004):** opción A de la [evaluación del plan §5.1.1](../planning/sprints/sprint-004.md#511-valores-nuevos-del-enum-corrección-obligatoria-1): `ALTER TYPE … ADD VALUE` dentro de la transacción única del migrador; ningún valor nuevo se usa como enum en esa transacción (los `CHECK` comparan `type::text`). Verificada desde cero y desde `0002` con datos (mismas actividades y `created_at`, disparadores habilitados). **Los valores añadidos a un enum no se pueden retirar**; el rollback de emergencia, antes de datos reales y con autorización, borra columnas, índices y `CHECK` nuevos y restaura el `CHECK` anterior, dejando esos valores sin uso.
- **`0007_sale_review` (Sprint 014, sin aplicar en el entorno alojado):** mismo patrón que `0003`, con `ADD VALUE 'rejected'` y `CHECK` sobre `status::text`. Verificada desde cero (suite de integración y Compose smoke) y desde `0006` con ventas existentes (`confirmed` con y sin fecha y `pending_review`): las filas quedan intactas con las columnas nuevas nulas. Rollback de emergencia, con autorización: borrar las tres `CHECK`, la FK y las tres columnas; `rejected` queda sin uso.
- **Antes de la primera migración real:** corregir el hallazgo QA F-03, porque `scripts/migrate.mjs` informa éxito si se ejecuta desde otro directorio ([impacto en el plan](../planning/impacto-especificacion-plan.md)).

## 8. Privacidad, errores, observabilidad y recuperación

- **Minimización:**
  - Solo se persisten los campos de los contratos.
  - `payload_minimized` guarda la envoltura validada, sin campos ignorados; nunca mensajes de Crisp, IP, user agent ni UTM.
  - Su retención recomendada es de 90 días (P-09); después se vacía y se conservan el hash y los IDs.
- **Logs estructurados (JSON):**
  - Incluyen `request_id`, ruta, origen, hash de la clave de idempotencia, resultado y duración.
  - Sin correos, teléfonos, tokens, cookies ni cuerpos de petición.
  - Los errores 4xx y 5xx de webhooks también se registran en `integration_failures`.
- **Errores:** respuestas JSON con un `code` estable y sin trazas internas. En la interfaz, mensajes accionables. Los fallos de enriquecimiento no bloquean (DC-03).
- **Observabilidad del MVP:**
  - `GET /api/health` (proceso, sin base de datos; ya existe).
  - Una vista de `admin` con eventos `needs_review` y fallos recientes.
  - Los logs de la plataforma.
  - Un healthcheck con base de datos es opcional y separado.
- **Recuperación:**
  - Respaldo con `pg_dump` y restauración probada en Docker (criterio 3 de ADR-001).
  - En Supabase, los respaldos dependen del plan. No se asume que el plan gratuito los incluya hasta verificarlo.
  - Los eventos se pueden reenviar desde n8n de forma segura gracias a la idempotencia.

## 9. Portabilidad Vercel/Supabase ↔ Docker/PostgreSQL

| Aspecto | Vercel + Supabase | Docker Compose | Estado |
|---|---|---|---|
| Motor | PostgreSQL gestionado (versión del proyecto por verificar) | `postgres:17-alpine` | Mismo SQL estándar; versión de Supabase por confirmar |
| Conexión | Funciones serverless: requiere el *pooler* de Supabase (modo transacción), probablemente con `prepare: false` en postgres.js | Conexión directa (`max` 5) | **No probado**: verificar sentencias preparadas y límites de conexiones |
| Migraciones | Ejecución manual autorizada | Servicio `migrate` bajo demanda | Mismo mecanismo |
| Autenticación | Supabase Auth gestionado; hook de allowlist; SMTP propio (P-17) | GoTrue autoalojado (`supabase/auth`) sobre el mismo PostgreSQL; Mailpit en local | Equivalente por demostrar (P-18) |
| Tareas programadas | No hacen falta (R-17) | No hacen falta | Equivalente por diseño |
| Respaldos | Según el plan de Supabase | `pg_dump` | Restauración por probar en ambos |

La portabilidad solo se afirma tras probarla (DC-01). Hoy solo está probado el bootstrap (Compose smoke del pull request).
