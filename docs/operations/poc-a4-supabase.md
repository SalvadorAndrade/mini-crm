# PoC — Plan de A-4 (migración en Supabase) y pasos ligados A-5/A-6

**Estado:** paso 1 ejecutado por responsable del proyecto y JSON cotejado (§6.2); paso 1b (solo lectura) y SQL definitivo de A-5a, A-4, A-6 y A-5b preparado y **pendiente de autorización específica**. Rol administrativo de la PoC: `postgres`, solo desde la terminal o el SQL editor de responsable del proyecto; la app usa exclusivamente `crm_poc_app`. Ninguna acción de este documento está autorizada por él mismo: cada bloque requiere la autorización específica de responsable del proyecto. Runbook de referencia: [poc-cloudflare-workers.md §6](poc-cloudflare-workers.md) (sin cambios).
**Entorno:** proyecto `mini-crm-dev` (evaluación). Producción, n8n y Crisp quedan fuera.

## 1. Contexto verificado (A-3, 2026-10-28)

Datos observados por responsable del proyecto en el dashboard de Supabase y comunicados en la sesión (Claude no tiene acceso al proyecto; ninguno lo verificó Claude directamente):
región `us-east-2`; plan Free; estado activo; 0 tablas de usuario en `public`; 0 usuarios de Supabase Auth; 0 buckets; Data API habilitada con esquemas expuestos `public` y `graphql_public`; conexiones *Direct* (solo IPv6), *Transaction pooler* y *Session pooler*; IPv4 add-on inactivo.
Declarado por responsable del proyecto (no verificable técnicamente): uso exclusivo de evaluación, sin datos de clientes ni uso productivo.

## 2. Qué crea la migración `drizzle/0000_auth_tables.sql`

| Objeto | Detalle |
|---|---|
| `public.users` | `id text` PK; `name`, `email` (`NOT NULL`, `UNIQUE users_email_unique`), `email_verified timestamp`, `image`, `google_sub` (`UNIQUE users_google_sub_unique`, nulo hasta el primer acceso), `role text NOT NULL DEFAULT 'user'` con `CHECK users_role_check (role in ('admin','user'))`, `active boolean NOT NULL DEFAULT true`, `created_at timestamptz NOT NULL DEFAULT now()` |
| `public.accounts` | `user_id text NOT NULL` → `users.id` `ON DELETE CASCADE` (`accounts_user_id_users_id_fk`); `type`, `provider`, `provider_account_id` `NOT NULL`; columnas de tokens del adaptador (nulas: la vinculación explícita no guarda tokens); PK compuesta `(provider, provider_account_id)`; índice `accounts_user_id_idx (user_id)` |
| `public.sessions` | `session_token text` PK; `user_id text NOT NULL` → `users.id` `ON DELETE CASCADE` (`sessions_user_id_users_id_fk`); `expires timestamp NOT NULL`; índice `sessions_user_id_idx (user_id)` |
| Control de Drizzle | El migrador crea `CREATE SCHEMA IF NOT EXISTS drizzle` y `drizzle.__drizzle_migrations (id serial, hash, created_at)` y registra una fila por migración |
| Permisos | **La migración no contiene `GRANT`, `REVOKE`, RLS ni políticas.** Los objetos pertenecen al rol que la ejecuta. En Supabase, los privilegios por defecto del esquema `public` conceden además **todos los privilegios** sobre tablas nuevas a `anon` y `authenticated` (ver §5) |

No hay datos semilla ni sentencias destructivas.

## 3. Procedimiento, idempotencia y recuperación

**Ejecución** (en la terminal de responsable del proyecto, nunca con `!` en la sesión, desde un clon limpio del SHA aprobado de la rama de la PoC):

```sh
git clone https://github.com/SalvadorAndrade/mini-crm.git crm-a4 && cd crm-a4
git checkout <SHA-aprobado> && npm ci
read -rs DATABASE_URL && export DATABASE_URL   # Session pooler, rol postgres: postgres://postgres.<ref>:…@aws-<n>-us-east-2.db.example.test:5432/postgres?sslmode=require
npm run db:migrate                              # esperado: "migrations: up to date"
unset DATABASE_URL
```

Se usa el **Session pooler (5432, IPv4)** porque la conexión directa es solo IPv6 y la red local puede no tenerla; el *Transaction pooler* (6543) no admite las sentencias preparadas del cliente y no se usa para migrar.

**Precondiciones** (SQL editor, solo lectura):

```sql
select table_name from information_schema.tables where table_schema = 'public' and table_name in ('users','accounts','sessions');  -- 0 filas
select schema_name from information_schema.schemata where schema_name = 'drizzle';                                                 -- 0 filas
-- Privilegios predeterminados globales y por esquema: usar sql/poc-a4-precheck.sql (§6.2).
```

**Idempotencia (verificada en el código de `drizzle-orm` 0.45.4 y en una simulación local):** el esquema y la tabla de control se crean con `IF NOT EXISTS`; las sentencias de la migración y su fila de control se ejecutan en **una sola transacción**; una migración se aplica solo si su marca de tiempo es posterior a la última registrada. Una segunda ejecución no cambia nada.

**Recuperación:**
- Fallo durante la migración: la transacción se revierte; como mucho quedan el esquema `drizzle` y su tabla vacía (no expuestos por la Data API). Se corrige la causa y se repite.
- Tablas ya existentes sin fila de control: la migración falla sin cambios; no se fuerza; se investiga el origen.
- Abandono de la PoC (solo con autorización): `begin; drop table public.sessions, public.accounts, public.users; drop schema drizzle cascade; commit;`.

## 4. Roles y permisos

| Rol | Uso | Permisos necesarios | Justificación |
|---|---|---|---|
| `postgres` (propietario) | Migraciones (A-4), endurecimiento (A-5), alta de la allowlist (A-7) | Los existentes en Supabase: `CREATE` en la base (esquema `drizzle`) y en `public`, propiedad de las tablas | Acciones administrativas, ejecutadas solo por responsable del proyecto. Alternativa no decidida: un rol de migración dedicado (más configuración; decisión de responsable del proyecto) |
| `crm_poc_app` (nuevo) | Ejecución de la app vía Hyperdrive | `USAGE` en `public` (heredado de `PUBLIC`); `users`: `SELECT`, `UPDATE (google_sub, active)`; `accounts`: `SELECT`, `INSERT`; `sessions`: `SELECT`, `INSERT`, `UPDATE`, `DELETE` | Exactamente lo que usan la vinculación, el adaptador de Auth.js (sesiones, renovación deslizante, logout, expiración) y `deactivateUser`. Sin `INSERT`/`DELETE` en `users` (el alta es solo administrativa), sin `UPDATE` de `email` ni `role`, sin `UPDATE`/`DELETE` en `accounts`, sin `TRUNCATE`, sin DDL, sin acceso a `drizzle` |

**Evidencia local** (PostgreSQL 17 con roles `anon`/`authenticated` y privilegios por defecto simulados como en Supabase, 2026-10-28): con conexión como `crm_poc_app`, el código real completa vinculación, `handleLoginOrRegister` (sesión), lectura, renovación, logout y desactivación; se deniegan con *permission denied*: insertar usuarios, cambiar `email` o `role`, borrar usuarios, modificar o borrar `accounts`, `TRUNCATE`, `CREATE TABLE` y leer `drizzle.__drizzle_migrations`. `crm_poc_app` no es superusuario, no tiene `BYPASSRLS` ni `CREATE` en `public` o en la base. El script temporal no se versiona; los SQL de §6 son los probados.

## 5. Data API y esquemas expuestos: riesgos

- La clave `anon` es pública por diseño (pensada para clientes web). Cualquiera con la URL del proyecto y esa clave puede usar la API REST (PostgREST) y GraphQL (`graphql_public`) sobre los objetos de `public` que `anon` pueda leer o escribir.
- En Supabase, las tablas nuevas de `public` heredan **todos los privilegios** para `anon` y `authenticated` (privilegios por defecto; reproducido en la simulación). Sin endurecer, sobre estas tablas sería posible:
  - **leer `sessions`** → robo de sesiones válidas;
  - **insertar en `sessions`** → fabricar una sesión para cualquier usuario (omisión total de la autenticación);
  - **insertar o modificar `users`** → incluirse en la allowlist, activarse o hacerse `admin`;
  - **leer `users`** → exposición de correos corporativos (datos personales).
- RLS **sin políticas** también bloquea a `crm_poc_app` (no es propietario): verificado localmente, la app vería 0 filas. Por eso el endurecimiento incluye políticas **solo** para `crm_poc_app`.
- Ventana de exposición: entre la migración y el endurecimiento las tablas existen con permisos para `anon`. Se elimina revocando antes los privilegios por defecto que apliquen (A-5a, §6.1).
- El CRM no usa la Data API (se conecta por PostgreSQL). Ver §5.1.

### 5.1 Data API: deshabilitarla o retirar esquemas (recomendación de responsable del proyecto; sin cambios todavía)

| Opción | Efecto | Lo que no cambia | Comprobación posterior |
|---|---|---|---|
| **1. Deshabilitar la Data API** (preferida, si el panel lo permite: *Project Settings → Data API*; por verificar en el panel) | Se dejan de servir REST (`/rest/v1`) y GraphQL (`/graphql/v1`) sobre la base | Conexiones PostgreSQL (Hyperdrive, migraciones, SQL editor), *Table Editor* del panel; Auth y Storage no se usan | `curl -s -o /dev/null -w '%{http_code}' "https://<ref>.supabase.co/rest/v1/users?select=id" -H "apikey: $SUPABASE_ANON_KEY"` y lo mismo con `/graphql/v1` (POST) → nunca `200` con datos |
| **2. Retirar `public` y `graphql_public` de *Exposed schemas*** (si la opción 1 no existe) | PostgREST deja de servir esos esquemas (error de esquema no expuesto) y GraphQL deja de estar disponible | Igual que la opción 1 | Mismas peticiones → error, nunca filas |

En ambos casos **se mantienen** `revoke` + RLS + políticas (§6): la configuración de la API puede volver a activarse desde el panel sin dejar rastro en el repositorio, y los privilegios de la base son la barrera que se puede verificar con SQL.

## 6. Acciones externas propuestas, en orden (cada una requiere autorización específica)

Secuencia **aprobada conceptualmente** por responsable del proyecto (2026-10-28): A-5a → A-4 → A-6 → A-5b. El runbook aprobado no se ha modificado. **Autorizado únicamente el paso 1** (comprobaciones de solo lectura).

### 6.1 Corrección técnica: privilegios predeterminados globales y por esquema

`ALTER DEFAULT PRIVILEGES … IN SCHEMA public REVOKE …` solo elimina entradas **por esquema**. Los privilegios predeterminados **globales** (definidos sin `IN SCHEMA`, `defaclnamespace = 0`) se suman a los del esquema y no se ven afectados; y cada entrada pertenece al **rol que crea los objetos** (`FOR ROLE`). Por tanto, el SQL de A-5a no puede fijarse de antemano: se deriva del resultado real del paso 1 (`default_privileges`), filtrando por el rol que ejecutará la migración (`postgres`, salvo que el resultado indique otra cosa):

| Entrada encontrada para el rol creador | SQL de A-5a |
|---|---|
| `scope = public`, `object_type = tables` | `alter default privileges for role <grantor_role> in schema public revoke all on tables from <grantees>;` |
| `scope = (global)`, `object_type = tables` | `alter default privileges for role <grantor_role> revoke all on tables from <grantees>;` (sin `IN SCHEMA`; afecta a tablas futuras de ese rol en **todos** los esquemas: revisar impacto antes de aprobar) |
| Entradas de otros roles creadores (p. ej. `supabase_admin`) | No afectan a tablas creadas por `postgres`; no se tocan |
| Concesiones a `PUBLIC` sobre tablas | Mismo tratamiento, con `PUBLIC` como destinatario |

Aunque A-5a se omitiera o fuera incompleto, el §6 paso 3 comprueba las concesiones reales de las tablas tras la migración y A-5b revoca explícitamente; A-5a solo elimina la ventana de exposición.

Además, el paso 1 lista los **event triggers**: Supabase puede tener disparadores de DDL que concedan permisos o activen RLS automáticamente al crear tablas; su efecto se valida en la comprobación posterior de A-4.

### 6.2 Paso 1 — comprobaciones previas (ejecutado por responsable del proyecto, 2026-10-28; JSON completo cotejado)

Consulta: [`sql/poc-a4-precheck.sql`](sql/poc-a4-precheck.sql). Cotejo del JSON con el plan:

| Elemento | Resultado real | ¿Coincide con el plan? |
|---|---|---|
| Conexión / versión | `postgres` / 17.11 | Sí |
| Precondiciones | 0 tablas en `public`; sin `users`/`accounts`/`sessions`; sin esquema `drizzle`; sin `crm_poc_app`; 0 políticas | Sí |
| `postgres` | `super = false`, `bypassrls = true`, `createrole = true`, `createdb = true` | **Parcial:** la simulación anterior usaba `postgres` superusuario. Repetida con atributos fieles (abajo) |
| `service_role` | `bypassrls = true` | Sí: RLS no le aplica; la revocación es su única barrera |
| ACL de `public` | Propietario `pg_database_owner`; `CREATE` solo para `pg_database_owner`; `USAGE` para `PUBLIC`, `postgres`, `anon`, `authenticated`, `service_role` (sin opción de concesión) | **No verificado por el plan:** que `postgres` pueda crear en `public` depende de ser propietario de la base (membresía implícita en `pg_database_owner`, que no figura en `postgres_member_of`). Se añade el paso 1b. Además, `postgres` no puede volver a conceder `USAGE` en `public`: se elimina ese `GRANT` de A-6 (`crm_poc_app` ya lo tiene vía `PUBLIC`) |
| Privilegios predeterminados de `postgres` en `public` | `tables` (todos), `sequences` (`SELECT,UPDATE,USAGE`) y `functions` (`EXECUTE`) para `anon`, `authenticated`, `service_role` | Tablas y secuencias: sí (A-5a). **Funciones: el criterio anterior de la comprobación posterior de A-5a habría fallado**, porque esas entradas permanecen a propósito; corregido |
| Privilegios predeterminados de `postgres` en `storage` | Tablas, secuencias y funciones para los tres roles | No se modifican (esquema administrado por Supabase; no afecta a la PoC) |
| Privilegios predeterminados de `supabase_admin` | En `public`, `graphql` y `graphql_public` (tablas, secuencias, funciones) | **Corrección documental:** también existen en `public`. Solo aplican a objetos creados por `supabase_admin`; la migración los crea `postgres`. No se modifican |
| Privilegios predeterminados globales | Ninguno para esos roles | Sí |
| Event triggers | `issue_graphql_placeholder` y `pgrst_drop_watch` (`sql_drop`); `issue_pg_cron_access`, `issue_pg_graphql_access`, `issue_pg_net_access` y `pgrst_ddl_watch` (`ddl_command_end`) | Sí. Por su nombre y función, conceden acceso al crear las extensiones `pg_cron`, `pg_graphql` y `pg_net` o notifican a PostgREST que recargue el esquema; ninguno concede permisos sobre tablas nuevas (inferencia: no se ha leído su código). La comprobación posterior de A-4 valida el estado real. No se modifican |
| `postgres_member_of` | `anon`, `authenticated`, `authenticator`, `pg_create_subscription`, `pg_monitor`, `pg_read_all_data`, `pg_signal_backend`, `service_role`, `supabase_privileged_role` | Sí. Permite la sonda `set local role anon` de A-5b. Se añaden `supabase_privileged_role` y `pg_create_subscription` a los roles que `crm_poc_app` no debe alcanzar |

**Funciones (decisión, sin revocar):** las entradas de `EXECUTE` de `postgres` en `public` no se revocan porque la migración no crea funciones y porque PostgreSQL concede `EXECUTE` a `PUBLIC` por defecto, de modo que revocarlas solo para `anon`/`authenticated`/`service_role` no cerraría el acceso. Queda **pendiente**: antes de crear funciones en `public` (sprints futuros) se decidirá su exposición (`revoke execute … from public` o esquema no expuesto).

**Simulación fiel (2026-10-28):** PostgreSQL 17 local con `supabase_admin` superusuario; `postgres` no superusuario con `CREATEROLE`, `CREATEDB` y `BYPASSRLS`, propietario de la base y miembro de los mismos roles; ACL de `public` y privilegios predeterminados de `postgres` y `supabase_admin` como en el JSON; trigger `pgrst_ddl_watch`. Ejecutando todos los pasos **como `postgres`**: A-5a deja `postgres_tables_sequences = []` con las funciones intactas y `supabase_admin` sin cambios; la migración crea las tablas sin concesiones a terceros (`non_owner_table_grants = []`, RLS desactivado como se esperaba); A-6 funciona sin superusuario; A-5b deja RLS y políticas correctas, sin privilegios para los roles de la API, y la sonda como `anon` falla con *permission denied*; el código real (vinculación, sesión, renovación, logout, desactivación) funciona como `crm_poc_app` y se rechazan inserciones en `users`, cambios de `role`, borrados en `accounts`, `TRUNCATE` y `CREATE TABLE`. Efecto secundario esperado de PG 16+: `postgres`, como creador, recibe la opción `ADMIN` sobre `crm_poc_app` (sin `INHERIT` ni `SET`); no concede privilegios a `crm_poc_app`.

### 6.3 SQL definitivo y comprobaciones (pendiente de autorización específica para cada paso)

Cada paso es independiente, se ejecuta como `postgres` y va seguido de su comprobación de solo lectura. Validado en dos simulaciones locales: (1) peor caso con un event trigger que concede `SELECT` a `anon` al crear tablas (detectado por la comprobación de A-4 y corregido por A-5b); (2) simulación fiel al JSON real con `postgres` no superusuario (§6.2).

| Paso | Archivo | Dónde | Comprobación posterior | Criterio |
|---|---|---|---|---|
| **1b** (solo lectura) | [`poc-a4-precheck-owner.sql`](sql/poc-a4-precheck-owner.sql) | SQL editor | — | `database_owner = postgres`; `postgres_create_on_public` y `postgres_create_on_database` = `true`; `password_encryption = scram-sha-256`. Si no se cumple, **detenerse**: la migración fallaría |
| **A-5a** | [`poc-a5a-default-privileges.sql`](sql/poc-a5a-default-privileges.sql) | SQL editor | [`poc-a5a-postcheck.sql`](sql/poc-a5a-postcheck.sql), **antes y después** | Después: `postgres_tables_sequences` = `[]`; `postgres_functions_public` con las 3 entradas `EXECUTE` (se conservan); `postgres_other_schemas` y `supabase_admin_entries` iguales a los de antes |
| **A-4** | `npm run db:migrate` (§3) | Terminal de responsable del proyecto (Session pooler) | [`poc-a4-postcheck.sql`](sql/poc-a4-postcheck.sql) | 3 tablas de `postgres`; 8 restricciones y 7 índices (incluidos los de PK/UNIQUE); `migrations_recorded` = 1; `row_counts` = 0. `non_owner_table_grants` y `api_roles_effective` **se registran**: si un event trigger concedió algo, debe aparecer aquí y A-5b lo revoca (en la simulación, el trigger de prueba concedió `SELECT` a `anon` pese a A-5a) |
| **A-6** | [`poc-a6-app-role.sql`](sql/poc-a6-app-role.sql) y después `\password crm_poc_app` | **psql** en la terminal de responsable del proyecto (la contraseña se pide por teclado y viaja como hash SCRAM; no queda en el historial del SQL editor) | [`poc-a6-postcheck.sql`](sql/poc-a6-postcheck.sql) | `attributes`: todo `false` salvo `login`; `member_of` = `[]`; `usage_on_public` = `true` (vía `PUBLIC`); `privileged_roles_reachable` = `[]`; `create_on_public` y `create_on_database` = `false`; `table_privileges` exactamente: `users` solo `select`, `accounts` `select`+`insert`, `sessions` `select`+`insert`+`update`+`delete`, ningún `truncate`; `users_column_update`: `google_sub` y `active` `true`, `email` y `role` `false`; `other_tables_accessible` se revisa (objetos concedidos a `PUBLIC` por Supabase; no se modifican sin justificación) |
| **A-5b** | [`poc-a5b-rls.sql`](sql/poc-a5b-rls.sql) | SQL editor | [`poc-a5b-postcheck.sql`](sql/poc-a5b-postcheck.sql) | RLS `enabled` en las 3 tablas (`forced` = false: el propietario conserva el acceso administrativo); 3 políticas `PERMISSIVE`, `ALL`, solo para `crm_poc_app`; `api_roles_with_privileges` = `[]`; la sonda `set local role anon` falla con *permission denied* (si `postgres` es miembro de `anon`); `row_counts` = 0 antes de A-7 |

Notas:
- En A-5b los `REVOKE` van **al final** de la transacción para que ningún event trigger disparado por `ALTER TABLE`/`CREATE POLICY` deje concesiones.
- `crm_poc_app` se crea con `noinherit` y sin membresías; se comprueba también que no alcanza roles privilegiados (`postgres`, `supabase_admin`, `service_role`, `authenticated`, `anon`, `authenticator`, `supabase_privileged_role`, `pg_read_all_data`, `pg_write_all_data`, `pg_signal_backend`, `pg_monitor`, `pg_create_subscription`).
- A-6 no concede `USAGE` en `public`: `crm_poc_app` lo recibe de `PUBLIC` y `postgres` no tiene opción de concesión sobre ese esquema.
- `crm_poc_app` conserva lo que PostgreSQL concede a `PUBLIC` (p. ej. `CONNECT`, `TEMP`); `other_tables_accessible` lista cualquier tabla accesible por esa vía para revisarla.
- Esquemas administrados por Supabase (`auth`, `storage`, `extensions`, `graphql`, etc.): **no se modifican**.
- Reversión de A-5a (si se necesitara): `alter default privileges for role postgres in schema public grant all on tables to anon, authenticated, service_role;` (y lo mismo para `sequences`).

**Efecto de A-5a fuera de la PoC:** afecta a **todas** las tablas y secuencias que `postgres` cree en el futuro en `public` de este proyecto (incluidas las creadas desde el *Table Editor*), que dejarán de ser accesibles por la Data API salvo concesión explícita. Es el comportamiento deseado mientras el CRM no use la Data API.

| Paso adicional | Acción | Comprobación |
|---|---|---|
| Data API (decisión aparte, §5.1) | Deshabilitarla o retirar `public` y `graphql_public` | Peticiones REST/GraphQL con la clave `anon` en la terminal de responsable del proyecto → nunca `200` con datos |
| Antes de A-7 | `select count(*)` de las 3 tablas | `0, 0, 0` |

### 6.4 Registro de ejecución (evidencia sin secretos)

| Paso | Fecha | Ejecuta | Resultado |
|---|---|---|---|
| 1b | 2026-10-28 | responsable del proyecto (SQL editor, `postgres`) | `database_owner = postgres`; `postgres_create_on_public = true`; `postgres_create_on_database = true`; `password_encryption = scram-sha-256`; `createrole_self_grant = ""` (crear `crm_poc_app` no otorga `SET`/`INHERIT` a `postgres`). **Cumple** |
| A-5a, comprobación ANTES | 2026-10-28 | responsable del proyecto (SQL editor, `postgres`) | `postgres_tables_sequences`: 6 entradas (`public`, tablas y secuencias, para `anon`, `authenticated`, `service_role`); `postgres_functions_public`: 4 entradas `EXECUTE` (`anon`, `authenticated`, `postgres`, `service_role`); `postgres_other_schemas = 48`; `supabase_admin_entries = 180`; sin entradas globales ni para `PUBLIC` en tablas o secuencias. **Coincide con el precheck** |
| A-5a | 2026-10-28 | responsable del proyecto (SQL editor, `postgres`), autorizado por responsable del proyecto | Comprobación DESPUÉS: `postgres_tables_sequences = []`; `postgres_functions_public` con las mismas 4 entradas `EXECUTE`; `postgres_other_schemas = 48`; `supabase_admin_entries = 180`. **Completado** |
| A-4 | 2026-10-28 | responsable del proyecto (su terminal, Session pooler, `postgres`; migración de `984d896`), autorizado por responsable del proyecto | Postcheck: 3 tablas (`users`, `accounts`, `sessions`) de `postgres`, `acl = null`, `rls = false`; 8 restricciones y 7 índices; `non_owner_table_grants = []`; `non_owner_column_grants = 0`; `api_roles_effective` = `false` en las 9 combinaciones; `public_sequences = 0`; `migrations_recorded = 1`; `row_counts` = 0 en las tres tablas. **Validado.** No reportados: comparación del `hash` registrado con el SHA-256 del archivo y resultado de la segunda ejecución (idempotencia) |
| A-6 | 2026-10-28 | responsable del proyecto (psql en su terminal, `postgres`; SQL obtenido de `5d361ff` con SHA-256 `56183493…0cf6`; contraseña con `\password`), autorizado por responsable del proyecto | Precheck `0 \| 3 \| 0`; postcheck con los permisos esperados (§4 y §6.3); conexión de prueba al Session pooler (5432) como `crm_poc_app`: `current_user` y `session_user` = `crm_poc_app`. **Completado** |
| A-5b | 2026-10-28 | responsable del proyecto, autorizado por responsable del proyecto. **Diferencia con el procedimiento:** aplicado como migración de Supabase `poc_a5b_auth_rls` en lugar de ejecutar `poc-a5b-rls.sql` en el SQL editor | Postcheck: RLS habilitado en `users`, `accounts` y `sessions`; 3 políticas solo para `crm_poc_app`; `anon`, `authenticated` y `service_role` sin privilegios sobre las tres tablas; tablas vacías. Security Advisor: 0 advertencias. **Aplicado.** No reportados: que el contenido de `poc_a5b_auth_rls` sea idéntico a `poc-a5b-rls.sql` (SHA-256 `d66544ff…6b3b`), la sonda negativa como `anon` y la sonda positiva como `crm_poc_app` (error esperado de clave foránea, no de RLS) |
| A-5c | 2026-10-28 | Decisión de responsable del proyecto | **Data API activada** durante la PoC (no se deshabilita ni se retiran esquemas). Barreras: privilegios revocados y RLS de A-5b, más privilegios predeterminados de A-5a para tablas futuras de `postgres` en `public`. Riesgo aceptado: cualquier tabla nueva de `public` sin RLS ni revocaciones quedaría expuesta según sus permisos; las migraciones futuras deben incluir RLS |
| A-7 | 2026-10-28 | responsable del proyecto (psql en su terminal, `postgres`; SQL de `d7985bf`; dirección pasada como variable de psql, fuera del repositorio y del chat), autorizado por responsable del proyecto | Precheck: 0 usuarios, 0 administradores, 0 vinculados, 0 `accounts`, 0 `sessions`. Postcheck (`poc-a7-check.sql`): los 9 valores esperados (1 usuario `@example.test` normalizado, `admin`, activo, `id` UUID, sin `google_sub`, 0 `accounts`, 0 `sessions`). La última ejecución devolvió `INSERT 0 0` (usuario ya existente: idempotencia). **Completado** |
| A-11 | 2026-10-28 | responsable del proyecto (Cloudflare), autorizado por responsable del proyecto | Hyperdrive `hyperdrive-supabase` creado, id `[ID_DE_PROVEEDOR_OMITIDO]` (no es secreto), *caching* desactivado según lo reportado. Nombre distinto del previsto en el runbook (`crm-poc`); sin efecto. |
| A-11a | 2026-10-28 | responsable del proyecto (psql, pooler de sesión, `crm_poc_app`) | `crm_poc_app \| 1`. **Validado.** |
| A-13 | 2026-10-28 | responsable del proyecto (Cloudflare) | Origen: pooler de sesión de `us-east-2`, puerto 5432, usuario `crm_poc_app.<ref>`; *caching* desactivado. **Validado.** |
| A-7b | 2026-10-28 | responsable del proyecto (su terminal, pooler de sesión, `postgres`; migración 0001 de `f17f307`), autorizado por responsable del proyecto | Postcheck: `migrations_recorded = 2`; `public_tables = ["users"]`; `auth_user_id_type = uuid`; `users = 1`, `linked = 0`; RLS activa con `crm_app_users`; `app_table_write = false`; solo `active` y `auth_user_id` modificables por `crm_poc_app`; `api_roles_with_privileges = []`. Sin reversión. **Validado.** No reportados en este registro: JSON del precheck, hash del SQL y lista de restricciones |
| A-7c | 2026-10-28 | responsable del proyecto (SQL editor, `postgres`), autorizado por responsable del proyecto | Función `public.crm_before_user_created` instalada; postcheck correcto según lo reportado; prueba funcional `rejects_outsider = true`, `accepts_allowlisted = true`. **Validado.** No reportados en este registro: JSON del postcheck y hashes |
| A-9′ | 2026-10-28 | responsable del proyecto (panel de Supabase) | La cuenta de prueba de A-7 es miembro del equipo de la organización (requisito del SMTP por defecto). **Validado.** |
| A-8′ (parcial) | 2026-10-28 | responsable del proyecto (panel de Supabase) | Hook *Before User Created* habilitado; proveedor Email activo; *Secure email change* activo; contraseña mínima de 12. Pendiente: resto de ajustes de A-8′ |
| A-14 | 2026-10-30 | responsable del proyecto (su terminal, clon limpio de `22a4613`, `npm run cf:deploy`; `wrangler secret put` de `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`), autorizado por responsable del proyecto | Worker `mini-crm` en `https://worker.example.test`. Dry-run previo: Hyperdrive `[identificador de infraestructura omitido]302c`, `APP_URL` = URL del Worker, 1,78 MiB comprimido. **Hecho.** |
| A-15 | 2026-10-31 02:36:50–02:36:55 UTC | Claude (`scripts/poc-verify-real.sh`, solo lectura) | 12/12 PASS: `/`, `/api/health`, `/api/health/db` (Hyperdrive → Supabase) 200; `/app` y `/set-password` sin sesión → 307 `/login`; páginas públicas 200 sin datos internos; `/auth/confirm?code=forged` solo muestra el botón. **Validado.** |
| A-16 (1.º intento) | 2026-10-30 | responsable del proyecto (navegador) | Correo de alta recibido; el enlace terminó en `/login` sin `/set-password`. Causa reproducida en local: Supabase caduca el flujo PKCE 5 min después de la solicitud (`flow_state_expired`; [evidencia](poc-a8-default-email-pkce.md#a-16-el-enlace-terminó-en-login-2026-10-30)). Corrección `2bed45b` (CI run 41163207610 verde) |
| A-14 (redespliegue) | 2026-10-31 03:23:50–03:24:14 UTC | Claude (clon limpio de `2bed45b`, `npm run cf:deploy`, sesión de Wrangler de la cuenta `[identificador de infraestructura omitido]`), autorizado por responsable del proyecto | Versión `[UUID_OMITIDO]`; secretos conservados (solo nombres comprobados); `/api/health` y `/api/health/db` 200; textos nuevos servidos. **Hecho.** |
| A-16 | 2026-10-31 | responsable del proyecto (navegador, Worker real) | Recuperación → enlace → `/set-password` → contraseña propia → `/app`; logout y login con contraseña correctos (según lo reportado). Implica que Supabase aceptó `…/auth/confirm` como *Redirect URL*. **Validado parcialmente:** el alta inicial completa desde `/signup` (enlace abierto antes de 5 min), el login con contraseña incorrecta y el rechazo de una dirección no autorizada no se han repetido tras la corrección |
| A-17 | 2026-10-31 03:37 UTC | Claude (MCP de Supabase con `read_only=true` y `project_ref` fijado; rol `supabase_read_only_user`, `transaction_read_only = on`, sin superusuario; solo lectura), autorizado por responsable del proyecto. **Diferencia con el procedimiento:** ejecutado por MCP en lugar del SQL editor como `postgres`; el rol de solo lectura pudo leer `auth.*`, así que el resultado es equivalente | [`sql/poc-a17-check.sql`](sql/poc-a17-check.sql) sin cambios: `users = 1`, `active_users = 1`, `admins = 1`, `normalized = 1`, `linked = 1`, `linked_ok = 1`, los demás `linked_*` = 0, `linked_sessions = 1` (informativo: sesión abierta tras A-16), `legacy_auth_js_tables = 0`, `auth_users = 1`, `auth_users_confirmed = 1`, `auth_users_without_allowlist_row = 0`, `auth_users_unlinked = 0`, `anonymous_users = 0`. **Validado.** Confirma que no existe ningún usuario de Auth fuera de la allowlist en el estado actual; no sustituye la prueba de rechazo de una dirección no autorizada tras `2bed45b` (A-16, criterio 5) |
| A-16 (rechazo) | 2026-10-31 | responsable del proyecto (navegador, Worker real) | *Observación manual:* registro con una dirección externa fuera de la allowlist → no llegó correo; login con contraseña incorrecta → error y acceso rechazado. Texto de los mensajes no registrado |
| A-17 (repetición) | 2026-10-31 | (a) ChatGPT, `SELECT` de solo lectura (valores reportados por responsable del proyecto); (b) Claude por MCP (`supabase_read_only_user`, `transaction_read_only = on`) | *Comprobación SQL:* (a) `users = 1`, `auth_users = 1`, `auth_users_without_allowlist_row = 0`, `auth_users_unlinked = 0`, usuarios de Auth con la dirección rechazada = 0; (b) los mismos valores, más `linked = 1`, `auth_users_confirmed = 1`, `anonymous_users = 0` y la dirección rechazada = 0 (comparada por `md5`, sin escribirla en la consulta). **Rechazo validado (criterio 5)** |


## 7. Conectividad para Hyperdrive (A-11, sin crear recursos)

| Opción | Ventajas | Inconvenientes | Valoración |
|---|---|---|---|
| A. Conexión directa `db.<ref>.supabase.co:5432` | Es la que indica la guía de Cloudflare para Supabase; sin saltos intermedios; sentencias preparadas | Solo IPv6 sin el add-on; no está documentado que Hyperdrive alcance orígenes solo IPv6 | Probar primero; `hyperdrive create` valida la conexión al crearla |
| B. Session pooler `aws-<n>-us-east-2.db.example.test:5432` (usuario `crm_poc_app.<ref>`) | IPv4; modo sesión admite sentencias preparadas (`prepare: true`, requerido por Hyperdrive) | Doble pool (Hyperdrive + Supavisor); límite de clientes del pooler del plan; uso de roles propios por Supavisor por verificar | Alternativa si A falla |
| C. Transaction pooler `:6543` | IPv4 | Sin sentencias preparadas: incompatible con la recomendación de Hyperdrive para postgres.js | Descartada |
| D. IPv4 add-on | Conexión directa por IPv4 | Coste y cambio de plan | Fuera de alcance (requiere autorización y presupuesto) |

## 8. Criterios de aceptación de A-4 (y A-5a/A-6/A-5b ligados)

0. Paso 1b: `postgres` es propietario de la base y puede crear en `public` y en la base; `password_encryption = scram-sha-256`.
1. A-5a: ninguna entrada de privilegios predeterminados de `postgres` en `public` (ni global) para `anon`, `authenticated`, `service_role` o `PUBLIC` sobre tablas y secuencias; entradas de funciones de `postgres` en `public`, de `postgres` en otros esquemas y de `supabase_admin` sin cambios.
2. A-4: migración aplicada una sola vez (segunda ejecución sin cambios); tablas, restricciones e índices del §2 presentes; tablas vacías.
3. A-6: `crm_poc_app` sin superusuario, `BYPASSRLS`, `CREATEROLE`, `CREATEDB`, replicación ni membresías; sin `CREATE` en `public` ni en la base; privilegios exactamente los del §4, con `UPDATE` de columna solo en `google_sub` y `active`; contraseña fijada con `\password`.
4. A-5b: RLS activo en las tres tablas con políticas solo para `crm_poc_app`; `anon`, `authenticated` y `service_role` sin privilegios efectivos; acceso como `anon` rechazado.
5. Tablas vacías antes de A-7.
6. Ningún secreto (contraseñas, cadenas de conexión, claves de API) en el chat, GitHub, historial del SQL editor ni logs.

## 9. Riesgos residuales

- Las entradas de `EXECUTE` sobre funciones futuras en `public` siguen activas (pendiente antes de crear funciones).
- La función de cada event trigger se ha inferido por su nombre; su efecto real se valida tras A-4 y A-5b.
- Los event triggers reales de Supabase pueden actuar sobre el DDL de A-4 y A-5b: las comprobaciones posteriores validan el estado final real, no la simulación.
- La Data API sigue habilitada hasta que se decida §5.1; la barrera verificable son los privilegios y RLS.
- La propiedad de las tablas queda en `postgres`; un rol de migración dedicado es una decisión pendiente.
- El acceso de Supavisor con roles propios (opción B) está por verificar.
