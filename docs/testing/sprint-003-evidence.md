# Evidencias — Sprint 003 (contactos y oportunidades)

Plan: [sprint-003.md](../planning/sprints/sprint-003.md) (aprobado el 2026-11-02). Rama: `feature/003-contactos-oportunidades`.
Datos: solo sintéticos (`[syn] …`, `*.example.test`, teléfonos `+52 55 0000 xxxx`) en PostgreSQL efímero y en el Supabase local de la CLI. **Ninguna prueba toca Supabase alojado ni Render**; no se aplicó SQL fuera de entornos locales desechables.

## Verificación local (macOS, Node 24.22.1, Docker 28.3.2), 2026-11-02

| Comando | Resultado |
|---|---|
| `npm run lint` | 0 errores (1 aviso previo en `eslint.config.mjs`) |
| `npm run typecheck` | OK |
| `npm test` | 10 archivos, **90** pruebas OK (43 nuevas en `src/crm/`: tabla §5.2.1 de teléfonos, correos, reglas de etapas y formularios, fechas en `America/Mexico_City`) |
| `npm run test:integration` (PostgreSQL 17 efímero) | 3 archivos, **84** pruebas OK (nuevas: contactos, restricciones SQL, oportunidades, concurrencia, inmutabilidad y paginación keyset; 70 en la primera entrega, +14 en la revisión). Ver observación sobre tiempos abajo |
| `npm run db:check` | OK |
| `npm run build` | OK (8 rutas nuevas bajo `/app`) |
| `npx playwright test` (job `app`, sin sesión, con las variables de marcador de posición del job) | 29 pasan, incluidas las 5 rutas nuevas → `307 /login` sin marcado del shell |
| `./scripts/auth-e2e.sh docker` | **PASS**: `main` 18/18 y `after-restart` 1/1 sin modificar `auth-supabase.spec.ts`; fase `crm` (nueva) **8/8**; fase `shell` 5/5 (con la aserción de navegación actualizada) |
| `supabase-local-setup.mjs` dentro de `auth-e2e` | `sprint-003-app-grants.sql` aplicado dos veces, `sprint-003-app-grants-check.sql` sin excepción y `supabase-app-role-check: OK` |
| `./scripts/compose-smoke.sh` | `SMOKE: PASS`, con «business tables and activities triggers present (0002)» (los dos disparadores) y una fila de `contacts` persistida tras recrear el contenedor de base de datos |
| `./scripts/pooler-smoke.sh` | `POOLER SMOKE: PASS` |

## Migración `0002_business_tables`

- Generada con `drizzle-kit generate`; solo aditiva (no toca `users`). Añadido a mano: función `activities_reject_change` y disparadores `activities_immutable` (`BEFORE UPDATE OR DELETE`, por fila) y `activities_no_truncate` (`BEFORE TRUNCATE`, por sentencia) (D-003-7).
- Índices del Kanban `(stage, updated_at DESC NULLS FIRST, id DESC NULLS FIRST)` y `(owner_user_id, stage, …)`: `NULLS FIRST` coincide con el `ORDER BY … DESC` por defecto (la primera generación producía `NULLS LAST`, que no sirve a esa ordenación).
- Aplicada desde cero y sobre `0001` en el PostgreSQL de integración, en Compose y en el Supabase local.

## Permisos de Supabase (§5.4)

- **Orden real** en `scripts/supabase-local-setup.mjs`: A-5a → migraciones → `local-app-role.sql` → `sprint-003-app-grants.sql` ×2 → `sprint-003-app-grants-check.sql` + `supabase-app-role-check.mjs` → hook.
- **Prueba negativa adicional** (PostgreSQL efímero con los roles `anon`, `authenticated`, `service_role` y `crm_poc_app` emulados): tras `grant delete on activities to crm_poc_app` y `grant select on contacts to anon`, ambas comprobaciones fallan con el motivo; al volver a aplicar el script se restauran; con RLS desactivada en `opportunities`, el check falla.
- `supabase-app-role-check.mjs` comprueba con operaciones reales (en transacciones revertidas): escrituras permitidas de `crm_poc_app` con **exactamente una fila afectada** (`RETURNING`) en `UPDATE contacts`, `UPDATE opportunities` y `DELETE contact_identifiers`, `42501` en `UPDATE`/`DELETE`/`TRUNCATE` de `activities` y `DELETE` de `contacts`/`opportunities`, `42501` en `SELECT`/`INSERT` para los tres roles de la Data API y `23001` del disparador para el propietario en `UPDATE` y `TRUNCATE`.

## Criterios

| Criterio | Evidencia | Estado |
|---|---|---|
| S003-AC-01 | `contacts.int.test.ts` (normalización, duplicado con dueño, carreras), `normalize.test.ts`; E2E: alta, duplicado con enlace y **edición de correo y teléfono desde la interfaz** con valores normalizados tras recargar y en PostgreSQL | Cumplido |
| S003-AC-02 | `opportunities.int.test.ts` (`nueva` + `created`); E2E alta desde la ficha y edición del título | Cumplido |
| S003-AC-03 | Integración: 7 casos de keyset y cursores manipulados (incluidas fechas imposibles) rechazados sin consultar; E2E: «Mostrando 50 de 52» → «Cargar más» → 52 ids únicos, foco en la primera nueva, mover una de la página 2 → primera de «Contactada» con el filtro conservado | Cumplido |
| S003-AC-04 | `rules.test.ts` y `moveStage` rechaza `ganada`/`perdida` sin cambios | Cumplido |
| S003-AC-05 | `assignOwner` con actividades y rechazo de inactivo; E2E asignación | Cumplido |
| S003-AC-06 | Integración secuencial y con `Promise.all` (oportunidades y contactos); E2E con dos pestañas para **oportunidades y contactos** (aviso visible, sin sobrescribir) | Cumplido |
| S003-AC-07 | E2E: cerrar sesión y volver a entrar; `compose-smoke` con recreación del contenedor | Cumplido |
| S003-AC-08 | `contacts.int.test.ts` (CHECK de correo §5.1.1, teléfono, unicidad, principal, longitudes, `RESTRICT`) y disparador | Cumplido |
| S003-AC-09 | `ui.spec.ts` (5 rutas); `requireUser()` en cada página y acción; 18 + 1 E2E de autenticación sin modificar | Cumplido |
| S003-AC-10 | Check SQL + comprobación de comportamiento + E2E como `crm_poc_app` | Cumplido |
| S003-AC-11 | axe sin infracciones en lista, formulario, duplicado, ficha, detalle, conflicto y pipeline; sin desplazamiento horizontal a 1440/1024/375 en las 5 pantallas; navegación «Inicio · Pipeline · Contactos» | Cumplido |
| S003-AC-12 | CI del pull request (`489cb79`, 4/4) y de `main` tras el merge (`c11df8e`, 4/4) | Cumplido |
| S003-AC-13 | Búsqueda de patrones en el diff; `metadata` sin correos, teléfonos ni nombres (prueba de integración); sin cambios en `src/auth`, `src/proxy.ts` ni configuración externa | Cumplido |
| S003-AC-14 (B) | [Fase B](#fase-b--publicación-2026-11-02): recorrido de responsable del proyecto en Render y comprobación de solo lectura en PostgreSQL | Cumplido (2026-11-02) |
| S003-AC-15 (B, D7) | B hecha; sigue dependiendo del Sprint 004 y de P-01, P-11 y P-17 | Pendiente |

## Revisión de responsable del proyecto (pull request)

| Observación | Cambio | Prueba |
|---|---|---|
| 1. Cursor con fecha bien formada pero imposible | `decodeCursor()` valida mes, día (con años bisiestos), hora, minuto y segundo como enteros, sin convertir a `Date` (se conservan los microsegundos), y año ≥ 1 | `opportunities.int.test.ts`: `2026-99-99T99:99:99.123456Z`, 30 de febrero, 29 de febrero de 2026 y de 1900, 31 de abril, mes y día `00`, hora 24, minuto y segundo 60, año `0000` → `loadColumnPage` devuelve `{ ok: false }` sin consultar (ni error de PostgreSQL ni 500, porque `loadMoreAction` devuelve `null`); instantes reales (29-02-2028, 29-02-2000, `.000001`) se aceptan y consultan |
| 2. E2E de contactos | Dos pruebas nuevas en la fase `crm` (app en Docker como `crm_poc_app`, sin superusuario ni `BYPASSRLS`, con RLS) | Editar correo (`  ANA.EDITADA…@EXAMPLE.TEST `) y teléfono (`(55) 0001-xxxx`) → tras recargar, `ana.editada…@example.test` y `+52550001xxxx`, filas principales en `contact_identifiers` y `version + 1`. Dos pestañas con la misma versión: la primera guarda, la segunda ve «Otra persona cambió este contacto…», conserva lo que escribió y la base mantiene la empresa y el correo de la primera |
| 3. Filas afectadas en la comprobación de permisos | `UPDATE contacts`, `UPDATE opportunities` y `DELETE contact_identifiers` con `RETURNING`: exactamente una fila, el id esperado y, en los `UPDATE`, `version = 2`; además se relee el resultado como `crm_poc_app` | Roles emulados en PostgreSQL 17 efímero: positivo `OK`; con una política de `UPDATE` `using (false)` en `contacts`, otra restrictiva en `opportunities` y otra de `DELETE` en `contact_identifiers`, el script falla con «expected exactly 1 row, got 0» (antes esas sentencias terminaban sin error) |
| 4. `TRUNCATE` del propietario | Disparador `activities_no_truncate` (`BEFORE TRUNCATE … FOR EACH STATEMENT`) en `0002`; la comprobación SQL exige los dos disparadores; `supabase-app-role-check.mjs` espera `23001` en `TRUNCATE activities` del propietario | Integración: `truncate activities` y `truncate opportunities cascade` → `23001` y las actividades siguen ahí. Con el disparador desactivado, la comprobación SQL y el script fallan; al reactivarlo, pasan |

- `0002` se modificó en la rama porque aún no se ha aplicado fuera de entornos locales desechables; cuando se aplique en Supabase alojado (fase B) ya incluirá el disparador.
- El `reset` de las pruebas de integración desactiva `activities_no_truncate` solo durante su `TRUNCATE`, dentro de una transacción y únicamente en la base desechable.
- **Hallazgo de la CI en `e430d11`** (`auth-e2e (docker)` en rojo; los otros tres jobs en verde). Según la traza de Playwright, ninguna de las dos causas era un defecto del producto:
  - la prueba de oportunidad pulsaba «Asignar» y enseguida «Editar»; el formulario de edición se cargó mientras la asignación seguía en curso (875 ms), con `version` 1, y al guardar recibió el **conflicto legítimo** («Otra persona cambió esta oportunidad…»). Antes pasaba solo por la temporización. Ahora espera a que el historial muestre la asignación;
  - la prueba nueva de edición de contacto falló solo en el **reintento** de la CI: el reintento vuelve a ejecutar todo el grupo en serie sobre la misma base, crea otro contacto y el correo editado ya pertenecía al de la primera pasada (**rechazo correcto por duplicado**). Ahora correos y teléfonos incluyen el número de intento.
  - Comprobado en local forzando un fallo en el primer intento con `CI=1`: el grupo se reintentó completo y `crm` terminó con 7 pasan + 1 *flaky* (la provocada); sin el fallo forzado, 8/8.

## Hallazgos corregidos durante el sprint

- **Desbordamiento horizontal a 1024 px en el pipeline** (lo detectó la fase `crm`): con la sidebar visible, cada columna mide ~230 px y el nombre del responsable (`truncate` dentro de un `inline-flex` sin límite) empujaba 45 px fuera del viewport. Corrección: `max-w-full` en `OwnerLabel`, `grid-cols-[auto_minmax(0,1fr)]` en las listas de datos y el formulario de la tarjeta con `flex-wrap`. `expectNoHorizontalScroll` ahora indica la ruta y el elemento que desborda.
- **Selector ambiguo en el E2E de conflicto**: Next incluye un anunciador de rutas con `role="alert"`; la prueba filtra el aviso por su texto.

## Observación abierta (tiempos de integración en local)

La prueba «simultaneous edits with the same version» superó 3 veces el límite de 5 s de Vitest en las primeras ejecuciones locales, justo después de ciclos pesados de Docker. Después pasó en más de 170 ejecuciones (entre 24 y 56 ms) y no se reprodujo:
- un observador de `pg_stat_activity` no registró ninguna espera de más de 1 s (ni locks ni consultas activas);
- 300 aperturas paralelas de conexiones a PostgreSQL en Docker: p99 de 27 ms y máximo de 43 ms.

Un deadlock lo detecta PostgreSQL en ~1 s y la prueba fallaría con un error, no con un timeout. Se dio un margen explícito de 15 s a las dos pruebas de concurrencia. Si vuelve a ocurrir en CI (Linux, servicio PostgreSQL), se investiga como defecto.

## Evidencia visual

Las capturas originales de este sprint no se incluyen en la copia de portafolio porque muestran la marca corporativa de origen. La revisión visual confirmó que los registros visibles son sintéticos. Los escenarios y resultados textuales permanecen en este documento; los archivos originales se conservan en el repositorio fuente.

## Decisiones menores tomadas en la implementación

- Las ediciones bloquean la fila (`SELECT … FOR UPDATE`) y comparan `version`: con `READ COMMITTED`, la segunda transacción relee la fila ya confirmada y recibe el conflicto. Es equivalente a `UPDATE … WHERE version = $v` y permite conocer la etapa o el responsable anteriores para la actividad.
- `crm_poc_app` no tiene `UPDATE` sobre `contact_identifiers`: cambiar el correo o el teléfono principal borra el identificador anterior e inserta el nuevo.
- Formularios con `useActionState` (los valores se conservan si hay errores); mover etapa y asignar responsable con formularios y `redirect` (`?aviso=` con textos fijos; destinos limitados a `/app/pipeline` y al detalle).
- Si el responsable actual está inactivo, el selector lo muestra como «(inactivo)» para que guardar sin cambios no lo desasigne en silencio.
- La búsqueda de contactos usa `ILIKE` con `%` y `_` escapados, y coincidencia exacta del valor normalizado para correo y teléfono.
- Inicio conserva sus 6 tarjetas vacías, el texto «Sesión iniciada» y `data-testid`; solo cambian dos textos que ya no eran ciertos.

## Pendiente (B, con autorización)

Merge; en Supabase alojado: respaldo o comprobación previa → `0002` → `sprint-003-app-grants.sql` → `sprint-003-app-grants-check.sql`; despliegue manual en Render; recorrido de S003-AC-14 con datos `[syn]`. **Ejecutado el 2026-11-02:** ver la sección siguiente.

## Fase B — publicación (2026-11-02)

Autorizada por responsable del proyecto. Merge del pull request como *merge commit* `c11df8e` (incluye `489cb79`); CI de `main` 4/4 en verde. Proyecto Supabase `supabase-project-placeholder` (PostgreSQL 17.11), confirmado por responsable del proyecto en las variables de Render. Las operaciones administrativas se hicieron con `postgres` por el pooler de sesión (5432, TLS 1.3), con la credencial en un archivo local fuera del repositorio que no se imprimió; la aplicación sigue usando `crm_poc_app`. Las comprobaciones posteriores, con el MCP de solo lectura (`supabase_read_only_user`, `transaction_read_only = on`).

### Base de datos (UTC)

| Paso | Resultado |
|---|---|
| Comprobación previa | 2 migraciones (la última, `59a8c886416a` = `0001`); en `public`, solo `users`; sin tipos ni tablas de `0002`; privilegios por defecto de A-5a vigentes; sin bloqueos sobre `users` |
| Respaldo (19:51) | `pg_dump -Fc` completo con PostgreSQL 17 (Docker): 375 390 bytes, SHA-256 `7fdcb843…9159`. `pg_restore --list`: 593 entradas y 41 `TABLE DATA` (incluidas `public.users`, `drizzle.__drizzle_migrations` y `auth.*`). Se conserva fuera del repositorio, en el equipo de responsable del proyecto (`~/mini-crm-backups/`, con el log de `pg_dump` y el listado de `pg_restore`; permisos 600) |
| `0002` (19:55, 7 s) | `npm run db:migrate` desde un clon limpio de `c11df8e` tras `npm ci`. Resultado: 3 migraciones, la nueva con hash `1c58238ac6e2` (SHA-256 del archivo); 4 tablas, 5 tipos, `activities_immutable` y `activities_no_truncate` habilitados; 4 PK, 7 FK, 8 CHECK y 12 índices; tablas nuevas sin ACL de terceros; `users` con su fila |
| Permisos | `sprint-003-app-grants.sql` (SHA-256 `7c69a2fd…`) sin errores; `sprint-003-app-grants-check.sql` (`58158ca9…`): `NOTICE: sprint-003 grants: OK` |
| Privilegios efectivos | `crm_poc_app`: `SELECT, INSERT, UPDATE` en `contacts` y `opportunities`; `SELECT, INSERT, DELETE` en `contact_identifiers`; `SELECT, INSERT` en `activities`. `anon`, `authenticated` y `service_role`: ninguno. RLS activa en las 5 tablas de `public`; una política `crm_app_<tabla>` por tabla, solo para `crm_poc_app` (más `crm_auth_hook_users` en `users`, sin cambios) |

- **`lock_timeout` (desviación del procedimiento):** `PGOPTIONS='-c lock_timeout=5s'` se pasó, pero no tiene efecto: postgres.js no lee `PGOPTIONS` (probado en local: `lock_timeout = 0`) y Supavisor descarta el parámetro `options` de la URL (probado en solo lectura contra Supabase). Se sustituyó por un vigilante en una segunda conexión administrativa que cancelaba (`pg_cancel_backend`) la sentencia del migrador si esperaba un bloqueo más de 5 s; no tuvo que actuar. `statement_timeout = 2min` limitaba además cualquier espera.
- El archivo de la conexión no traía `sslmode`; se añadió `sslmode=require` en memoria en cada comando.
- `supabase-app-role-check.mjs` no se ejecuta contra el proyecto alojado (solo loopback, por diseño); la comprobación de comportamiento fue el recorrido S003-AC-14.

### Render

- Despliegue manual `SERVICE_OR_DEPLOYMENT_ID_REDACTED` del commit `c11df8e1f1433c3fc4f0513df79dbd0c4d45499f` (rama `main`; el log de Render muestra «Checking out [referencia de commit omitida]…»), de 19:56:24 a 19:57:27, estado **live**. Autodeploy `no`, plan free, variables sin cambios. Despliegue anterior: `SERVICE_OR_DEPLOYMENT_ID_REDACTED` (`0bab896`), disponible para rollback.
- Conexión real con Supabase: dos sesiones de `crm_poc_app` vía Supavisor (el pool de 2) abiertas a las 19:57:35 y 19:57:43, en uso a las 19:59:42. Logs de la aplicación: «Ready» y ningún error.
- GET públicos tras el despliegue, autorizados por responsable del proyecto (`https://crm.example.test`):

| Ruta | Resultado |
|---|---|
| `/api/health` | 200 |
| `/api/health/db` | 200 `{"status":"ok"}` |
| `/login` | 200 |
| `/app/contactos` | 307 → `/login` |
| `/app/pipeline` | 307 → `/login` |

### S003-AC-14 (responsable del proyecto, con su cuenta y datos sintéticos)

responsable del proyecto informa que completó el recorrido en Render (20:22–20:24 UTC): alta y edición de contacto, rechazo del correo duplicado, oportunidad, cambio de etapa, asignación, edición y persistencia tras cerrar sesión y volver a entrar. El agente no ejecutó el recorrido ni usó la cuenta de responsable del proyecto.

Comprobación de solo lectura en PostgreSQL (20:33 UTC), sin modificar datos:

| Comprobación | Resultado |
|---|---|
| Contacto sintético | 1 contacto, `[syn] Ana Prueba S004`, `version = 2` (una edición), `created_by` informado |
| Correo normalizado | `ana.prueba@example.test`, principal |
| Teléfono normalizado | `+525500000001`, principal; correo y teléfono en el mismo contacto |
| Duplicado | 1 solo contacto y 2 identificadores: el intento con el mismo correo no creó nada. El rechazo no deja registro en la base; el mensaje lo confirma responsable del proyecto |
| Oportunidad | 1, del contacto anterior, título «1er Seguimiento editado», origen `manual`, `version = 4` (alta + etapa + asignación + título) |
| Etapa y responsable | `contactada`; responsable: el usuario activo de la allowlist (el propio responsable del proyecto) |
| Historial | 3 actividades `system`: `created` (20:23:40, `{source}`), `stage_changed` a `contactada` (20:23:49, `{from, to}`) y `owner_changed` (20:23:59, `{from_user_id, to_user_id}`), todas con autor; `metadata` sin nombres, correos ni teléfonos. Editar el título no genera actividad (diseño del sprint) |
| Persistencia | Filas presentes 9 minutos después del recorrido, con `updated_at` de las 20:23–20:24 |

Observación: el título de la oportunidad no lleva el prefijo `[syn]`. No contiene datos personales ni de clientes.

### Riesgos aceptados y pendientes

- **Aceptado (E1):** `activities_reject_change()` tiene `EXECUTE` para `PUBLIC`, `anon`, `authenticated` y `service_role` por los privilegios por defecto de funciones. Una llamada directa falla («trigger functions can only be called as triggers», comprobado como `anon` en una transacción de solo lectura). Sin cambios de SQL.
- **Aceptado:** advisor `function_search_path_mutable` sobre la misma función (no referencia objetos ni es `SECURITY DEFINER`).
- **Falso positivo registrado:** advisor crítico «RLS disabled» en `drizzle.__drizzle_migrations`; los roles de la Data API no tienen `USAGE` en `drizzle` ni `SELECT` sobre la tabla.
- **Fuera del sprint:** advisor de Auth «Leaked Password Protection Disabled».
- **Pendientes:** S003-AC-15 y D7 (Sprint 004, P-01, P-11, P-17); validación visual manual del Sprint 002; respaldos periódicos (Supabase Free no los incluye).
- **Cerrado:** el archivo local de la credencial administrativa se eliminó tras la publicación (comprobado el 2026-11-02); las verificaciones posteriores usaron solo el acceso de solo lectura.
