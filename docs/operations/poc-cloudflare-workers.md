# PoC — Cloudflare Workers como hosting principal (con Docker Compose como alternativa)

> **HISTÓRICO — NO-GO (2026-10-31).** Cloudflare Workers no es un destino activo. Entorno vigente: [Render Free + Supabase](render-evaluacion.md). No ejecutar comandos `wrangler` ni despliegues de este documento.

**Estado:** **cambio de autenticación aprobado el 2026-10-28** (DC-05 rev. 2): Google OAuth se sustituye por Supabase Auth con correo y contraseña y registro restringido a la allowlist ([auth-email-allowlist.md](../specs/auth-email-allowlist.md)). Puerta técnica 1a superada en local; implementación (fase 1b) pendiente de autorización. **Sin GO definitivo**: falta la prueba real en Cloudflare y en Docker. Fases 1b y 1c implementadas en local (§1, §3, §4); el §2 queda como registro histórico de la versión con Auth.js + Google. Plan y checkpoints: [poc/cloudflare-workers-auth.md](../planning/poc/cloudflare-workers-auth.md).
**Nada de este documento autoriza** crear recursos, aplicar migraciones externas, desplegar ni cambiar Vercel, Supabase, Google o Cloudflare.

## 1. Arquitectura resultante

| Capa | Docker (Node.js) | Cloudflare Workers |
|---|---|---|
| Compilación | `next build` (standalone, Dockerfile) | `opennextjs-cloudflare build` → `.open-next/` |
| Cliente PostgreSQL | `src/infra/node/db.ts`: un cliente por proceso con `DATABASE_URL` | `src/infra/cloudflare/db.ts`: un cliente por petición con `env.HYPERDRIVE.connectionString` |
| Selección | `src/db/client.ts` (`DB_CONNECTION_SOURCE`); el adaptador de Cloudflare se carga con `import()` solo en Workers | ← |
| Reglas de acceso | `src/auth/rules.ts` (puras) y `src/auth/app-user.ts` (allowlist y vinculación `auth_user_id`) | mismo código |
| Supabase Auth | `src/auth/supabase.ts` (cliente de servidor por petición, cookies `HttpOnly`/`Secure`/`Lax`) y `src/auth/actions.ts` (registro, login, recuperación, contraseña, logout) | mismo código |
| Renovación de sesión | `src/proxy.ts` (Next 16, solo renueva el token; no autoriza) | mismo código (OpenNext lo marca como experimental) |
| Autorización | `requireUser()` en cada página protegida: `getUser()` + fila activa vinculada | mismo código |

Frontera: `no-restricted-imports` en ESLint y `test/boundaries.test.ts` impiden importar `@opennextjs/cloudflare`, `cloudflare:*`, `wrangler` o `@cloudflare/*` fuera de `src/infra/cloudflare/`, y exigen que ese adaptador solo se alcance desde `src/db/client.ts`.

## 2. Vinculación de cuentas con Auth.js (PoC-3, histórico: sustituido por DC-05 rev. 2)

Comportamiento verificado en `@auth/core` 0.41.3 (`lib/actions/callback/index.js` y `handle-login.js`) y probado en `src/auth/sign-in.int.test.ts` con el **manejador real** y PostgreSQL:
- El callback `signIn` se ejecuta **antes** de `handleLoginOrRegister`, que vuelve a buscar la cuenta con `getUserByAccount`.
- Un usuario preaprovisionado (fila en `users` sin cuenta vinculada) produce `OAuthAccountNotLinked` («Another account already exists with the same e-mail address») si no se hace nada más.
- Una identidad desconocida llega a `createUser`; el adaptador configurado lo rechaza y `users` no cambia.
- Si hay una sesión abierta de otro usuario y la cuenta ya pertenece a alguien, Auth.js lanza `OAuthAccountNotLinked`; no hay apropiación cruzada.

| Opción | Cómo funciona | Riesgos |
|---|---|---|
| **A. `allowDangerousEmailAccountLinking`** | Auth.js vincula por correo cualquier cuenta Google sin sesión previa | Vincula por **correo**, no por `sub`: la protección frente a una cuenta recreada (mismo correo, otro `sub`) depende de que `signIn` la bloquee antes; guarda tokens del proveedor en `accounts`; amplía el efecto de cualquier error futuro en `signIn`. **Demostrado innecesario.** |
| **B. Vinculación explícita por `google_sub` en `signIn`** (implementada) | Tras validar `email_verified`, `hd`, allowlist y estado, una transacción fija `google_sub` solo si está vacío (`UPDATE … WHERE google_sub IS NULL`) y crea la fila de `accounts` sin tokens; después Auth.js resuelve la cuenta por `sub` | Depende de un detalle interno de Auth.js (orden `signIn` → `handleLoginOrRegister`), cubierto por pruebas que ejecutan el manejador real y fallarán si cambia. Las fechas de actualización de Auth.js (beta) requieren repetir esas pruebas. |
| C. Adaptador propio que oculte `getUserByEmail` | Forzaría el camino `createUser` | Rompe el flujo (el `createUser` bloqueado produce error de configuración) y duplica lógica del adaptador. Descartada. |

Pruebas de prevención de apropiación: mismo correo con otro `sub` → `sub_mismatch` y `users` sin cambios; `providerAccountId` distinto del `sub` del token → rechazo; dos primeros inicios concurrentes con `sub` distintos → solo uno vincula; cuenta de otro Workspace, Gmail, `hd` ausente o distinto del dominio del correo, `email_verified` falso → rechazo.

**Decisión:** opción B aprobada por responsable del proyecto (2026-10-28); `allowDangerousEmailAccountLinking` permanece desactivado.

### 2.1 Revisión de seguridad previa a la prueba real (2026-10-28)

| # | Comprobación | Resultado | Prueba (`src/auth/sign-in.int.test.ts`) |
|---|---|---|---|
| 1 | `onConflictDoNothing()` sobre `accounts` con una cuenta Google que ya pertenece a otro usuario | **Fallo encontrado y corregido.** Antes devolvía éxito para el usuario decidido mientras Auth.js abría la sesión del propietario de la fila. Ahora, tras el `INSERT`, se lee el propietario y, si no coincide, la transacción se revierte (`account_conflict`, sin vincular `google_sub`). Las violaciones de unicidad por carrera se convierten en denegación, nunca en éxito ni en error 500 | «is never reported as success…», «…users.google_sub and accounts disagree…» |
| 2 | Conflicto con concurrencia | Una misma cuenta Google contra dos direcciones preaprovisionadas, 10 rondas en paralelo: como máximo un usuario vinculado, la fila de `accounts` pertenece al ganador y el manejador real de Auth.js abre la sesión de ese usuario; el perdedor recibe `account_conflict`. El doble envío del mismo usuario es idempotente (antes se denegaba como `sub_mismatch`; corregido aceptando solo si el ganador vinculó el mismo `sub`) | «concurrent first sign-ins…», «…same user are idempotent» |
| 3 | `signIn` vincula pero el flujo OAuth falla antes de crear la sesión | El vínculo (`users.google_sub` + `accounts`) queda confirmado sin sesión. **Recuperación:** el usuario vuelve a iniciar sesión; la identidad se resuelve por `sub` (sin re-vincular) y Auth.js crea la sesión. Si faltara la fila de `accounts`, se reconstruye desde `users.google_sub`, nunca desde el correo. Otra identidad con el mismo correo recibe `sub_mismatch`. Corrección manual de un vínculo erróneo (solo administrador, con autorización): en una transacción, `delete from sessions where user_id = …`, `delete from accounts where user_id = …`, `update users set google_sub = null where id = …`; nunca reasignar `google_sub` a otro usuario | «a retry signs in the same user…», «a missing account row…», «another Google identity cannot take over…» |
| 4 | Cambio de correo dentro del Workspace | Un `sub` vinculado siempre resuelve a su usuario: al renombrarse a una dirección preaprovisionada para otra persona, a la de otro usuario vinculado o a cualquier otra, entra como sí mismo y no toca a los demás. Una dirección reciclada asignada a otra cuenta Google se rechaza (`sub_mismatch`) | sección «security review 4» |
| 5 | Pruebas existentes | Unitarias 44/44, integración 23/23 (tres ejecuciones), E2E de sesiones 11/11 en Docker y 11/11 en workerd | — |

Riesgo residual documentado: una entrada de la allowlist **aún no vinculada** pertenece a la primera cuenta Google del dominio de Workspace administrado por la organización que demuestre esa dirección. Mitigación operativa: dar de alta a cada persona justo antes de su primer acceso y comprobar el vínculo después.

## 3. Variables de entorno (sin valores)

| Variable | Docker | Workers | Notas |
|---|---|---|---|
| `DATABASE_URL` | Sí | No | Conexión directa o pooler |
| `DB_PREPARE`, `DB_POOL_MAX`, `DB_CONNECT_TIMEOUT_S` | Opcionales | Opcionales | Detrás de Hyperdrive `DB_PREPARE` debe ser `true` (el adaptador lo exige) |
| `DB_CONNECTION_SOURCE` | No | `hyperdrive` (en `wrangler.jsonc`) | Selecciona el adaptador |
| Binding `HYPERDRIVE` | — | `wrangler.jsonc` (id de la configuración) | El id no es secreto; la cadena de origen vive en Cloudflare |
| `SUPABASE_URL` | Sí | Sí (`wrangler secret put` o variable) | URL del proyecto de Supabase (o de GoTrue autoalojado) |
| `SUPABASE_PUBLISHABLE_KEY` | Sí | Sí | Pública por diseño; se gestiona igual que un secreto. La clave `service_role`/*secret* **no** se configura nunca |
| `APP_URL` | Sí (p. ej. `https://crm.example`) | `vars` de `wrangler.jsonc` | Origen público; destino de los enlaces de correo (`/auth/confirm`). No es secreto |
| `ALLOWLIST` | Solo para `npm run db:seed-allowlist` | Ídem (desde el equipo de responsable del proyecto) | `correo:rol` separados por comas; nunca en Git. En Supabase se usan `poc-a7-allowlist.sql` y `allowlist-add.sql` (DC-17) |

Los correos de alta y recuperación vuelven a `APP_URL/auth/confirm`: `APP_URL` es el origen público de la app (`vars` de `wrangler.jsonc` en Workers; variable de entorno en Docker), https salvo `localhost`, validado al usarse y nunca derivado de cabeceras; debe figurar en *Redirect URLs* de Supabase Auth. Las demás redirecciones son relativas. Las cookies son `Secure`, así que la app debe servirse por HTTPS (o en `http://localhost` para pruebas). Contraseña mínima: 12 caracteres (servidor y configuración de Supabase). Duración de sesión: la de Supabase Auth (R-15 pendiente, P-08).

## 4. Pruebas automatizadas (reproducibles)

| Comando | Qué demuestra |
|---|---|
| `npm test` | Reglas de acceso y vinculación (puras), frontera de dependencias, endpoints de salud |
| `TEST_DATABASE_URL=… npm run test:integration` | Vinculación `auth_user_id` contra PostgreSQL: actualización condicional, idempotencia, `link_conflict`, normalización, desactivación y carreras (10 rondas con dos usuarios de Auth; doble envío del mismo) |
| `./scripts/auth-e2e.sh docker` | Con el Supabase local (`supabase start`: Auth, Mailpit, PostgreSQL preparado como el proyecto real por `scripts/supabase-local-setup.mjs`) y la imagen Docker: hook de allowlist, registro con enlace y contraseña propia, cookies, contraseña corta, contraseña incorrecta, recuperación, logout con cookie reproducida, desactivación, alta inactiva, prerregistro por un tercero, usuario de Auth sin fila, renovación del token con varias pestañas, exposición, persistencia tras reiniciar la app |
| `./scripts/auth-e2e.sh workers` | El mismo spec en workerd local (`wrangler dev`) con Hyperdrive local como `crm_poc_app`, incluido el reinicio y 0 errores de E/S entre peticiones |
| `./scripts/compose-smoke.sh`, `./scripts/pooler-smoke.sh` | Pruebas existentes de Docker Compose, sin cambios de comportamiento |
| `npm run cf:build` + `wrangler deploy --dry-run` | Compilación para Workers y tamaño (6,7 MiB sin comprimir; 1,4 MiB gzip) sin publicar |
| `scripts/poc-verify-real.sh <url>` | Verificación HTTP de solo lectura de un despliegue (probada contra Docker local) |
| `scripts/cf-cpu-report.sh <inicio> <fin>` | CPU P50/P99, errores y `exceededResources` desde la API de analítica (requiere token; no se ha ejecutado) |

## 5. Matriz GO/NO-GO

| # | Criterio | Evidencia local (PR) | Resultado local | Evidencia real requerida | Resultado real |
|---|---|---|---|---|---|
| 1 | Next.js 16.4 compila para Workers con OpenNext | `npm run cf:build`, CI `auth-e2e (workers)` | **GO** (con `@opennextjs/cloudflare` ≥ 1.20.12) | — | — |
| 2 | Docker sigue compilando y pasando sus pruebas | `compose-smoke`, `pooler-smoke`, `auth-e2e (docker)` | **GO** | — | — |
| 3 | PostgreSQL vía Hyperdrive | workerd local con binding Hyperdrive local | **GO local** | Hyperdrive real (caché desactivada) → Supabase; `/api/health/db` 200 | **GO real** (A-13, A-15) |
| 4 | Registro y login reales con Supabase Auth (DC-05 rev. 2) | Puerta 1a en workerd local: registro con enlace de correo, contraseña propia, login (8/8 E2E) | **GO local** | Registro de la cuenta de prueba, confirmación por correo real y login en Workers **y** en Docker | **GO real en Workers por evidencia combinada** (decisión de responsable del proyecto, 2026-10-31): flujo real de recuperación → contraseña → `/app` → logout → login (A-16), login con contraseña incorrecta rechazado (observación manual), vínculo correcto (A-17) y E2E de registro 19/19 en workerd y Docker locales. **El alta inicial completa desde `/signup` no se ejecutó manualmente en el Worker alojado.** Docker: solo con el Supabase local; **P-18 diferido: no se declara portabilidad completa de Auth en Docker** |
| 5 | Rechazo de no autorizados | Hook *Before User Created*, prerregistro con contraseña ajena y usuario de Auth sin fila (puerta 1a) | **GO local** | Correo fuera de la allowlist sin usuario creado en `auth.users`; mensaje genérico; `public.users` sin cambios | **GO real.** *Observación manual* (responsable del proyecto, Worker real, 2026-10-31): registro con una dirección externa fuera de la allowlist → no llegó correo (texto del mensaje no registrado). *Comprobación SQL de solo lectura*, dos fuentes independientes: (a) ChatGPT, valores reportados por responsable del proyecto: `users = 1`, `auth_users = 1`, `auth_users_without_allowlist_row = 0`, `auth_users_unlinked = 0`, usuarios de Auth con la dirección rechazada = 0; (b) Claude por MCP (`supabase_read_only_user`, `transaction_read_only = on`, 2026-10-31): los mismos valores más `linked = 1`, `auth_users_confirmed = 1`, `anonymous_users = 0`; la dirección se comparó por `md5`, sin escribirla en la consulta |
| 6 | Sesiones persistentes y revocables | Puerta 1a: renovación del token por `proxy.ts` con varias pestañas, logout con cookie reproducida rechazada, desactivación inmediata | **GO local** | Lo mismo en Workers (confirma además la caché de Hyperdrive desactivada) | **Sin evidencia real:** A-18 no autorizado (2026-10-31; no se modifica la cuenta ni la base alojada). Solo evidencia local (E2E 19/19 en workerd y Docker) |
| 7 | Sin dependencias de Cloudflare en el dominio | ESLint + `test/boundaries.test.ts` | **GO** | — | — |
| 8 | Sin errores de E/S entre peticiones | Log de `wrangler dev` en el E2E: 0 «Cannot perform I/O on behalf of a different request» | **GO local** | Logs de Workers durante la prueba real | **Parcial:** `wrangler tail` (2026-10-31, [A-19](poc-a19-cpu-workers.md#3-mediciones)): 82 eventos de rutas públicas y de salud, 82 `ok`, 0 excepciones, 0 errores de E/S entre peticiones. Pendiente: logs con sesión (A-20) |
| 9 | CPU dentro del límite del plan (10 ms en Free) | No medible en local | — | CPU por petición en `/login`, `/api/auth/*`, `/app` (observabilidad o `wrangler tail`) y ausencia de errores 1102 | **NO-GO en Free; GO técnico previsto en Paid sin cambios de código** ([dictamen A-19](poc-a19-cpu-workers.md)): 82 muestras, mediana 13 ms y hasta 18 ms en páginas con el isolate caliente; 150–562 ms en la primera carga de cada ruta; 63 % > 10 ms; 0 interrumpidas. Paid: 30 s por petición; costo estimado de 5 USD/mes. Pendiente: `cf-cpu-report.sh` (agregados y `exceededResources`) y decisión de plan |
| 10 | Despliegue manual sin automáticos | Sin Workers Builds; scripts `cf:upload` / `cf:deploy` | Preparado | Despliegue autorizado con `opennextjs-cloudflare upload/deploy` | **GO real** (`22a4613` y `2bed45b`, manuales desde clon limpio) |

**Veredicto final (2026-10-31, decisión de responsable del proyecto): NO-GO de Cloudflare Workers Free para la arquitectura actual (Next.js 16 + OpenNext).** Única causa: el criterio 9. Con el límite de 10 ms de CPU por petición, las páginas cuestan 9–18 ms en caliente y 150–562 ms en la primera carga de cada ruta ([dictamen A-19](poc-a19-cpu-workers.md)). Workers Paid lo resolvería sin cambios de código, pero queda **descartado por el presupuesto de 0 MXN**. Lo que sí funcionó en el Worker real no se invalida: Hyperdrive → Supabase (3), registro y login por evidencia combinada (4), rechazo de no autorizados (5), despliegue manual (10), 0 excepciones y 0 errores de E/S entre peticiones en 82 eventos (8, parcial). Por decisión de responsable del proyecto no se ejecutan A-18 ni A-20 en el entorno alojado ni se optimiza OpenNext. Se conservan Supabase (PostgreSQL y Auth) y la imagen Docker. Siguiente paso: [investigación de hosting gratuito](investigacion-hosting-gratuito.md). El Worker, Hyperdrive y el rol `crm_poc_app` siguen existiendo; su retirada es A-24 y la decide responsable del proyecto.

## 6. Runbook de la prueba real (orden de autorización)

**Responsable:** **S** = responsable del proyecto (consola web o su propia terminal; es quien maneja secretos y cuentas). **C** = Claude con las herramientas de esta sesión (sin secretos: código, build local, commits en la rama de la PoC, verificaciones HTTP de solo lectura, análisis de salidas pegadas).
Los comandos con secretos (cadenas de conexión, token, `wrangler secret put`) se ejecutan **en una terminal propia de responsable del proyecto, no con `!` en la sesión**, para que no queden en la transcripción. Cada paso `A-n` necesita una autorización explícita; ninguno toca producción, n8n ni Crisp.

### Fase 0 — Preparación (sin acciones externas)
| Paso | Acción | Quién |
|---|---|---|
| A-0 | Aprobar este runbook, la revisión de seguridad (§2.1) y el SHA de la PoC que se desplegará | S |

### Fase 1 — Cloudflare: cuenta (se necesita antes de Google, por la URL de callback)
| Paso | Acción | Quién |
|---|---|---|
| A-1 | Crear o elegir la cuenta de Cloudflare (Workers Free); aceptar términos el responsable que corresponda; registrar el subdominio `workers.dev`. Comunicar el **Account ID** y el subdominio (no son secretos) | S |
| A-2 | Crear un **API token** de cuenta, caducidad ≤ 7 días, con: *Workers Scripts: Edit*, *Hyperdrive: Edit*, *Account Settings: Read*, *Account Analytics: Read*. Guardarlo fuera del repositorio (gestor de contraseñas o archivo `600` fuera del repo). No conectar el repositorio a Workers Builds | S |

### Fase 2 — Supabase (`mini-crm-dev`, evaluación)
| Paso | Acción | Quién |
|---|---|---|
| A-3 | Confirmar que el proyecto es de evaluación y no contiene datos de clientes | S |
| A-4 | Aplicar la migración desde un clon limpio del SHA aprobado, con la conexión de **sesión** del rol propietario (pooler 5432 o directa): `DATABASE_URL='…' npm run db:migrate` → «migrations: up to date» | S (C prepara el clon y el comando) |
| A-5 | **Endurecimiento Supabase (no portable, fuera de la migración):** las tablas de `public` quedan expuestas a la Data API. En el SQL editor: `alter table public.users enable row level security; alter table public.accounts enable row level security; alter table public.sessions enable row level security; revoke all on public.users, public.accounts, public.sessions from anon, authenticated;` y comprobar en *Database → Advisors* que no quedan avisos sobre estas tablas | S (C entrega el SQL) |
| A-6 | Crear el rol de la aplicación (D-001-5) con contraseña generada por S: `create role crm_poc_app login password '…'; grant usage on schema public to crm_poc_app; grant select, insert, update, delete on public.users, public.accounts, public.sessions to crm_poc_app;` (sin DDL ni otros esquemas; RLS no aplica a este rol al no ser `anon`/`authenticated`, por verificar con una consulta de prueba) | S |
| A-7 | Cargar la allowlist con **una** cuenta interna de prueba del dominio de Workspace administrado por la organización (rol `admin`, activa, `google_sub` vacío): `psql` como `postgres` con [`sql/poc-a7-allowlist.sql`](sql/poc-a7-allowlist.sql) y la dirección como variable `-v email=…` (no queda en el historial del SQL editor); comprobación con [`sql/poc-a7-check.sql`](sql/poc-a7-check.sql), sin direcciones; rollback con [`sql/poc-a7-rollback.sql`](sql/poc-a7-rollback.sql). Alternativa equivalente: `npm run db:seed-allowlist` | S |

### Fase 2b — Supabase: migración 0001 y hook de allowlist (DC-05 rev. 2)
| Paso | Acción | Quién |
|---|---|---|
| A-7b | Precheck [`sql/poc-a7b-precheck.sql`](sql/poc-a7b-precheck.sql) (`migrations_recorded = 1`, `linked_google_sub = 0`). Migración `drizzle/0001_supabase_auth.sql` como `postgres` desde un clon limpio del SHA aprobado (`npm run db:migrate`, como en A-4): elimina `accounts` y `sessions`, renombra `google_sub` a `auth_user_id` (`uuid`) y su restricción `UNIQUE`. Postcheck [`sql/poc-a7b-postcheck.sql`](sql/poc-a7b-postcheck.sql): `migrations_recorded = 2`; solo `users` en `public`; `crm_poc_app` conserva `SELECT` y `UPDATE (auth_user_id, active)` y la política `crm_app_users`; la fila de A-7 sigue con `auth_user_id` nulo. El migrador aplica 0001 en una sola transacción: si falla, no queda ningún cambio (probado con un `google_sub` no convertible). Reversión, solo con autorización y antes de A-7c y de cualquier registro: [`sql/poc-a7b-rollback.sql`](sql/poc-a7b-rollback.sql) con `psql` como `postgres`; aborta sin cambios si existe la función del hook o hay filas vinculadas, recrea `accounts` y `sessions` con los permisos de A-6 y la RLS de A-5b y vuelve a dejar 0001 pendiente; después el precheck debe repetir sus valores. Probado en local (2026-10-28, PostgreSQL 17 con los roles de la Data API simulados): A-4 + A-6 + A-5b + A-7 → 0001 → reversión → `pg_dump -s` idéntico al de antes, incluidos permisos y políticas → 0001 de nuevo con el mismo postcheck | S (C prepara precheck/postcheck/reversión). **Hecho 2026-10-28** ([registro](poc-a4-supabase.md#64-registro-de-ejecución-evidencia-sin-secretos)) |
| A-7c | Hook [`sql/poc-auth-hook.sql`](sql/poc-auth-hook.sql) como `postgres` (SQL editor): función `public.crm_before_user_created`, `EXECUTE` solo para `supabase_auth_admin`, `SELECT (email, active)` y política de lectura para ese rol. Postcheck [`sql/poc-auth-hook-postcheck.sql`](sql/poc-auth-hook-postcheck.sql): `anon`, `authenticated`, `service_role` y `crm_poc_app` sin `EXECUTE`; la Data API devuelve *permission denied* para la RPC y para `users` | S (C revisa) |

### Fase 3 — Supabase Auth (sustituye a Google Cloud; A-8 a A-10 originales anulados)
| Paso | Acción | Quién |
|---|---|---|
| A-8′ | Configuración de Auth en el panel: registro por correo activado, confirmación de correo **activada**, anónimos desactivados, contraseña mínima de 12; *Secure email change* activado, *manual linking* desactivado, sin proveedores externos ni MFA (H-6); *Site URL* `https://worker.example.test`; *Redirect URLs* `https://worker.example.test/auth/confirm` exacta (coincide con `APP_URL` de `wrangler.jsonc`) y `http://localhost:3000/auth/confirm`; plantillas **predeterminadas** sin editar (editarlas exige SMTP propio; [evidencia](poc-a8-default-email-pkce.md)); hook *Before User Created* → `crm_before_user_created` | S (C entrega los valores) |
| A-9′ | Correo de la PoC: SMTP por defecto de Supabase, que solo entrega a miembros del equipo de la organización y a 2 correos por hora. Comprobar que la cuenta de prueba es miembro del equipo. SMTP propio solo para el MVP (P-17) | S |
| A-10′ | Cuentas de prueba: la de A-7 (autorizada, miembro del equipo) y una dirección fuera de la allowlist para el rechazo (no recibe correo: se rechaza antes de crear el usuario) | S |

### Fase 4 — Cloudflare: Hyperdrive, secretos y despliegue
| Paso | Acción | Quién |
|---|---|---|
| A-11a | Precheck (solo lectura), antes de crear Hyperdrive: el rol de A-6 entra por el pooler en **modo sesión** (IPv4, el mismo camino que A-4). `psql "postgresql://crm_poc_app.<ref>@aws-<n>-us-east-2.db.example.test:5432/postgres?sslmode=require" -c "select current_user, count(*) from public.users"` → `crm_poc_app` y `1`. Sin contraseña en la URL: `psql` la pide. No depende de A-7b | S |
| A-11 | Crear Hyperdrive **sin caché** con esa misma conexión. Opción preferida, sin contraseña en la terminal: panel de Cloudflare → *Hyperdrive* → *Create configuration*, nombre `crm-poc`, host `aws-<n>-us-east-2.db.example.test`, puerto 5432, base `postgres`, usuario `crm_poc_app.<ref>`, *caching* desactivado. Alternativa: `read -rs PGPW` y `npx wrangler hyperdrive create crm-poc --origin-host=… --origin-port=5432 --database=postgres --origin-user=crm_poc_app.<ref> --origin-password="$PGPW" --caching-disabled`, y después `unset PGPW`. La conexión directa (`db.<ref>.supabase.co`, solo IPv6) no se usa. Antes de crearlo, comprobar en la página de precios de Cloudflare que Hyperdrive está incluido en Workers Free (Workers Paid requiere otra autorización). Comunicar el **id** (no es secreto) | S |
| A-12 | Escribir el id en `wrangler.jsonc`, commit en la rama de la PoC y CI en verde | C |
| A-13 | Confirmar la caché desactivada: `npx wrangler hyperdrive get <id>` (pegar solo la línea de *caching*) | S → C revisa |
| A-14 | Despliegue manual desde un clon limpio del SHA aprobado con el cambio A-8′ (plantilla predeterminada + PKCE + `APP_URL`) y CI en verde; f17f307 (A-12) ya no sirve porque espera plantillas personalizadas: `npm ci && npm run cf:deploy`. Después, configuración: `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` (`npx wrangler secret put`, aunque la clave *publishable* es pública por diseño). La clave `service_role` no se configura nunca. (Revisión DC-05 rev. 2: `AUTH_SECRET` y `AUTH_GOOGLE_*` ya no existen.) Entre el despliegue y los secretos `/login` falla sin exponer datos | S |

### Fase 5 — Verificación en Workers (registrar la hora UTC de inicio y fin)
| Paso | Acción | Quién |
|---|---|---|
| A-15 | `scripts/poc-verify-real.sh https://mini-crm.<subdominio>.workers.dev` (cabeceras, salud, `/api/health/db` por Hyperdrive, `/app` sin sesión; el caso del callback falsificado se sustituye por login con contraseña incorrecta, a adaptar en la fase 1b) | C |
| A-16 | Registro en `/signup` con la cuenta autorizada → correo → enlace → `/set-password` → `/app` muestra «Sesión iniciada»; login con contraseña incorrecta → error genérico; registro de la dirección no incluida → mismo mensaje genérico y sin correo; recargar `/app` varias veces | S (navegador) |
| A-17 | Consultas de comprobación en el SQL editor (solo recuentos, sin correos): [`sql/poc-a17-check.sql`](sql/poc-a17-check.sql), o bien `select count(*) from public.users; select count(*) filter (where auth_user_id is not null) from public.users; select count(*), count(*) filter (where email_confirmed_at is not null) from auth.users;` → 1 fila, 1 vinculada, 1 usuario de Auth confirmado; ningún usuario de Auth por la dirección rechazada | S (C entrega y revisa) |
| A-18 | Revocación inmediata: con la sesión abierta, `update public.users set active = false where auth_user_id is not null;` → la siguiente carga de `/app` redirige a `/login`; volver a `active = true`. Después, logout → la sesión desaparece de `auth.sessions` y la cookie anterior ya no abre `/app` | S (C revisa) |
| A-19 | CPU y errores: `CLOUDFLARE_ACCOUNT_ID=… CLOUDFLARE_API_TOKEN=… scripts/cf-cpu-report.sh <inicio> <fin>` y gráfico «CPU Time per execution» del panel; pegar la tabla (sin secretos). Criterio: `exceededResources` = 0 y sin errores 1102; P99 de CPU registrado frente al límite de 10 ms | S → C analiza |
| A-20 | Logs del Worker durante la prueba: ninguna excepción «Cannot perform I/O on behalf of a different request» | S (panel) → C revisa |

### Fase 6 — Docker equivalente (despliegue alternativo, base local)
| Paso | Acción | Quién |
|---|---|---|
| A-21 | **Fase 1 (provisional, no cuenta como portabilidad):** Docker contra el mismo Supabase Auth con `SUPABASE_URL`/`SUPABASE_PUBLISHABLE_KEY`. **Fase 2 (P-18):** GoTrue autoalojado (`supabase/auth`) y Mailpit en Compose sobre el PostgreSQL local. Original: en un clon limpio, `.env` local (no versionado) con `AUTH_URL=http://localhost:3000`, un `AUTH_SECRET` **distinto** y el cliente OAuth de A-9; `docker compose up --build -d --wait app`, `docker compose --profile tools run --rm migrate` y la allowlist en la base **local** (`DATABASE_URL` del Postgres de Compose publicado solo en loopback, o `docker compose exec`) | S (C prepara comandos sin secretos) |
| A-22 | `scripts/poc-verify-real.sh http://localhost:3000`; repetir A-16 a A-18 en Docker | C + S |

**Registro Docker sin base alojada (2026-10-31, Claude, SHA `7449e9f`, Node 24, Docker 28.3.2, Supabase CLI 2.120.0 local; ningún acceso a `supabase-project-placeholder`):**
- `./scripts/auth-e2e.sh docker`: **PASS**, 18/18 en la fase principal (incluidos rechazo fuera de la allowlist, contraseña incorrecta, recuperación, logout con cookie reproducida, desactivación inmediata y `flow_state_expired` → enlace nuevo) y 1/1 tras reiniciar el contenedor (5 min 05 s).
- `./scripts/compose-smoke.sh`: **PASS** (salud, migraciones, base congelada/eliminada/recuperada, persistencia). `./scripts/pooler-smoke.sh`: **PASS** (`pool_mode = transaction`, 5 × 200).
- `scripts/poc-verify-real.sh http://localhost:3000` contra la imagen Docker con el Supabase local: **12/12 PASS** (parte HTTP de A-22).
- Alcance: Auth es el GoTrue del stack local de Supabase CLI, no un servicio de `compose.yaml`; **no demuestra P-18** (A-21 fase 2). La fase 1 de A-21 (Docker contra el Supabase Auth alojado) no se ha ejecutado: crearía sesiones en el proyecto alojado.

### Fase 7 — Cierre
| Paso | Acción | Quién |
|---|---|---|
| A-23 | Registrar la evidencia (sin secretos ni correos) en este documento y en el PR; actualizar la matriz GO/NO-GO | C |
| A-24 | Decidir: conservar o eliminar el Worker, desactivar `workers.dev`, eliminar Hyperdrive, eliminar el rol `crm_poc_app` y los datos de prueba, **revocar el token** | S |

### Fase 8 — Altas escalonadas (DC-17, después del GO)
| Paso | Acción | Quién |
|---|---|---|
| B-1 | Etapa 2 (segundo `admin`) y etapa 3 (tres `user`, una a una): avisar a la persona, cargar **solo su** dirección con [`sql/allowlist-add.sql`](sql/allowlist-add.sql) desde psql y pedirle que se registre de inmediato | S (autorización por alta) |
| B-2 | Tras cada registro, [`sql/poc-a7-check.sql`](sql/poc-a7-check.sql): `linked` aumenta en 1, `auth_users_without_allowlist_row = 0`. Si hay un usuario de Auth que el dueño no creó o una confirmación no pedida: borrar ese usuario en Supabase Auth y repetir (auth §2.2) | S → C revisa |

**GO definitivo** solo si: registro y login reales en Workers y en Docker (con GoTrue autoalojado para declarar portabilidad), rechazo sin cambios en `users`, `/api/health/db` 200 por Hyperdrive, revocación inmediata en ambos, `exceededResources` = 0 con CPU medida y sin errores de E/S entre peticiones. Si la CPU excede el límite de Free, se repite la medición con Workers Paid antes de decidir.

## 7. Riesgos abiertos

- **CPU de 10 ms (Free):** solo medible en real. Alternativa: Workers Paid.
- **Hyperdrive ↔ Supabase (IPv6 de la conexión directa):** por verificar en el punto 11.
- **Auth.js 5 en beta:** versiones exactas; las pruebas de integración con el manejador real detectan cambios de comportamiento.
- **OpenNext:** la versión mínima compatible con Next 16.4 (1.20.12) tenía 12 días al incorporarse (excepción a la regla de antigüedad). `headers()` no se aplica a los assets estáticos; las páginas HTML sí reciben `X-Robots-Tag`.
- **`trustHost: true`:** correcto detrás de Cloudflare o de un proxy inverso controlado; en Docker se fija `AUTH_URL`.
- **ADR-001:** prevé Vercel + Supabase; adoptar Workers requiere actualizarlo con aprobación.
