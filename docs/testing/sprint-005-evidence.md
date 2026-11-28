# Sprint 005 — evidencia: receptor idempotente de Crisp

**Rama:** `feature/005-receptor-crisp` (desde `main` @ `a10a96c`). **Plan:** `docs/planning/sprints/sprint-005.md` (pull request).
Solo datos sintéticos (`[syn] …`, `example.test`, teléfonos ficticios `+1 555 01xx`, sesiones `syn-<run>-`).

## Entregado

- `POST /api/webhooks/crisp` (`src/app/api/webhooks/crisp/route.ts`): orden credencial → transporte → contrato → efectos.
- Dominio `src/integrations/`: `webhook-http.ts` (Bearer en tiempo constante, 64 KiB, UTF-8 estricto), `crisp-payload.ts`
  (contrato §1, clave de idempotencia, minimización), `crisp.ts` (transacción única, identidad, oportunidad), `failures.ts`.
- Migración aditiva `drizzle/0004_crisp_webhook.sql`: `opportunities.crisp_session_id` con `UNIQUE` y
  `CHECK ((source = 'crisp') = (crisp_session_id is not null))`; tablas `integration_events` (`UNIQUE(source, idempotency_key)`)
  e `integration_failures`. Ningún dato existente choca con el `CHECK` (no hay oportunidades `crisp`).
- Permisos Supabase: `docs/operations/sql/sprint-005-app-grants.sql` y su comprobación `sprint-005-app-grants-check.sql`
  (`crm_poc_app`: eventos `SELECT/INSERT/UPDATE`; fallos solo `INSERT`; RLS; sin privilegios para roles de la Data API).
- Script reproducible `scripts/crisp-webhook-check.mjs` (local, Docker o URL de evaluación; HTTPS fuera de loopback).
- Variable `CRM_WEBHOOK_SECRET_CRISP` en `compose.yaml` y `.env.example`; vacía o corta → 503.

## Decisiones de implementación

| ID | Decisión | Motivo |
|---|---|---|
| D-005-1 | Variante B de DC-14 (Bearer ≥ 32 bytes). Cambiar a HMAC solo afecta a `webhook-http.ts`. | P-15 se verifica en el Sprint 006 con n8n. |
| D-005-2 | `payload_minimized` guarda IDs, estados y **qué** campos de contacto llegaron, nunca sus valores. | Minimización; P-09 sigue abierto. |
| D-005-3 | Tipos incorrectos → 400; correo o teléfono mal formados de la `meta` de Crisp se descartan y se nombran en `ignored_fields`. | Un dato basura de Crisp no debe bloquear el alta. |
| D-005-4 | Otra pulsación de una conversación ya vinculada no crea fila de evento; responde `duplicate` con el evento original. | Modelo §3: un duplicado no crea fila. |
| D-005-5 | Un contacto existente no recibe identificadores nuevos desde Crisp. | Evita reasignaciones; sin fusión (Esp. §6). |
| D-005-6 | `external_account_id` solo en el evento (y solo si `found`); `contacts.external_account_id` llega con signup (Sprint 007). | Alcance del sprint. |
| D-005-7 | 401 no escribe en `integration_failures`; 400/413/415/422/500 sí, sin payload y con hash de la clave. | Contrato §0: 401 sin efectos. |
| D-005-8 | Título `Crisp: <nombre>`; sin nombre, correo o teléfono, el contacto se llama «Contacto de Crisp». | `display_name` es obligatorio. |
| D-005-9 | `/api/webhooks/*` queda fuera del proxy de sesión de Supabase. | El webhook autentica al emisor, no una sesión. |
| D-005-10 | `data.insights` opcional (extracción de OpenAI en n8n) → snapshot `opportunities.crisp_insights` + `crisp_website_id` (migración `0005`), solo al crear; inválido → se ignora entero (`ignored_fields`), nunca bloquea el alta; `payload_minimized` solo guarda `insights: true\|false`. | [Catálogo §5–§6](../integrations/source-system-api-catalog.md#6-extracción-con-openai-contrato-opcional-de-insights): snapshot comercial; saldo, compras y estado se consultan bajo demanda. |
| D-005-11 | `scripts/http-read.sh`: GET/HEAD de solo lectura a hosts permitidos (n8n, Crisp, Render, Supabase, localhost); la API key de n8n solo desde un archivo local 600 y solo hacia `/api/v1` de n8n. | Consultas de desarrollo sin abrir `curl` genérico en los permisos. |

## Pruebas ejecutadas (2026-11-04, local, Node 24.22.1, PostgreSQL 17)

| Prueba | Resultado |
|---|---|
| `npm run lint` | 0 errores (1 aviso previo en `eslint.config.mjs`) |
| `npm run typecheck` | OK |
| `npm test` | 13 archivos, 131 pruebas OK (incluye `crisp-payload.test.ts`, `webhook-http.test.ts`) |
| `npm run test:integration` | 9 archivos, 140 OK + 1 todo; `crisp.int.test.ts`: 19/19 como `crm_app_test` con RLS |
| Mutación: reintento desactivado | Fallan las 2 pruebas de concurrencia (misma conversación y mismo contacto nuevo): las pruebas detectan la carrera |
| `npm run db:check` / `npm run build` | OK |
| Docker Compose limpio (`0000`–`0004` por el contenedor `migrate`) + `crisp-webhook-check.mjs` | 11/11 OK; logs del contenedor sin correos, teléfonos, nombres ni token |
| `e2e/exposure.spec.ts` contra el build de producción | 6/6 OK (webhook sin credencial: solo `{status}`; `GET` → 405) |

## Ampliación: snapshot de la conversación (2026-11-04, local)

| Prueba | Resultado |
|---|---|
| `npm run lint` / `typecheck` / `db:check` / `build` | 0 errores (1 aviso previo) / OK / OK / OK |
| `npm test` | 15 archivos, 176 OK (`crisp-insights.test.ts` 14, contrato +2, `http-read.test.mjs` 29 sin red) |
| `npm run test:integration` | 9 archivos, 143 OK + 1 todo; nuevas: snapshot y empresa explícita, empresa inferida e `insights` inválido, `CHECK` en oportunidad manual |
| `./scripts/auth-e2e.sh docker` (incluye `0005` por el contenedor `migrate`) | PASS: auth 18 + 1, CRM 8, seguimientos 8, **panel Crisp 3** (enlace, «(inferido)», estado vacío, axe y sin scroll a 1440/1024/375), shell 5 |

## Cobertura de criterios

AC-CRP-01 (alta en `nueva`, origen `crisp`, responsable si el operador es usuario activo), AC-CRP-02 (3 repeticiones y
8 en paralelo → una fila y una oportunidad), AC-CRP-03 (conversación vinculada, también `perdida`), AC-CRP-04 (otra
conversación, mismo contacto), AC-CRP-05 (`error`/`not_found`/`skipped`), AC-CRP-06 (401 sin efectos), AC-CON-02
(contacto nuevo concurrente → uno solo) y AC-CON-03 (`needs_review` sin fusión ni reasignación): `src/integrations/crisp.int.test.ts`.

## Publicación (procedimiento y registro)

Destino verificado (solo lectura): Supabase `supabase-project-placeholder`. Cambios aditivos: `0004` crea tablas, una columna,
índices únicos y un `CHECK`; `0005` añade dos columnas anulables y un `CHECK`. Ninguna toca filas existentes. Sin
respaldo completo si se aprueba la corrección del pull request (cambio rutinario).

| # | Quién | Paso | Comprobación |
|---|---|---|---|
| 1 | responsable del proyecto | Merge de los pull request (corregido) y #29 (`deny` local sobre `gh pr merge`) | CI verde sobre el HEAD |
| 2 | Agente | `docs/operations/sql/sprint-005-precheck.sql` (solo lectura) | p1–p5 `ok` |
| 3 | responsable del proyecto | Desde `main` fusionado: `DATABASE_URL="$(cat ~/.config/mini-crm/supabase-admin.url)" npm run db:migrate` (una vez; aplica `0004` y `0005`) | «migrations: up to date» |
| 4 | Agente (responsable del proyecto: `sprint-005-app-grants.sql`, requiere `postgres`; el MCP es de solo lectura) | `sprint-005-postcheck.sql`; `sprint-005-app-grants.sql`; `sprint-005-app-grants-check.sql` y `sprint-003-app-grants-check.sql` | s1–s6 `ok`; permisos y RLS en verde |
| 5 | responsable del proyecto | `CRM_WEBHOOK_SECRET_CRISP` en Render y en la credencial de n8n ([README de n8n §3](../../integrations/n8n/README.md#contratos-y-reglas-de-seguridad)); despliegue manual del SHA fusionado | Render `Live` con ese SHA |
| 6 | Agente | `./scripts/http-check.sh render /api/health /api/health/db` y el E2E de exposición del webhook | 200; sin credencial → 401 |
| 7 | responsable del proyecto | `CRM_WEBHOOK_BASE_URL=https://crm.example.test CRM_WEBHOOK_SECRET_CRISP="$(pbpaste)" node scripts/crisp-webhook-check.mjs` | 11/11; crea solo datos sintéticos |

**Ejecución (registro real):**

| Fecha (UTC) | Paso | Resultado |
|---|---|---|
| 2026-11-05 16:51–16:53 | 1 | pull request (`2b40428`), #29 (`00ddaf6`) y #30 (`9ceabc0`) fusionados por responsable del proyecto. CI de `main` @ `9ceabc0`: verde (las ejecuciones de `2b40428` y `00ddaf6` se cancelaron por concurrencia) |
| 2026-11-05 (antes y después de los merges) | 2 | Precheck en Supabase: p1–p5 `ok` (4 migraciones, última `0003`; 1 oportunidad y 1 contacto, ninguna `source = 'crisp'`) |
| 2026-11-05 | 3 | responsable del proyecto, desde su terminal administrativa: `npm run db:migrate` → «migrations: up to date». No se repite |
| 2026-11-05 | 4a | Postcheck (`77346283…`) por Supabase MCP como `supabase_read_only_user` (`transaction_read_only = on`): s1–s6 `ok`. 6 migraciones; `0004` = `ecfcf85c…` y `0005` = `9a839552…`, iguales al SHA-256 de `drizzle/0004_crisp_webhook.sql` y `drizzle/0005_crisp_insights.sql`; `created_at` = `when` de `_journal.json` |
| 2026-11-05 | 4b | Datos previos intactos: 1 oportunidad y 1 contacto (igual que el precheck), 0 con `source = 'crisp'`; `integration_events` y `integration_failures` vacías |
| 2026-11-05 | 4c | `sprint-003-app-grants-check.sql` (`58158ca9…`): sin excepción → permisos, RLS y triggers de 003 intactos |
| 2026-11-05 | 4d | **`sprint-005-app-grants.sql` (`1c133fff…`) sin aplicar:** el MCP es de solo lectura (no es `postgres` ni miembro). Estado actual con `has_table_privilege`: ningún privilegio en `integration_events`/`integration_failures` para `anon`, `authenticated`, `service_role` ni `crm_poc_app`; RLS desactivada y sin políticas. Sin exposición por la Data API, pero el receptor fallará hasta aplicar los permisos. `sprint-005-app-grants-check.sql` no se ejecuta: fallaría por diseño antes de 4d |
| 2026-11-05 | 4d | responsable del proyecto aplica `sprint-005-app-grants.sql` como `postgres` desde su terminal administrativa. No se repite |
| 2026-11-05 | 4e | `crm_poc_app` (`has_table_privilege`): `integration_events` = `SELECT,INSERT,UPDATE`; `integration_failures` = `INSERT`. RLS activada en ambas, con una única política `crm_app_<tabla>` para `crm_poc_app` |
| 2026-11-05 | 4f | `sprint-005-app-grants-check.sql` (`5b503c86…`) y `sprint-003-app-grants-check.sql` (`58158ca9…`): sin excepción (el MCP no muestra el `NOTICE`; un fallo habría devuelto `ERROR`) |
| 2026-11-05 | 4g | `anon`, `authenticated` y `service_role`: 0 privilegios sobre tablas, vistas y secuencias de `public` (barrido completo con `has_table_privilege`/`has_sequence_privilege`). Datos: 6 migraciones, 1 oportunidad, 1 contacto, 0 de Crisp, sin cambios |
| 2026-11-05 21:02 | 5 | responsable del proyecto crea `CRM_WEBHOOK_SECRET_CRISP` en Render y despliega a mano. Render MCP: `SERVICE_OR_DEPLOYMENT_ID_REDACTED`, commit `9ceabc04b124…` (merge del pull request), `live`, `trigger: manual`, terminado 21:02:56 UTC; el anterior (`7a50fd4`) queda `deactivated` |
| 2026-11-05 | 6a | `./scripts/http-check.sh render …`: `/api/health` 200 `{"status":"ok"}`; `/api/health/db` 200 `{"status":"ok"}`; `/login` 200; `/app/seguimientos` 307 → `/login` |
| 2026-11-05 | 6b | `POST /api/webhooks/crisp` con `{}`: sin credencial → 401 `{"status":"unauthorized"}`; con `Bearer` inválido → 401. Un 401 (no 503) confirma que el secreto está configurado |
| 2026-11-05 | 6c | `E2E_BASE_URL=https://crm.example.test npx playwright test e2e/exposure.spec.ts`: 6/6 (sin secretos en respuestas, webhook sin credencial sin efecto, `GET` → 405, sin source maps) |
| 2026-11-05 | 6d | Sin efectos en la base tras 6a–6c: `integration_events` 0, `integration_failures` 0, 1 oportunidad, 1 contacto |
| — | 7–8 | Pendiente: `crisp-webhook-check.mjs` (responsable del proyecto, crea solo datos sintéticos) e importación/prueba de «Datos CRM» en n8n |

Paso 4d (responsable del proyecto, una vez; el script es idempotente):

```sh
psql "$(cat ~/.config/mini-crm/supabase-admin.url)" -v ON_ERROR_STOP=1 -f docs/operations/sql/sprint-005-app-grants.sql
```

Resultado esperado: `BEGIN`, `REVOKE`/`GRANT`/`ALTER TABLE`/`DROP POLICY`/`CREATE POLICY` y `COMMIT`, sin `ERROR`.

Precheck y postcheck validados contra PostgreSQL 17 local con `0000`–`0005`: el postcheck da 8/8 `ok`; el precheck
marca correctamente como no aplicables las filas que dependen de que `0004` no esté aplicada. `p5` (rol `crm_poc_app`)
solo existe en Supabase.

## Idempotencia y trazabilidad con fallos de Crisp u OpenAI (2026-11-04)

| ID | Decisión |
|---|---|
| D-005-12 | `data.processing` opcional: `insights_status` (`ok` \| `skipped` \| `error` \| `invalid`) y `crisp_errors` (`meta`, `messages`). Se guarda en `payload_minimized` (solo estados); inválido se ignora y se nombra en `ignored_fields`. |

Pruebas (`crisp.int.test.ts`, 24/24, como `crm_app_test` con RLS):
- **OpenAI caído:** primera pulsación sin `insights`, 2 reintentos del nodo HTTP con el mismo `event_id`, una nueva
  pulsación ya con `insights` y 4 pulsaciones concurrentes con `event_id` distintos → **1 evento, 1 oportunidad,
  1 contacto**. El snapshot es el de la primera pulsación (D-005-4); se conserva `crisp_session_id`.
- **Trazabilidad:** `payload_minimized` registra `processing` (por ejemplo `skipped` con `["meta","messages"]`) sin texto.
  Una petición rechazada (400) deja una fila en `integration_failures` con código y estado, sin payload ni datos
  personales (sin `session_id`, no hay clave que resumir: `idempotency_key_hash` nulo).
- Los fallos de Crisp u OpenAI **no** son errores del CRM: el evento llega y la oportunidad se crea. Lo único que
  detiene la ejecución en n8n es que el CRM no responda; esa ejecución queda en el workflow de errores de la instancia.
