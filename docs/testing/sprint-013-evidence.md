# Evidencia — Sprint 013 (Demo final y portabilidad)

Plan: [sprint-013](../planning/sprints/sprint-013.md) (decisiones D-1…D-7 aprobadas el 2026-11-10). Datos sintéticos
únicamente (`[syn]`, `@example.test`). Sin migraciones de esquema ni operaciones en Render, Supabase o n8n.

## Fase 1 — Compose endurecido (T-2) y respaldo/restauración (T-4), 2026-11-10

Rama `feature/013-compose-respaldo`. Sin cambios de esquema ni de código de la app.

| Prueba (local, macOS + Docker Desktop) | Resultado |
|---|---|
| `scripts/compose-smoke.sh` ampliado | **PASS**. Ver el detalle bajo la tabla |
| `scripts/pooler-smoke.sh` (pgbouncer ahora con `crm_app`) | PASS: `/api/health/db` 200 ×5, `pool_mode = transaction` |
| `npm run lint` / `npm test` | 0 errores (aviso previo) / 241 OK |

**Detalle de `compose-smoke.sh`:**
- **Roles:** `crm_owner` es el dueño de la base y de todas las tablas de `public` y `drizzle`. `crm_app` no tiene
  atributos elevados y lee todas las tablas de `public`.
- **Lo que `crm_app` puede hacer:** escribe en `contacts`.
- **Lo que `crm_app` tiene denegado:**
  - `TRUNCATE`, `DELETE` y `UPDATE` de `activities`, y `DISABLE TRIGGER activities_immutable`;
  - `DELETE` de `contacts`;
  - `UPDATE users.role`;
  - `CREATE TABLE` en `public` y `DROP TABLE`.
- **Reinicio y puerto:** `db` y `app` con `restart: unless-stopped`; app publicada solo en `127.0.0.1`; responde tras
  `docker compose restart app`.
- **Lo que ya cubría:** migraciones (también desde otro directorio), salud y persistencia.
- **Respaldo:** 45 882 bytes, SHA-256 y `pg_restore --list` con 11 tablas de datos, permisos `600`. Esto solo muestra que el archivo se escribió y que su índice se lee; la evidencia de que se recupera es la restauración siguiente.
- **Restauración en otro proyecto Compose con volumen nuevo:**
  - SHA-256 OK, destino vacío y `pg_restore` en una transacción.
  - **Huella idéntica en las 11 tablas**, incluidas `drizzle.__drizzle_migrations` y los datos de la prueba de
    persistencia.
  - `crm_app` lee los datos restaurados y los disparadores de `activities` siguen activos.
  - La app sobre la base restaurada responde `/api/health/db` 200.
- **Rechazos:** una segunda restauración sobre la base con datos se rechaza, y un archivo alterado se rechaza por
  SHA-256.

Hallazgos durante la implementación:
- **Docker Desktop (macOS)** no comparte `/Applications` con su VM, así que el bind mount de `docker/db/init` fallaba.
  El script se incorpora a una imagen mínima (`docker/db/Dockerfile`: `postgres:17-alpine` + `COPY`). Así tampoco
  depende de la ruta del checkout en el servidor.
- **`has_table_privilege` sobre `pg_tables`:** PostgreSQL puede evaluar la función antes que el filtro de esquema. La
  comprobación usa el OID de `pg_class`.

### Ajustes tras la revisión del pull request (2026-11-10)
Dentro del alcance de la fase 1, sin funcionalidades nuevas:

1. **`pg_restore --list` no es una restauración.** Solo lee el índice del archivo. Lo precisan los comentarios de
   `backup.sh` y `restore.sh`, el runbook (§4, §5 y la tabla de riesgos) y el plan (§3 y §8). La evidencia definitiva
   es restaurar en una instancia independiente y comparar las huellas.
2. **Sin contraseñas de desarrollo en un servidor:**
   - `compose.yaml` ya no tiene valores por defecto para las tres contraseñas (`${VAR:?}`), y `.env.example` las deja
     vacías.
   - La imagen de la base arranca con `docker/db/check-env.sh`, que se niega antes de `initdb` y en cada arranque si
     una contraseña tiene menos de 16 caracteres, parece un marcador de posición o coincide con otra. No imprime los
     valores.
   - `compose-smoke.sh`, `pooler-smoke.sh` y `auth-e2e.sh` generan contraseñas desechables en cada ejecución.
   - Se valida en el arranque y no solo en el script de roles: un fallo del script de inicialización deja el volumen a
     medio inicializar, y el siguiente arranque lo daría por bueno.
3. **Límites del SHA-256 y de la restauración transaccional** (runbook §5.1):
   - el SHA-256 detecta corrupción accidental, no autenticidad;
   - la transacción es atómica solo dentro de esta base;
   - quedan fuera los roles y los secretos;
   - el respaldo recupera el estado del momento en que se hizo;
   - mantiene bloqueos durante toda la restauración;
   - el destino necesita la misma versión o una posterior.
4. **Roles y dependencias, incluido Auth:**
   - `restore.sh` comprueba antes de tocar nada que existan en el destino todos los roles que el archivo referencia
     (dueños, grants, privilegios por defecto y políticas).
   - El runbook (§5.2) fija lo que la fase 2 debe cumplir para recuperar `auth`: el rol `supabase_auth_admin`, el orden
     de arranque, el conflicto del esquema `auth` vacío, el hook, las extensiones, `GOTRUE_JWT_SECRET` y la evidencia.

Pruebas de los ajustes (local):

| Prueba | Resultado |
|---|---|
| `compose-smoke.sh` | **PASS**: los anteriores, más los de la tabla siguiente |
| `pooler-smoke.sh` | PASS |
| `npm run lint` / `npm test` | 0 errores / 241 OK |

Nuevas comprobaciones de `compose-smoke.sh`:

| Comprobación | Resultado |
|---|---|
| Compose sin contraseñas (`--env-file /dev/null`) | Rechazado |
| Imagen de la base con una contraseña corta, con un marcador de posición o con dos iguales | Las tres se niegan a arrancar, sin imprimir valores |
| Comprobación de roles en `restore.sh` | Lista `crm_app` y `crm_owner` |
| Destino sin `crm_app` | Rechazado antes de restaurar nada (`public` sigue vacío) |

El archivo del smoke también referencia `postgres`, por su tabla de prueba `smoke_persistence`, creada como
superusuario. Un volcado de la app migrada solo referencia `crm_owner` y `crm_app`; se comprobó con
`pg_restore --schema-only`.

## Fase 1 — prueba de compatibilidad de GoTrue (D-1), 2026-11-10

Entorno desechable en el directorio temporal del agente: nada se versiona ni queda en ejecución.
- PostgreSQL `postgres:17-alpine` **vanilla**, sin la imagen de Supabase.
- GoTrue `v2.197.0`, la misma versión que usa la CLI de Supabase en los E2E. Existe en Docker Hub como
  `supabase/gotrue:v2.197.0`, para amd64 y arm64.
- Mailpit y Caddy `2.10.2-alpine` como proxy `/auth/v1/*` → GoTrue.
- Roles creados como en la fase 1: `crm_owner` es el dueño de la base y `supabase_auth_admin` el dueño del esquema
  `auth`.

| Comprobación | Resultado |
|---|---|
| Migraciones del CRM (`scripts/migrate.mjs`) como `crm_owner`, no como superusuario | OK, las 7 |
| Migraciones propias de GoTrue sobre el esquema `auth` vacío creado por nosotros | **OK, 75 migraciones en 0,43 s, sin errores**. Solo avisos de obsolescencia de `GOTRUE_JWT_DEFAULT_GROUP_NAME`/`ADMIN_GROUP_NAME`, que se omitirán |
| Hook `before_user_created` → `public.crm_before_user_created` (versión portable de `poc-auth-hook.sql`: sin `anon`/`authenticated`/`service_role`) | Correo fuera de la allowlist → **403 «Signup not allowed»**; correo en la allowlist → 200 |
| Correo de confirmación (Mailpit) y verificación del enlace | OK: 303 hacia `site_url` con sesión |
| Login con contraseña (`/token?grant_type=password`) | 200 |
| JWT | HS256 firmado con `GOTRUE_JWT_SECRET` (firma verificada), `aud` y `role` = `authenticated` |
| Cliente real de la app (`@supabase/supabase-js` del repositorio) contra `http://proxy/auth/v1` con una clave anónima HS256 generada con el mismo secreto | `signUp` fuera de la allowlist 403; `signInWithPassword`, `getUser`, `getClaims`, `signOut({scope:"others"})`, `signOut` y `resetPasswordForEmail`: **todos OK** |

**Conclusión: no hay incompatibilidades importantes.** Se continúa con T-3 (fase 2) sin ampliar la arquitectura
prevista. Dependencias adicionales identificadas:
1. **Proxy inverso (Caddy).** `supabase-js` llama a `${SUPABASE_URL}/auth/v1/*` y GoTrue sirve en la raíz, así que hace
   falta quitar el prefijo. Caddy también aporta el TLS que exigen las cookies `Secure`. Es el único servicio público.
2. **Inicialización de la base.** Rol `supabase_auth_admin` (login, `createrole`) y esquema `auth` de su propiedad,
   creados en el primer arranque. Más el hook portable con `grant select (email, active) on public.users`, aplicado por
   `crm_owner` después de las migraciones.
3. **Clave pública del servidor.** Un JWT HS256 `{role: "anon"}` firmado con el `GOTRUE_JWT_SECRET` de cada servidor,
   generado por un script; nunca versionado.
4. **Correo.** Mailpit para pruebas; en un servidor real, SMTP externo por variables. Es la única dependencia externa
   que permanece (D-3, P-17).
5. **Variables de GoTrue:**
   - `API_EXTERNAL_URL` = origen público + `/auth/v1`; los enlaces de los correos la usan.
   - `GOTRUE_SITE_URL` y `GOTRUE_URI_ALLOW_LIST` = `APP_URL/auth/confirm`.
   - Contraseña mínima de 12 caracteres y confirmación de correo, como en Supabase.

**Pendiente en T-3:**
- E2E con la app (flujo PKCE de `/auth/confirm`, registro → `/set-password`, revocación) contra este Compose.
- Restaurar `auth.users` y comprobar el login con una cuenta restaurada (T-4/T-6).

**Estimación restante de T-3:** 3–4 h; antes 3,5–5 h, y la prueba quitó la incertidumbre de compatibilidad.

## T-6 — Instalación en VM Linux limpia (2026-11-11)

**Entorno:**
- Dos VM nuevas creadas con [Lima](https://lima-vm.io) 2.3.0 en el Mac de responsable del proyecto (Apple Silicon, `vz`): `crm-vm` y
  `crm-vm2`.
- Cada una: Ubuntu 24.04.5 LTS (kernel 6.8, arm64), 2 vCPU, 2 GiB de RAM y 20 GiB de disco.
- **Sin carpetas compartidas con el Mac** (`--mount-none`) y sin Docker preinstalado.
- **Código:** paquete `git archive` de `main` @ `34abf09`, porque el repositorio es privado y no se metió ningún token
  en las VM.
- **Datos:** solo sintéticos, de `commerce-webhook-check.mjs`. Ningún secreto salió de las VM: los generó `openssl`
  dentro de cada una, y nada se imprimió.
- Sin Supabase, Render ni n8n: la app no tenía `SUPABASE_URL` (ver «Límite» abajo).

Guiones ejecutados: los pasos de [servidor-docker.md](../operations/servidor-docker.md) §3–§7. Resultados:

| # | Paso | Resultado esperado | Resultado |
|---|---|---|---|
| 1 | Docker de Ubuntu (`docker.io`, `docker-compose-v2`, `docker-buildx`) | Instalado, servicio habilitado | Docker 29.1.3, Compose 2.40.3, buildx 0.30.1; `docker` *enabled* |
| 2 | `.env` desde `.env.example`, contraseñas y tokens generados | `600`, 6 secretos | `600`, 6/6 |
| 3 | `up db` → `migrate` → `up --build app` | `/api/health` y `/api/health/db` 200 | 200 y 200 en **200 s** (incluido el build); `migrate` como `crm_owner` + grants; app en `127.0.0.1:3000`, base sin puerto publicado |
| 4 | Flujo crítico (`commerce-webhook-check.mjs`) | 12/12 | **12/12 OK**. Ver el detalle bajo la tabla |
| 5 | `docker compose restart app` | Vuelve sola | `/api/health/db` 200 |
| 6 | `docker compose down` (**sin `-v`**) y `up` | Mismos datos | Huella idéntica en las 10 tablas; volumen `db-data` conservado |
| 7 | **Reinicio del servidor** (apagado y arranque de la VM), sin ejecutar ningún comando de Docker después | `db` y `app` vuelven solos con los mismos datos | Arranque 10:52:37; `/api/health/db` 200 al primer intento; ambos *healthy*; huella idéntica |
| 8 | Consumo en reposo tras el reinicio | Cabe en 2 GiB | App 110 MiB, PostgreSQL 52 MiB, sistema ~413 MiB usados de 1958 MiB |
| 9 | `backup.sh` | Archivo `600` en directorio `700`, SHA-256 | 46 702 bytes, 10 tablas con datos, `600`/`700` |
| 10 | Actualización a `r2` (respaldo, `migrate`, imagen nueva) y rollback a `r1` sin build | App en `r2` y después en `r1`, datos intactos | `mini-crm:r2-…` → `r1-…`, `/api/health/db` 200 en ambas, huella idéntica |
| 11 | **Restauración en la VM2** (independiente: otro `.env` con otras contraseñas, volumen nuevo, solo `db`) | Huella igual a la del origen | SHA-256 OK, destino vacío, roles `crm_app` y `crm_owner` presentes, una transacción. **Huella idéntica en las 10 tablas** respecto de la tomada en la VM1 al respaldar |
| 12 | App sobre la base restaurada y flujo crítico de nuevo | 200 y 12/12 | `/api/health/db` 200; **12/12 OK** con las contraseñas de la VM2 (los grants y la propiedad viajaron en el volcado) |
| 13 | Actualización con la secuencia corregida del runbook (`build`, `migrate`, `up --no-build`) y rollback | La base no se recrea | El contenedor `db` se conserva (mismo ID); app `r3` → `r1`; huella idéntica |
| 14 | Instalación con la secuencia corregida (§3.4) en un proyecto desechable | Sin intentos de descarga de la imagen local; 200 | Sin avisos; `/api/health` y `/api/health/db` 200; el proyecto desechable se eliminó con su volumen vacío de prueba |

El paso 4 en detalle:
- **Alta:** `processed`, y su repetición `duplicate` con los mismos IDs.
- **Compra anterior a cualquier oportunidad:** `none`.
- **Conversación de Crisp:** crea la oportunidad.
- **Venta:** `pending_review`, después `won` sobre esa oportunidad; 4 confirmaciones en paralelo dan `duplicate` sin
  degradar el estado.
- **Errores:** 400 sin moneda, 401, 415 y 422.

Datos tras el paso: 1 contacto, 1 oportunidad, 2 ventas, 5 eventos y 3 actividades.

**Hallazgos (corregidos en el runbook, sin cambios de código):**
1. **`docker compose up --build app` recrea el contenedor `db`:** también reconstruye su imagen. Pasó en los pasos 3 y
   10; los datos sobreviven en el volumen, pero la base se corta unos segundos.
   - El runbook construye primero (`docker compose --profile tools build`) y arranca con `--no-build`.
   - Comprobado en los pasos 13 y 14.
2. **`up db` sin build previo intenta descargar `mini-crm-db:17` de Docker Hub** (aviso `pull access denied`)
   antes de construirla. Es inocuo, pero hace una petición innecesaria; la secuencia corregida lo evita.
3. **Usuario recién añadido al grupo `docker`:** necesita una sesión nueva. El runbook lo indica.
4. **Repositorio privado:** el servidor necesita una *deploy key* de solo lectura o un paquete de la versión. El
   runbook documenta ambas opciones.

**Límite: no se probó el login en la VM.**
- La autenticación sigue en Supabase Auth (decisión del 2026-11-11). Una instalación sin `SUPABASE_URL` sirve la API,
  los webhooks y los health checks, pero no permite iniciar sesión.
- Por eso quedan sin probar en el servidor propio el registro, el login, la creación manual de contactos y
  oportunidades por la interfaz, los seguimientos, la restauración de cuentas y un login con una cuenta restaurada.
- Esos flujos de interfaz están probados en CI (E2E) y en la URL de evaluación.

**Qué demuestra:** que el CRM sin la autenticación es portable a un Linux limpio. Cubre instalación desde cero,
migraciones, mínimo privilegio, webhooks idempotentes, persistencia tras reiniciar el servidor, actualización con
rollback, y respaldo con restauración verificada en una instancia independiente. Cumple los criterios 2 y 3 de
ADR-001, salvo la autenticación.

Las VM siguen disponibles en el Mac (`limactl list`) para repetir pruebas o hacer el ensayo. Se borran con
`limactl delete crm-vm crm-vm2`: solo contienen datos sintéticos. Lima se desinstala con `brew uninstall lima`.

## T-1 #7 — Persistencia tras redespliegue en Render (2026-11-12)

**Alcance:** redespliegue controlado de `main` en Render de evaluación, ejecutado por el agente.
- Sin migraciones ni escrituras en la base.
- Sin tocar usuarios, n8n, workflow de signup de origen ni 17.
- Consultas en Supabase de solo lectura: las huellas son MD5 de las filas completas, ordenadas por `id`, y solo se
  registra el hash.

**Versión:**

| | Commit | Despliegue |
|---|---|---|
| Antes | `bdf6174` | `SERVICE_OR_DEPLOYMENT_ID_REDACTED` (2026-11-11 20:15 UTC) |
| Después | `39031e1` (= `origin/main`) | `SERVICE_OR_DEPLOYMENT_ID_REDACTED`: inicio 16:11:17, `live` 16:12:12 UTC |

Entre ambos commits no hay cambios de código de ejecución: solo documentación, simuladores de n8n y pruebas.

**Base (Supabase `supabase-project-placeholder`):** antes, 16:11:10 UTC; después, 16:14:27 UTC.

| Dato | Antes | Después |
|---|---|---|
| Migraciones | 7 | 7 |
| Contactos | 8 | 8 |
| Oportunidades por etapa | nueva 8, contactada 1, ganada 2 (11) | igual |
| Ventas | 3 `confirmed` | igual |
| Atribuciones / actividades | 2 / 18 | 2 / 18 |
| `integration_events` | 16 `processed` | igual |
| `integration_failures` | 6 (históricas, 5–6 nov) | 6 |
| `public.users` | `admin` activos 2, `user` activos 3 | igual |
| `auth.users` | 2 | 2 |

Huellas MD5 de las 7 tablas, **idénticas antes y después:**

| Tabla | MD5 |
|---|---|
| `contacts` | `[identificador sintético omitido]0e0f0b` |
| `opportunities` | `[identificador sintético omitido]cc28e6` |
| `sales` | `[identificador sintético omitido]b6bd6d` |
| `activities` | `[identificador sintético omitido]0cb41` |
| `integration_events` | `[identificador sintético omitido]caa528` |
| `integration_failures` | `[identificador sintético omitido]441d9a` |
| `users` | `[identificador sintético omitido]c448` |

**Salud y rutas:**
- **Durante el cambio de versión** (16:12:00–16:12:16 UTC): `/api/health` y `/api/health/db`, 200 en las 6 peticiones,
  sin cortes.
- **Después (16:14 UTC):**
  - `/api/health` 200 (`{"status":"ok"}`) y `/api/health/db` 200;
  - `/login`, `/signup`, `/forgot-password` y `/auth/confirm` responden 200; `/login` sirve el formulario de correo y
    contraseña;
  - `/?code=probe` → 307 a `/auth/confirm?code=probe`;
  - `/app`, `/app/contactos`, `/app/pipeline`, `/app/seguimientos` y `/app/admin/usuarios` sin sesión → 307 a
    `/login`.

**Resultado:** superado. El redespliegue no altera los datos y la app vuelve sola con los mismos datos. Falta la
comprobación con sesión: responsable del proyecto vuelve a entrar y abre la ficha de #2.

**Observación sobre T-1 #1** (corregida el 2026-11-12, ver «T-1 #1» más abajo): el 2 de `auth.users` ya incluye la
cuenta nueva del segundo usuario, creada el 2026-11-11 a las 17:13 UTC. Antes había 1.

**Sesión tras el redespliegue:** cubierta por el ensayo T-7 (17:56 UTC en adelante): sesiones `admin` y `user` correctas
con los mismos datos.

## T-7 — Ensayo de la demo en la URL (2026-11-12)

**Ejecución:** responsable del proyecto, en `https://crm.example.test`, con n8n (W2, W3 y los dos simuladores). Resultados
según su reporte, contrastados por el agente con consultas de solo lectura en Supabase. Las horas son las marcas de
tiempo de la base (UTC). No hubo cronómetro de pantalla, así que no se registran la hora de T-0 ni la duración total.

| Paso (§9) | Resultado reportado | Contraste en la base |
|---|---|---|
| T-0 / 1. Acceso | Sesiones `admin` y `user` funcionando | `auth.users` 2: la `admin` y la `user` registrada en T-1 #1 |
| 2. Contactos | Alta de `[syn] oscar` | Contacto `[identificador sintético omitido]`, 17:56:31 |
| 3. Oportunidad | Creada con responsable; visible en el pipeline | `[identificador sintético omitido]`, 17:57:35, con responsable |
| 5. Seguimientos | Actividad registrada y próxima fecha de seguimiento | `llamada` 17:59:47; próximo contacto el 2026-11-13 |
| 4. Pipeline | Cambio a Contactada; aparece en el historial | `stage_changed` 18:00:14; etapa `contactada` |
| 6. Crisp | No ensayado; se usó la contingencia (contacto y oportunidad manuales con el correo del día y sufijo `b`) | Contacto `[syn] Demo T-7 b` `[identificador sintético omitido]` 18:08:05; oportunidad `[identificador sintético omitido]` 18:08:23, con responsable; eventos `crisp` sin cambios (9) |
| 7. Alta (W2) | `processed` y después `duplicate`, con el mismo ID de evento y de contacto | Un solo evento `signup` `[identificador sintético omitido]` (18:09:41), en el contacto `[identificador sintético omitido]`; actividad `signed_up` |
| 8. Compra (W3) | `pending_review` → `won` → `duplicate`; una sola venta de 1500 MXN; oportunidad atribuida | Eventos `[identificador sintético omitido]` (`pending_review`) y `[identificador sintético omitido]` (`won`), 18:10:17–19; una venta `[identificador sintético omitido]` confirmada de 1500,00 MXN; `[identificador sintético omitido]` → `ganada` con `purchase_attributed` |
| 9. Dashboard | 13 oportunidades generadas (4 manuales, 9 de Crisp); 3 convertidas (23,1 %); 5 compras confirmadas por 7500 MXN: 3 atribuidas (4500) y 2 sin atribución (3000); 8 sin responsable; 1 seguimiento pendiente | Igual: 13 oportunidades (manual 4, Crisp 9); 3 `ganada`; 5 ventas `confirmed` por 7500,00; 3 atribuciones por 4500,00; 8 abiertas sin responsable |
| 10. Administración | `admin` entra; `user` recibe «Sin permiso» en usuarios y eventos | — |

**Incidencia (primer intento de compra):**
- 18:01–18:02 UTC, sin sufijo. W2 creó el contacto `[identificador sintético omitido]` (cuenta `syn-n8n-20261112`), pero ese contacto no tenía
  oportunidad: el paso 6 no se había hecho con el correo del día. W3 respondió `pending_review` →
  `processed / none` → `duplicate / none`, como dicta DC-12: sin oportunidad elegible no se atribuye ni se crea ninguna.
- La venta `[identificador sintético omitido]` (1500,00 MXN) queda confirmada y sin atribuir. **No se modifica ni se elimina**; es la segunda
  compra sin atribución del dashboard.
- **Corrección:** se repitieron 6–8 con `ACCOUNT_SUFFIX = "b"` en los dos simuladores, creando antes la oportunidad en el
  contacto con ese correo. La atribución se confirmó.
- El guion (plan §9, paso 8 y contingencias) y la hoja T-7 ahora exigen que la oportunidad exista antes de la compra.

**Base al terminar (solo lectura):**
- 11 contactos; 13 oportunidades (nueva 8, contactada 2, ganada 3);
- 5 ventas `confirmed`; 3 atribuciones;
- `integration_events` 22 `processed` (crisp 9, purchase 9, signup 4), ninguno `failed` ni en revisión;
- `integration_failures` 6, las históricas;
- ninguna venta duplicada.

**Resultado:** el ensayo completó el recorrido. Quedan abiertas tres cosas:
- el paso 6 (Crisp) no se ensayó en esta sesión;
- hizo falta repetir 6–8 por la incidencia;
- en T-1 #1, el primer enlace de confirmación llevó a `localhost`; el acceso se completó con recuperación de
  contraseña.

## T-1 #1 — Registro de un segundo usuario (2026-11-11/12)

**Ejecución:** responsable del proyecto y el segundo usuario del equipo, rol `user`. El correo no se registra en el repositorio. El
agente lo contrastó el 2026-11-12 con consultas de solo lectura en `auth.users`, `public.users` y los logs de Auth.

| Hecho | Dato | Fuente |
|---|---|---|
| Antes no existía | `auth.users` = 1 el 2026-11-11 por la mañana (solo la cuenta `admin`, creada el 2026-10-31) | Checkpoint del 2026-11-11 (`14ad47f`) |
| Alta en la allowlist | `public.users`, rol `user`: 2026-11-11 15:37:23 UTC | `public.users.created_at` |
| Cuenta nueva en Auth | `auth.users.created_at` 2026-11-11 17:13:53 UTC; evento `run_hook` (hook de la allowlist) en el mismo segundo | `auth.users`; logs de Auth |
| Confirmación del correo | `email_confirmed_at` 2026-11-11 17:14:05 UTC, 12 s después | `auth.users` |
| Acceso como `user` | Último acceso 2026-11-12 17:37:37 UTC. responsable del proyecto comprobó que entra como usuario normal | `auth.users.last_sign_in_at`; responsable del proyecto |

**Confirmación frente a acceso:** son dos hechos distintos.
- El correo quedó confirmado con el primer enlace, aunque ese enlace redirigía a `localhost` (`redirect_to`, antes de la
  URL Configuration y del fix del #56).
- El acceso se completó después, con «Recuperar contraseña», una vez aplicada la URL Configuration (según responsable del proyecto; el
  agente no puede verla).
- No hay rastro de la recuperación en la base: `recovery_sent_at` está vacío, `auth.audit_log_entries` está vacía y
  los logs solo cubren 24 h. Su único respaldo es el testimonio de responsable del proyecto y el acceso registrado.

**Discrepancia corregida:** el informe anterior comparó el 2 de `auth.users` del 2026-11-12 con el mismo 2 y no con el
1 del día anterior. Por eso concluyó, por error, que no había cuenta nueva.

**Resultado:** superado, con observación.
- **Superado:** el registro nuevo con allowlist, la confirmación y el acceso como `user`.
- **Sin verificar:** que un enlace de **confirmación** nuevo llegue a `/auth/confirm` con la configuración actual. Lo
  cubren el fix del #56, verificado con `/?code=probe`, y el enlace de recuperación que sí funcionó.
- **No repetido:** el rechazo de un correo fuera de la allowlist, cubierto por `auth-supabase.spec`.
