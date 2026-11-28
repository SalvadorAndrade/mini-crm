# Runbook — servidor propio con Docker Compose

**Estado:** [Sprint 013](../planning/sprints/sprint-013.md). Probado el 2026-11-11 en dos VM Ubuntu 24.04 limpias
([evidencia](../testing/sprint-013-evidence.md#t-6--instalación-en-vm-linux-limpia-2026-11-11)): instalación,
flujo crítico por webhooks, reinicio del servidor, actualización y rollback, y respaldo → restauración en la otra VM.

**Límite de portabilidad: la autenticación.** El CRM, su base de datos, las migraciones, los webhooks, el respaldo y la
restauración son portables y están probados. **El login no lo es todavía:**
- La app autentica con Supabase Auth: necesita `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` de un proyecto Supabase.
- Las cuentas (`auth.users`) y el hook de la allowlist viven en ese proyecto, no en la base de este servidor. El
  respaldo de §4 no incluye las cuentas.
- Un servidor propio sin Supabase sirve la API, los webhooks y los health checks, pero nadie puede iniciar sesión en la
  interfaz.
- Autoalojar Auth (GoTrue, proxy con TLS y SMTP) queda pospuesto (decisión del 2026-11-11, plan §4). Su compatibilidad
  ya se probó (evidencia, fase 1) y los requisitos para restaurarlo están en §5.2.

## 1. Requisitos
- Linux con Docker Engine y el plugin Compose v2.
- 2 vCPU, 2 GB de RAM y 20 GB de disco: con eso se probó. En reposo, la app usa ~110 MiB, PostgreSQL ~52 MiB y el
  sistema completo ~410 MiB. El build de la imagen es lo más pesado: ~3 min en la VM.
- Probado con los paquetes de Ubuntu 24.04: `docker.io` 29.1, `docker-compose-v2` 2.40 y `docker-buildx` 0.30.
  `docker-buildx` es necesario porque los Dockerfile usan BuildKit.
- Puertos públicos: solo los de un proxy inverso con TLS delante de la app (por ejemplo Caddy o nginx; no incluido).
  PostgreSQL nunca se publica, y la app escucha en `127.0.0.1`.

## 2. Roles de PostgreSQL (D-6)

| Rol | Uso | Privilegios |
|---|---|---|
| `POSTGRES_USER` (superusuario) | Inicializar el volumen, respaldar y restaurar | Todos; ni la app ni las migraciones lo usan |
| `crm_owner` | `migrate`: migraciones y grants | Dueño de la base, del esquema `public` y de todas las tablas |
| `crm_app` | La aplicación | Solo DML según `docker/db/app-grants.sql`. Sin DDL, sin `TRUNCATE` ni borrado de actividades, sin tocar disparadores, sin cambiar `users.role` |

- Los roles se crean **solo en el primer arranque de un volumen vacío** (`docker/db/init/10-roles.sh`), con las
  contraseñas de `.env`.
- **Sin contraseñas de desarrollo.** `compose.yaml` no tiene valores por defecto para `POSTGRES_PASSWORD`,
  `CRM_OWNER_PASSWORD` ni `CRM_APP_PASSWORD`: si falta una, Compose no arranca. Además, la imagen de la base
  (`docker/db/check-env.sh`) se niega a arrancar, antes de inicializar y en cada arranque, si una contraseña:
  - tiene menos de 16 caracteres;
  - parece un marcador de posición (`change_me`, `local_only`, `password`, el nombre de un rol…);
  - coincide con otra de las tres.

  Nunca imprime los valores. Los smoke tests generan contraseñas desechables en cada ejecución. Esto evita los valores
  previsibles, pero no sustituye a la custodia de `.env` (`chmod 600`, fuera del repositorio).
- Cambiar después `CRM_*_PASSWORD` en `.env` no cambia los roles. Para rotar una contraseña:
  1. `docker compose exec db psql -U "$POSTGRES_USER" -d crm -c "alter role crm_app password '<nueva>'"`, desde una
     sesión que no guarde historial.
  2. Actualizar `.env`.
  3. `docker compose up -d app`.
- Cada tabla nueva de una migración debe añadirse a `docker/db/app-grants.sql`. `compose-smoke.sh` falla si `crm_app`
  no puede leer una tabla de `public`.

## 3. Instalación
**1. Docker** (Ubuntu 24.04; en otra distribución, Docker Engine con Compose v2 y buildx):
```sh
sudo apt-get update && sudo apt-get install -y docker.io docker-compose-v2 docker-buildx
sudo usermod -aG docker "$USER"     # cerrar sesión y volver a entrar para que aplique
```

**2. Código.** El repositorio es privado:
- clonar con una *deploy key* de solo lectura;
- o copiar un paquete de la versión (`git archive --prefix=mini-crm/ -o crm-<sha>.tar.gz <sha>` en un equipo
  con acceso, después `scp` y `tar -xzf`). Es lo que se hizo en la prueba.

**3. `.env`** (nunca versionado ni copiado fuera del servidor):
```sh
cd mini-crm
umask 077 && cp .env.example .env && chmod 600 .env
for v in POSTGRES_PASSWORD CRM_OWNER_PASSWORD CRM_APP_PASSWORD; do sed -i "s/^$v=\$/$v=$(openssl rand -hex 24)/" .env; done
for v in CRM_WEBHOOK_SECRET_CRISP CRM_WEBHOOK_SECRET_SIGNUP CRM_WEBHOOK_SECRET_PURCHASE; do sed -i "s/^$v=\$/$v=$(openssl rand -hex 32)/" .env; done
```
Después hay que editar a mano:
- `APP_VERSION`: la versión, por ejemplo el SHA corto.
- `APP_URL`: el origen público.
- `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`, si habrá login (ver «Límite de portabilidad» arriba).

Los tokens de webhook se copian, por un canal seguro, a las credenciales de n8n que apunten a este servidor.

**4. Arranque.** Primero se construye, para que `up` no reconstruya ni recree la base después:
```sh
docker compose --profile tools build               # imágenes de db, migrate y app
docker compose up -d --wait db                     # primer arranque: crea crm_owner y crm_app
docker compose --profile tools run --rm migrate    # migraciones y grants de crm_app
docker compose up -d --wait --no-build app
curl -fsS http://127.0.0.1:3000/api/health && curl -fsS http://127.0.0.1:3000/api/health/db
```

**5. Verificación del flujo crítico, sin login** (datos sintéticos `[syn]`/`example.test`; solo estados e IDs):
```sh
set -a; . ./.env; set +a
docker run --rm --network host -v "$PWD/scripts:/s:ro" -e CRM_WEBHOOK_BASE_URL=http://127.0.0.1:3000 \
  -e CRM_WEBHOOK_SECRET_SIGNUP -e CRM_WEBHOOK_SECRET_PURCHASE -e CRM_WEBHOOK_SECRET_CRISP \
  node:24.22.1-alpine node /s/commerce-webhook-check.mjs
```
Comprueba:
- el alta y su repetición;
- la conversación de Crisp que crea la oportunidad;
- la compra en revisión, confirmada y ganada, y la idempotencia en paralelo;
- los errores 400, 401, 415 y 422.

Deja datos sintéticos en la base: en un servidor que vaya a usarse de verdad, hacerlo antes de cargar datos reales o
no hacerlo.

## 4. Respaldo
```sh
./scripts/backup.sh /ruta/segura/respaldos     # por defecto ./backups (ignorado por Git)
```
- Ejecuta `pg_dump --format=custom` de la base completa: datos, esquema, dueños y grants; con GoTrue, también `auth`.
- **No incluye:**
  - los roles ni otros objetos globales (los crea la inicialización del destino, §5.2);
  - los secretos de `.env`, como contraseñas, tokens de webhooks y, en la fase 2, `GOTRUE_JWT_SECRET`, que se custodian
    por separado.
- Lo da por bueno solo si se cumple todo esto:
  - `pg_dump` termina sin error y el archivo no está vacío;
  - `pg_restore --list` lee el **índice** del archivo y este contiene datos de tablas;
  - se escribe el SHA-256 en `<archivo>.sha256`.
- Archivos con permisos `600` en un directorio `700`. Un respaldo fallido no deja archivos.
- **Estas comprobaciones no demuestran que el respaldo se pueda recuperar:**
  - `pg_restore --list` solo lee el índice (TOC): no descomprime los bloques de datos, no ejecuta SQL, no comprueba
    dependencias ni roles y no equivale a una restauración.
  - **La evidencia definitiva** es restaurar en una instancia independiente y comparar después (§5): huella de cada
    tabla igual a la del origen, permisos de `crm_app`, disparadores y la app respondiendo sobre la base restaurada.
  - `compose-smoke.sh` lo hace en cada CI con datos sintéticos. En un servidor real, quien opere debe ensayar la
    restauración de un respaldo real periódicamente en una instancia aparte; si no, un respaldo no está probado.
- **Contiene datos personales:** guardarlo fuera del repositorio y copiarlo fuera del servidor. Decidir dónde y con qué
  frecuencia es tarea de quien opere el servidor.
- Un respaldo en el mismo disco no protege contra la pérdida del servidor.

## 5. Restauración (solo en una base nueva y vacía)
```sh
# Servidor o proyecto nuevo: volumen vacío, roles creados, SIN ejecutar migrate.
docker compose up -d --wait db
./scripts/restore.sh /ruta/crm-AAAAMMDDTHHMMSSZ.dump
docker compose up -d --wait app
```
1. Comprueba el SHA-256 contra `<archivo>.sha256`. Si falta o no coincide, se niega.
2. **Se niega si la base destino tiene cualquier tabla o esquema propio:** nunca sobrescribe datos.
3. **Se niega si falta algún rol que el archivo necesita** (dueños, grants, privilegios por defecto y políticas), antes
   de tocar nada.
4. Ejecuta `pg_restore` en **una sola transacción** como superusuario: o restaura todo o nada.
5. Imprime la huella de cada tabla (`scripts/db-fingerprint.sh`). **Esta comparación es la verificación:** la huella
   debe coincidir con la del origen tomada justo antes del respaldo, sin escrituras entre medias. En un servidor en uso,
   las tablas que reciben escrituras pueden diferir; para una prueba exacta, tomar la huella y el respaldo en una
   ventana sin tráfico.

**Restaurar sobre la base en uso no está soportado:** es una operación destructiva. Si hiciera falta, se restaura en
una instancia nueva y se cambia el tráfico a ella; el volumen anterior se conserva hasta comprobar la nueva.

### 5.1 Límites de las garantías
**SHA-256:**
- **Qué detecta:** corrupción accidental o truncamiento del archivo entre el respaldo y la restauración (disco, copia,
  transferencia).
- **No garantiza autenticidad ni origen:** el hash está junto al archivo, así que quien pueda modificar el respaldo
  también puede reescribir el `.sha256`. Un hash correcto solo dice que el archivo no cambió *respecto de ese `.sha256`*.
- Para protegerse contra una modificación intencionada hace falta:
  - guardar el hash fuera de banda (otro sistema, o el registro de operaciones);
  - o firmar el archivo (por ejemplo, minisign, age o GPG con una clave fuera del servidor).

  Cualquiera de las dos es decisión de quien opere el servidor y no forma parte de este sprint.
- **Tampoco cifra:** el volcado está en claro y contiene datos personales.
- **Tampoco valida el contenido:** un volcado de una base ya dañada tiene un hash correcto.

**Restauración en una sola transacción:**
- **Es atómica solo dentro de esta base.** Los roles y otros objetos globales no viajan en el volcado. Los secretos de
  `.env` tampoco. Las contraseñas de los roles son las del `.env` del destino, no las del origen.
- **Recupera el estado del momento del respaldo:** lo escrito después se pierde. No es recuperación a un punto en el
  tiempo.
- El volcado de `pg_dump` es coherente dentro de la base, pero no con sistemas externos; por ejemplo, n8n puede
  reenviar eventos posteriores, que la deduplicación absorbe.
- **Mantiene bloqueos sobre todos los objetos** durante toda la restauración. Con muchos objetos, como el esquema `auth`
  en la fase 2, puede requerir subir `max_locks_per_transaction`. No admite restauración en paralelo (`-j`).
- **Que no haya errores no prueba que la app funcione** sobre los datos: por eso se comparan las huellas y se comprueban
  `crm_app`, los disparadores y la salud de la app.
- **Versiones:** el destino necesita PostgreSQL 17 o superior, y en la fase 2 la misma versión de GoTrue o una
  posterior.

### 5.2 Roles y dependencias, incluido Auth cuando se autoaloje (T-3, pospuesto por D-8)
- **Hoy:** el archivo necesita `crm_owner` y `crm_app`, creados por `docker/db/init/10-roles.sh` al arrancar el `db` del
  destino. `restore.sh` lo comprueba (paso 3).
- **Para recuperar también `auth` cuando se autoaloje (T-3), el procedimiento debe cumplir esto:**
  1. **Rol `supabase_auth_admin`:** la inicialización del destino lo crea, igual que hoy `crm_owner` y `crm_app`. Es el
     dueño de `auth`: sin él, `restore.sh` se niega en el paso 3.
  2. **Orden:** en el destino solo arranca `db` hasta terminar la restauración. Si GoTrue arranca antes, aplica sus
     migraciones y la base deja de estar vacía, así que `restore.sh` se niega. Después se arrancan GoTrue (sus
     migraciones ya constan en `auth.schema_migrations`), la app y el proxy.
  3. **Esquema `auth` vacío creado por la inicialización:** chocaría con el `CREATE SCHEMA auth` del volcado y con el
     paso 2. T-3 debe elegir entre dos opciones y probarla:
     - que la inicialización solo cree el rol y GoTrue cree el esquema;
     - o que `restore.sh` acepte un esquema `auth` vacío del rol esperado y omita esa entrada del índice.
  4. **Hook de la allowlist:** `public.crm_before_user_created` y su `grant` a `supabase_auth_admin` viajan en el
     volcado. La variable de GoTrue que lo referencia vive en `.env`.
  5. **Extensiones:** si las migraciones de GoTrue crean extensiones, el volcado incluye su `CREATE EXTENSION`, que
     ejecuta el superusuario. Deben existir en `postgres:17-alpine`; se comprobará en T-3.
  6. **`GOTRUE_JWT_SECRET` no está en la base:**
     - Si el destino usa otro secreto, las cuentas y contraseñas restauradas siguen sirviendo, pero las sesiones
       abiertas se invalidan y la clave pública se vuelve a generar.
     - Conservar el secreto (custodiado fuera del servidor) evita que se cierren las sesiones.
  7. **Evidencia de T-3/T-6:** restaurar con `auth`, comparar las huellas también de `auth.users`, y hacer login con una
     cuenta restaurada (plan §8).

## 6. Actualización y rollback de versión
```sh
./scripts/backup.sh /ruta/segura/respaldos               # siempre antes de actualizar
# Código nuevo (git pull o paquete nuevo) y APP_VERSION=<nueva> en .env
docker compose --profile tools build migrate app
docker compose --profile tools run --rm migrate
docker compose up -d --wait --no-build app
```
- **Construir antes y arrancar con `--no-build`:** `up --build app` también reconstruye la imagen de la base y **recrea
  su contenedor**, lo que corta la base unos segundos. Pasó en la prueba; los datos están en el volumen y no se pierden.
- La imagen queda etiquetada `mini-crm:<APP_VERSION>`.
- **Rollback de la app:** `APP_VERSION=<anterior> docker compose up -d --wait --no-build app`. La imagen anterior sigue en
  el servidor: no borrar etiquetas antiguas hasta validar la nueva (`docker image ls mini-crm`).
- **El esquema no se revierte:** las migraciones son aditivas y se corrigen hacia adelante
  ([modelo de datos §7](../architecture/modelo-datos.md)).
- Si una migración dejara la base inutilizable, se restaura el respaldo previo **en una instancia nueva** (§5).

## 7. Reinicio y persistencia
- `db` y `app` tienen `restart: unless-stopped`: vuelven solos tras un reinicio del servidor o de Docker (AC-OPS-01).
  Probado en la VM: tras apagarla y arrancarla, la app respondía `/api/health/db` 200 al primer intento, con los mismos
  datos. El servicio `docker` de Ubuntu queda habilitado al instalarlo.
- Los datos viven en el volumen `db-data`. `docker compose down` los conserva.
- **`docker compose down -v` borra la base:** no usarlo nunca en un servidor.

## 8. Riesgos de pérdida de datos

| Riesgo | Medida |
|---|---|
| `down -v` o `docker volume rm` | No usarlos en el servidor. Respaldo previo a cualquier mantenimiento |
| Disco lleno | Vigilar el espacio; los respaldos van fuera del servidor |
| Restaurar sobre datos vivos | `restore.sh` lo impide |
| Respaldo que no se puede recuperar | `backup.sh` solo comprueba que se escribió y que su índice se lee (`pg_restore --list`); no basta. La prueba es restaurar en una instancia nueva y comparar las huellas (§4, §5); `compose-smoke.sh` lo hace en cada CI con datos sintéticos, y en el servidor hay que ensayarlo periódicamente |
| Respaldo modificado intencionadamente | El SHA-256 junto al archivo no lo detecta (§5.1): guardar el hash fuera de banda o firmar el archivo |
| Arranque con contraseñas de desarrollo | Compose las exige y la imagen de la base rechaza las débiles o de ejemplo (§2) |
| Respaldos solo en el servidor | Copiarlos fuera |
