# Evidencias — Sprint 004 (seguimientos y alertas)

Plan: [sprint-004.md](../planning/sprints/sprint-004.md) (aprobado: pull request, `0a42fce`, 2026-11-02). Rama: `feature/004-seguimientos`.
Datos: solo sintéticos (`[syn] …`, `[syn-demo] …`, `*.example.test`, teléfonos `+52 55 0000 xxxx`) en PostgreSQL efímero y en el Supabase local de la CLI. **Ninguna prueba toca Supabase alojado ni Render**; no se aplicó SQL fuera de entornos locales desechables, no se cargaron datos de demo ni se ejecutaron purgas fuera de ellos, y no se crearon las oportunidades de control (§12.2).

## Verificación local (macOS, Node 24.22.1, Docker 28.3.2, PostgreSQL 17), 2026-11-02

| Comando | Resultado |
|---|---|
| `npm run lint` | 0 errores (1 aviso previo en `eslint.config.mjs`) |
| `npm run typecheck` | OK |
| `npm test` | 11 archivos, **111** pruebas OK (nuevas: `datetime.test.ts`, conversión `datetime-local` ↔ instante y validación de textos) |
| `npm run test:integration` (PostgreSQL 17 efímero) | 8 archivos, **121** pruebas OK y **1 `todo`** (reapertura con compra atribuida, Sprint 008, D-004-3) |
| `npm run db:check` | OK |
| `./scripts/auth-e2e.sh docker` | **PASS**: `main` 18/18 y `after-restart` 1/1 sin modificar `auth-supabase.spec.ts`; `crm` (Sprint 003) 8/8; **seguimientos (nueva, `followups.spec.ts`) 8/8**; `shell` 5/5 con la navegación «Inicio · Pipeline · Seguimientos · Contactos»; `supabase-app-role-check: OK` con las escrituras del 004 |

Hallazgos de las ejecuciones locales de E2E, ya corregidos:
- La tabla de Seguimientos se desbordaba 6 px a 1024 px con el menú expandido. Ahora la tabla se muestra desde `xl` (1280 px) y por debajo se usa la lista apilada.
- La prueba de «Sin programar» buscaba la oportunidad en la primera página, pero la fase `crm` deja más de 50 oportunidades de la misma persona. La prueba lee las listas con «Sin asignar».
- El build de Docker falló por un error de tipos en una prueba nueva, corregido.

Capturas sintéticas (no versionadas, `E2E_SCREENSHOT_DIR`):
- detalle con seguimiento (1440 y 375), perdida y conflicto (1440);
- Seguimientos (1440, 1024 y 375) y pestaña «Vencidas» con las dos marcas (1440).

CI del pull request en `36df794` (run 41562096769): `app`, `compose-smoke` (incluye `pooler-smoke`), `auth-e2e (docker)` y `hygiene` en verde.

## Migración `0003_followups` (§5.1, §5.1.1)

- **Opción elegida: A** (`ALTER TYPE … ADD VALUE`, generada por `drizzle-kit`). Los `CHECK` comparan `type::text` y ningún valor nuevo se usa como enum dentro de la transacción única del migrador. No hizo falta la opción B (`activity_type_v2`).
- **Comprobaciones del §5.1.1:**
  1. **Desde cero:** `0000`–`0003` en una ejecución del migrador. Lo hacen la configuración de integración, `supabase-local-setup.mjs` (Supabase local, `auth-e2e`) y `compose-smoke.sh`.
  2. **Desde `0002` con datos** (`src/db/migration-0003.int.test.ts`, base propia creada y borrada por la prueba): oportunidades y actividades de los tres tipos previos.
  3. **Preservación:** mismo recuento y `md5` de `activities`; mismo `created_at` de `opportunities`; disparadores `activities_immutable` y `activities_no_truncate` habilitados (`tgenabled = 'O'`); permisos y RLS en Supabase local intactos (`sprint-003-app-grants-check.sql` y `supabase-app-role-check: OK`); `db:check` sin diferencias.
  4. **Tipos nuevos utilizables** tras el commit; los `CHECK` rechazan las combinaciones inválidas (`23514`).
- **`schema-contract`** (`src/db/schema-contract.int.test.ts`, como `crm_app_test`): columnas y tipos, los seis `CHECK` con su nombre y definición, los dos índices parciales con su `WHERE`, los 12 valores de `activity_type` en orden y los disparadores. Coinciden con [modelo-datos §3.2](../architecture/modelo-datos.md#32-implementado-en-el-sprint-004-migración-0003_followups).
- Una prueba del 003 que ponía `ganada` sin `won_at` se ajustó: el nuevo `opportunities_won_check` lo impide (DC-13).

## Índices parciales: `EXPLAIN (ANALYZE, BUFFERS)` (§5.4)

Datos: ~10 000 oportunidades sintéticas, ~70 % abiertas en tres etapas y ~30 % cerradas; ~5 % vencidas, ~10 % abandonadas, ~40 % sin próxima fecha. `ANALYZE` previo, ejecutado por el propietario. Consulta: la misma de cada lista (`viewCondition` + `viewOrder` + `LIMIT 50`), ejecutada como `crm_app_test` con RLS. Prueba: `followup-rules.int.test.ts`.

| Lista | Plan |
|---|---|
| Vencidas | `Limit > Sort > Bitmap Heap Scan > Bitmap Index Scan (opportunities_open_next_contact_idx)` |
| Pendientes | `Limit > Index Only Scan (opportunities_open_next_contact_idx)` |
| Abandonadas | `Limit > Index Scan (opportunities_open_followup_ref_idx)` |

Ningún `Seq Scan` sobre `opportunities`; la prueba falla si aparece uno o si no se usa el índice esperado.

## Roles de prueba (D-004-12, §8.0)

- **`crm_app_test`**: rol `nosuperuser nobypassrls nocreatedb nocreaterole`, con los permisos de `crm_poc_app` y una política RLS por tabla. Lo crean `test/app-test-role.ts` y la configuración global de integración. Esa configuración **aborta** si el rol tiene privilegios elevados, si es propietario de tablas o si tiene `DELETE` en `contacts`/`opportunities`/`activities`, `UPDATE`/`TRUNCATE` en `activities`, o `INSERT`/`DELETE` en `users`.
- **Como `crm_app_test`:** todas las pruebas de integración nuevas del dominio 004, `schema-contract`, `EXPLAIN` y `seed-demo.mjs`.
- **Como propietario, solo para infraestructura:** las filas de `users` (allowlist), la limpieza entre pruebas, `ANALYZE`, la prueba de migración, `purge-demo.mjs` y las pruebas de que el disparador frena al propietario.
- **E2E:** la aplicación usa `crm_poc_app` con sesión real de Supabase Auth local. Los datos con fechas pasadas se insertan como `crm_poc_app` mediante `E2E_APP_DB_URL`.
- **`supabase-app-role-check.mjs`:** como `crm_poc_app`, registra un seguimiento, fija la fecha, cierra y reabre dentro de una transacción revertida.

## Criterios

| Criterio | Evidencia | Estado |
|---|---|---|
| S004-AC-01 | `followups.int.test.ts`: una actividad manual, `last_followup_at` = `occurred_at` con microsegundos, y las actividades de sistema no lo cambian. E2E: llamada con fecha → una entrada con autor, texto y «Último seguimiento» | Cumplido |
| S004-AC-02 | Unitarias del formato; integración: fecha `≤ now()` de la transacción rechazada sin escribir, alta, cambio y quitar con `next_contact_changed`, y el mismo valor no escribe nada. E2E: fecha pasada con error junto al campo | Cumplido |
| S004-AC-03 | `followup-rules.int.test.ts`: ± 1 s y ± 1 µs, 336 h exactas, `created_at` sin seguimientos; `UTC`, `America/Mexico_City` y `America/New_York`; cambio de horario del 2026-11-01 (336 h; con `'14 days'` serían 337 h); reloj real de PostgreSQL; cerradas sin listas ni marcas. E2E de marcas con el reloj real | Cumplido |
| S004-AC-04 | Integración: cada lista = casos esperados, contadores = filas, marcas = pertenencia, filtro «Mis oportunidades» y «Sin asignar», paginación 50 + 50 + 20 en orden de urgencia. E2E: «Todos» por defecto, pestañas con `aria-current` y aviso de solapamiento | Cumplido |
| S004-AC-05 | Integración: cierre con motivo, `lost_at` y fecha borrada; reapertura con nota a `contactada`; dos ciclos conservan motivos y notas en el historial. E2E: errores sin motivo ni nota, desaparece del pipeline y de las cuatro listas, vuelve en «Sin programar». **Sin** la regla de compra atribuida (Sprint 008, `todo`) | Cumplido (AC-OPP-03 parcial) |
| S004-AC-06 | Integración: sobre `ganada`, las siete acciones de usuario se rechazan sin cambios; sobre `perdida`, solo `reopen` | Cumplido |
| S004-AC-07 | Integración secuencial y con `Promise.all` en las cuatro acciones nuevas. E2E con dos pestañas: conflicto visible y texto conservado | Cumplido |
| S004-AC-08 | Migración desde cero y desde `0002`; `CHECK` en SQL directo (`23514`); actividades manuales inmutables (`42501` para el rol, `23001` para el propietario) | Cumplido |
| S004-AC-09 | `EXPLAIN (ANALYZE)` con índices parciales (tabla de arriba) | Cumplido |
| S004-AC-10 | `ui.spec.ts`: `/app/seguimientos` y `?vista=abandonadas` → `307 /login` sin marcado; `requireUser()` en la página y en las cuatro acciones; E2E de autenticación sin modificar | Cumplido |
| S004-AC-11 | `supabase-app-role-check.mjs` (Sprint 004) + `sprint-003-app-grants-check.sql` tras `0003` + E2E como `crm_poc_app` | Cumplido |
| S004-AC-12 | axe en detalle (1440 y 375), Seguimientos (1440 y 375) y conflicto; sin desplazamiento horizontal en las cuatro listas, el detalle y el pipeline a 1440/1024/375; navegación con Seguimientos (`shell.spec.ts`) | Cumplido |
| S004-AC-13 | `demo-data.int.test.ts`: seed solo con `--confirm` y en loopback, idempotente, como `crm_app_test`, 4/4/3/4 en las listas; purga con ensayo, confirmación por recuentos, abortos y disparadores habilitados | Cumplido |
| S004-AC-14 | CI del pull request en `36df794` (run 41562096769): `app` (lint, typecheck, unitarias, integración, `db:check`, build y E2E sin sesión), `compose-smoke` con `pooler-smoke`, `auth-e2e (docker)` y `hygiene`: 4/4 en verde | Cumplido |
| S004-AC-15 | Búsqueda de patrones en el diff; `metadata` sin correos, teléfonos ni marcas `[syn]` (integración); sin cambios en `src/auth`, `src/proxy.ts` ni configuración externa | Cumplido |
| S004-AC-16 (B) | Merge `7a50fd4`, `0003` en Supabase alojado y despliegue `SERVICE_OR_DEPLOYMENT_ID_REDACTED` hechos (fase B, abajo); falta el recorrido funcional de responsable del proyecto en la URL | Pendiente (recorrido) |
| S004-AC-17 (B, D7 parcial) | Depende de la fase B y de P-01 y P-17 | Pendiente |
| S004-AC-18 (B, D11) | Depende de crear las oportunidades de control (§12.2, no autorizado) y de P-01 y P-17 | Pendiente |
| S004-AC-19 | Configuración de integración con comprobación de privilegios; E2E con `crm_poc_app` y `E2E_APP_DB_URL` | Cumplido |
| S004-AC-20 | `schema-contract` en verde; `modelo-datos.md` §3.2, §5 y §7 actualizados en este mismo PR | Cumplido |

## Limitaciones y decisiones menores

- **AC-OPP-03 parcial (D-004-3):** `hasAttributedPurchase()` devuelve `false` hasta el Sprint 008. La prueba está registrada como `it.todo`.
- **`next_contact_changed`** es una ampliación menor de la especificación §4 (D-004-5). Una actividad manual con fecha guarda `next_contact_from/to` en su `metadata`, sin actividad de sistema adicional.
- **Acciones sobre cerradas:** `updateTitle` y `assignOwner` también rechazan oportunidades cerradas (`kind: "closed"`), conforme a D-004-9 y AC-OPP-04. En el detalle de una cerrada no se muestran los formularios de etapa, responsable, edición, seguimiento ni cierre.
- **Validación de textos:** se recortan los espacios de los extremos y se conservan los saltos de línea interiores. El `CHECK` de PostgreSQL repite los límites (1–2000 y 1–500).

## Fase B — publicación (2026-11-03)

Cada paso con autorización individual de responsable del proyecto ([plan §10](../planning/sprints/sprint-004.md#10-fase-b--ejecutar-responsable-del-proyecto-con-autorización-individual-tras-el-merge)). Proyecto Supabase `supabase-project-placeholder` (PostgreSQL 17.11); servicio Render `SERVICE_OR_DEPLOYMENT_ID_REDACTED` (`mini-crm`). Sin datos de demo, purgas ni oportunidades de control en el entorno alojado. Las lecturas, con el MCP de solo lectura (`supabase_read_only_user`, `transaction_read_only = on`); las operaciones administrativas, con `postgres` por el pooler de sesión (5432, TLS 1.3), con la credencial en un archivo local fuera del repositorio que no se imprimió y que se **eliminó** al cerrar la fase.

### Merge

pull request como *merge commit* `7a50fd4` (2026-11-03 13:33:45 UTC, `--match-head-[referencia de commit omitida]`; conserva `352bd8c`, `36df794` y `87fd467`). CI de `main` sobre `7a50fd4`: `repository-guardrails` y `ci` (`app`, `compose-smoke`, `auth-e2e (docker)`) en verde.

### Base de datos (UTC)

| Paso | Resultado |
|---|---|
| Comprobación previa ([`sprint-004-precheck.sql`](../operations/sql/sprint-004-precheck.sql)) | **13/13 `ok`**: 3 migraciones (la última, hash completo de `0002`); `activity_type` con 3 valores; ningún objeto de `0003`; `activities_body_check` con la definición de `0002`; disparadores en `O`; 0 actividades manuales, 0 de sistema con texto, 0 `perdida`, 0 `ganada` (las seis restricciones `CHECK` de `0003` cubiertas); 0 bloqueos en espera. Inventario: 1 oportunidad `contactada`; 3 actividades `system` (`created`, `stage_changed`, `owner_changed`) |
| Validación local del SQL | Precheck y postcheck ejecutados antes contra el esquema real en PostgreSQL 17 desechable (`0000`–`0002` con el migrador, datos sintéticos con la forma del alojado): 13/13 y 9/9. Prueba negativa: con una `perdida`, una `ganada` y una actividad manual, el precheck marca d1/d3/d4 y `0003` falla en `activities_kind_type_check` sin dejar cambios |
| Respaldo (14:15–14:16) | `pg_dump -Fc` 17.11 completo, salida 0, log vacío; 393 975 bytes; SHA-256 `21c961c3c007c5cf60028886d5ef768b933d57784072c4c61f8655665ab21bcd`. `pg_restore --list`: 634 entradas, 45 `TABLE DATA` (incluidas `public.activities`, `public.opportunities` y `drizzle.__drizzle_migrations`). Se conserva fuera del repositorio, en el equipo de responsable del proyecto (`~/mini-crm-backups/`, permisos 600) |
| Preparación | Clon limpio de `7a50fd4` (sin worktree), `npm ci` con Node 24.22.1. Pendiente según el migrador: solo `0003` (las 3 registradas coinciden en hash y `when` con `0000`–`0002`). `statement_timeout = 2min` del rol; `lock_timeout = 0` |
| `0003` (14:47:29–14:47:34, ~5 s) | `npm run db:migrate`, **una sola ejecución** (script con marcador de un uso, sin reintentos), salida 0; solo los dos `NOTICE` habituales de Drizzle. Vigilante de bloqueos ([`sprint-004-lock-watchdog.sql`](../operations/sql/sprint-004-lock-watchdog.sql)) activo desde las 14:47:16: **0 cancelaciones**. Hash registrado: `638fafadd99e43760c36a81c5be55942e9703b20ecf7c522b33f1fb0268c231f` |
| Comprobación posterior ([`sprint-004-postcheck.sql`](../operations/sql/sprint-004-postcheck.sql)) | **9/9 `ok`**: 4 migraciones; 12 valores de `activity_type` en orden; 5 columnas con su tipo; los seis `CHECK` por nombre (`activities_body_check` sustituida); 2 índices parciales; disparadores en `O`; 0 filas previas con columnas nuevas no nulas; 1 oportunidad y 3 actividades (= inventario) |
| Permisos | `sprint-003-app-grants-check.sql` en transacción de solo lectura: `NOTICE: sprint-003 grants: OK` (salida 0) |
| Datos existentes | Huella fila a fila ([`sprint-004-row-digest.sql`](../operations/sql/sprint-004-row-digest.sql); textos como `md5`, instantes en epoch) del respaldo pre-`0003` restaurado en local = huella del alojado en `opportunities` (1), `activities` (3), `contacts` (1) y `contact_identifiers` (2). El contenedor local con la restauración se eliminó |

- **`lock_timeout`:** como en el 003, no llega al migrador a través de Supavisor; lo sustituye el vigilante en una segunda conexión administrativa, que cancela una sentencia del migrador que espere un bloqueo más de 5 s o dure más de 2 min.
- **Rollback de aplicación** (no hizo falta): volver a desplegar `SERVICE_OR_DEPLOYMENT_ID_REDACTED` (`c11df8e`). El código del 003 es compatible con el esquema de `0003`; sin restauración automática de la base (el respaldo solo se restaura con autorización aparte).

### Render

- Despliegue manual `SERVICE_OR_DEPLOYMENT_ID_REDACTED` de `7a50fd453938d76399b4aa51cfedf93041e17c08` (iniciado por responsable del proyecto desde el panel), 15:09:17–15:10:08, estado **live**; eventos `build_ended` y `deploy_ended` `succeeded`, sin `server_failed`. Autodeploy `no`. Despliegue anterior para rollback: `SERVICE_OR_DEPLOYMENT_ID_REDACTED` (`c11df8e`).
- GET públicos con [`scripts/http-check.sh`](../../scripts/http-check.sh) `render`:

| Ruta | Resultado |
|---|---|
| `/api/health` | 200 `{"status":"ok"}` |
| `/api/health/db` | 200 `{"status":"ok"}` |
| `/login` | 200 |
| `/app/seguimientos` | 307 → `/login` |

### Pendiente

- **S004-AC-16:** recorrido funcional de responsable del proyecto en la URL con datos `[syn]` (una vencida se demuestra fijando una fecha a 2–3 minutos).
- **S004-AC-17 / S004-AC-18:** dependen de P-01 y P-17 y, el 18, de crear las oportunidades de control desde la aplicación con aprobación expresa (§12.2).
