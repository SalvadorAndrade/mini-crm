# Arranque local y alternativo

## Requisitos
- Node.js 24 LTS (versión exacta en `.nvmrc`; `fnm use` o `nvm use`). `package.json` exige `>=24 <25`.
- npm (lockfile `package-lock.json`; instalar siempre con `npm ci`).
- Docker con Compose v2 para PostgreSQL local y el despliegue alternativo.

## Comandos
| Comando | Qué hace |
|---|---|
| `npm ci` | Instalación determinista |
| `npm run dev` | Servidor de desarrollo en `http://localhost:3000` |
| `npm run lint` / `npm run typecheck` | ESLint (config Next) / `tsc --noEmit` |
| `npm test` | Vitest (unitarias) |
| `npm run build` / `npm start` | Build de producción / servidor |
| `npx playwright install chromium` y `npm run test:e2e` | E2E contra `npm start` (requiere build previo) |
| `npm run db:check` | Consistencia de migraciones (`drizzle-kit check`) |
| `npm run db:generate` | Genera migración SQL desde `src/db/schema.ts` (revisar antes de commitear) |
| `npm run db:migrate` | Aplica migraciones de `drizzle/` contra `DATABASE_URL`; **nunca automático en despliegues** |
| `./scripts/compose-smoke.sh` | Build Compose (con contraseñas desechables; comprueba que sin contraseñas o con contraseñas débiles no arranca), `/api/health`, migraciones (también desde otro directorio), roles y mínimo privilegio de `crm_app`, política de reinicio y puerto en loopback, `/api/health/db` con base activa, congelada y eliminada, persistencia tras recrear el contenedor de la base, recuperación sin reiniciar la app, y respaldo → restauración en una base nueva con datos idénticos (y rechazo sobre una base con datos, un archivo alterado o un destino sin los roles necesarios); limpia al terminar |
| `./scripts/backup.sh [dir]` / `./scripts/restore.sh <archivo>` / `./scripts/db-fingerprint.sh` | Respaldo verificado, restauración solo en una base vacía y huella de datos ([servidor-docker.md](servidor-docker.md)) |
| `./scripts/pooler-smoke.sh` | `/api/health/db` a través de pgbouncer en modo transacción con `DB_PREPARE=false` (perfil `pooler`); no sustituye la verificación con el pooler de Supabase |

## Docker Compose
```sh
cp .env.example .env            # obligatorio: rellenar POSTGRES_PASSWORD, CRM_OWNER_PASSWORD y CRM_APP_PASSWORD (openssl rand -hex 24, distintas)
docker compose up --build -d --wait app
curl http://localhost:3000/api/health      # liveness: {"status":"ok"}
curl http://localhost:3000/api/health/db   # base de datos: 200 {"status":"ok"} o 503 {"status":"unavailable"}
docker compose --profile tools run --rm migrate   # migraciones y grants de crm_app
docker compose down             # añadir -v para borrar el volumen de datos
```
Servicios:
- `db`: postgres:17-alpine con el script de roles incorporado (`docker/db/Dockerfile`), volumen `db-data`, sin puerto publicado, `restart: unless-stopped`. Al iniciar un volumen vacío crea `crm_owner` y `crm_app` (`docker/db/init/10-roles.sh`).
- `app`: imagen standalone Node 24 etiquetada `mini-crm:<APP_VERSION>`, usuario no root, healthcheck HTTP, `restart: unless-stopped`. Publicada solo en `127.0.0.1` (`APP_BIND`) y conectada como `crm_app`.
- `migrate`: perfil `tools`, se ejecuta solo bajo demanda. Como `crm_owner` aplica las migraciones y `docker/db/app-grants.sql`.

Roles: el superusuario (`POSTGRES_USER`) solo inicializa y respalda; ver [servidor-docker.md](servidor-docker.md).

Contraseñas:
- No tienen valor por defecto. Sin ellas Compose no arranca, y la base rechaza las cortas, las de ejemplo o las
  repetidas (`docker/db/check-env.sh`).
- Los smoke tests generan las suyas en cada ejecución.
- Un volumen local creado antes con otras contraseñas no las adopta. Se recrea con `docker compose down -v`, solo en
  local. El perfil `pooler` añade `pgbouncer` (modo transacción, imagen con versión fijada) y `app-pooler` (puerto `POOLER_APP_PORT`, por defecto 3001).

## Variables de conexión
| Variable | Por defecto | Uso |
|---|---|---|
| `DB_PREPARE` | `true` | `false` detrás de un pooler en modo transacción |
| `DB_POOL_MAX` | `5` | Conexiones por proceso; `1` en serverless |
| `DB_CONNECT_TIMEOUT_S` | `10` | Tiempo máximo para abrir una conexión |

Valores no válidos hacen fallar la conexión; `/api/health/db` responde entonces 503. El endpoint corta a los 2 s ante consultas o conexiones que no responden y registra `timeout`, `not_configured` o un código de error permitido (sin credenciales ni mensajes de conexión).

## Base de datos y migraciones
- Este repositorio es una línea base independiente; las migraciones incluidas están destinadas a crear el esquema actual en una base de datos nueva.
- No son una actualización directa para bases de datos de instalaciones anteriores. El cambio al contrato `external_account_id` requiere una estrategia específica de migración y compatibilidad para integrar una base anterior; esta copia no la incluye.
- `db:migrate` aplica las entradas versionadas en `drizzle/` y registra su ejecución en `drizzle.__drizzle_migrations`.
- `migrate.mjs` localiza `drizzle/` desde su propia ubicación, de modo que funciona desde cualquier directorio; si falta el journal termina con error.
- Las pruebas y migraciones locales usan PostgreSQL local. Render ya utiliza Supabase de evaluación; migraciones alojadas siguen requiriendo autorización individual.
- Migraciones destructivas requieren revisión y aprobación explícita.

## Fallos conocidos
- `next start` no se usa en Docker: el build Docker activa `output: "standalone"` con `NEXT_OUTPUT_STANDALONE=1`.
- npm ≥ 11.x avisa de scripts de instalación no aprobados (esbuild, unrs-resolver); no afecta al build porque usan binarios precompilados.
- El puerto 3000 debe estar libre; usar `APP_PORT` para cambiarlo en Compose.
