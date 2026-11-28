# Sprint 007 — evidencia: receptores de signup y compra

**Rama:** `feature/007-signup-compra` (desde `main` @ `a83ec99`). **Plan:** [sprint-007.md](../planning/sprints/sprint-007.md).
Solo datos sintéticos (`[syn] …`, `example.test`, cuentas y ventas `syn-<run>-`).

## Entregado

- `POST /api/webhooks/signup` y `POST /api/webhooks/purchase`; el flujo HTTP común (credencial → transporte → contrato →
  efectos) se extrajo a `src/integrations/webhook-route.ts` y también lo usa `/api/webhooks/crisp`.
- Dominio: `signup-payload.ts`, `purchase-payload.ts`, `event-fields.ts`, `account-identity.ts`, `signup.ts`, `purchase.ts`.
- Migración aditiva `drizzle/0006_signup_purchase.sql` ([modelo §3.4](../architecture/modelo-datos.md#34-implementado-en-el-sprint-007-migración-0006_signup_purchase)).
- Reapertura bloqueada con compra atribuida (`hasAttributedPurchase`, AC-OPP-03); la ficha oculta el formulario y lo explica.
- Historial: «registró el alta del contacto en el sistema de origen» y «atribuyó una compra».
- Permisos Supabase: `docs/operations/sql/sprint-007-app-grants.sql` y `sprint-007-app-grants-check.sql`.
- Variables `CRM_WEBHOOK_SECRET_SIGNUP` y `CRM_WEBHOOK_SECRET_PURCHASE` en `compose.yaml` y `.env.example`.
- Script `scripts/commerce-webhook-check.mjs` (local o evaluación).

## Pruebas ejecutadas (2026-11-06, local, Node 24, PostgreSQL 17 en Docker)

| Prueba | Resultado |
|---|---|
| `npm run typecheck`, `npm run lint` | 0 errores (1 aviso previo en `eslint.config.mjs`) |
| `npm test` | 18 archivos, 214/214; incluye `commerce-payload.test.ts` 11/11 |
| `npm run test:integration` (como `crm_app_test`, RLS) | 12 archivos, 176/176 (+1 `todo`): `signup.int.test.ts` 10, `purchase.int.test.ts` 17, `crisp*` sin cambios, `schema-contract` con los tipos nuevos |
| `npm run build` | rutas `/api/webhooks/{crisp,signup,purchase}` |
| `commerce-webhook-check.mjs` contra `next start` local | 12/12 (con el camino signup → Crisp → compra `won`) |
| `crisp-webhook-check.mjs` contra la misma app | all OK (sin regresión por el módulo común) |
| `e2e/exposure.spec.ts` contra la app local | 8/8 (las tres rutas: 401/503 sin credencial, `no-store`, `GET` → 405) |
| `sprint-007-app-grants.sql` en la base local | aplica sin error; la comprobación pasa privilegios y solo choca con la política local `crm_app_test_*`, que no existe en Supabase |

**Defecto encontrado por el script y corregido:** un `pending_review` repetido después de la confirmación devolvía el
resultado preliminar (`pending_review`) en lugar del vigente (`won`); la venta no se degradaba. Ahora un preliminar
responde con el resultado de la confirmación (prueba añadida en AC-PUR-03).

## Cobertura de criterios

| Criterio | Prueba |
|---|---|
| AC-SGN-01, 02 | `signup.int.test.ts` (contacto existente, nuevo, 3 repeticiones, concurrencia, conflictos, 400, 401, minimización) |
| AC-PUR-01–11 | `purchase.int.test.ts` (uno o más casos por criterio, incluidos concurrencia y `amount_mismatch`) |
| AC-OPP-03 (compra atribuida) | `purchase.int.test.ts`, caso AC-PUR-06 → `reopen` devuelve `closed` |
| Contrato §3, caso 16 (base caída) | transacción única; `503` cuando la base o el secreto no están configurados (`exposure.spec.ts`) |

## Publicación

| # | Quién | Paso | Estado (2026-11-06 UTC) |
|---|---|---|---|
| 1 | Agente | Merge del pull request a `main` con CI verde | Hecho (`1fe69a0`; `main` en `d89f245`) |
| 2 | Agente | `npm run db:migrate` (aplica `0006`) y `sprint-007-app-grants.sql` como `postgres` | Hecho ~21:05: `drizzle.__drizzle_migrations` = 7 (journal 0000–0006); `sales`, `attributions`, `contacts.external_account_id/signed_up_at` presentes |
| 3 | Agente | `sprint-007-app-grants-check.sql` y consulta de privilegios | Hecho: check sin error; `crm_poc_app` SELECT/INSERT en `attributions` (sin UPDATE/DELETE), SELECT/INSERT/UPDATE en `sales` (sin DELETE); `anon` sin SELECT; RLS activo con 1 política en `sales`, `attributions`, `contacts`, `integration_events` |
| 4 | Agente | Despliegue manual de `d89f245` | Hecho: `SERVICE_OR_DEPLOYMENT_ID_REDACTED` `live` 21:12 |
| 5 | Agente | Health y exposición contra la URL | Hecho: `/api/health` 200; `exposure.spec.ts` 8/8 con `E2E_BASE_URL`; `signup` y `purchase` → 503 `unavailable` (sin secreto configurado), `crisp` → 401 sin token |
| 6 | responsable del proyecto | `CRM_WEBHOOK_SECRET_SIGNUP` y `CRM_WEBHOOK_SECRET_PURCHASE` en Render | Hecho: redespliegue manual de `d89f245` (`SERVICE_OR_DEPLOYMENT_ID_REDACTED`, `live` 22:14); sin token → 401 (antes 503) |
| 7 | Agente | `commerce-webhook-check.mjs` contra la URL tras el paso 6 | Hecho 22:22: **12/12 OK** (run `4a63045b`), incluido el caso con Crisp |

### Resultado en la URL (2026-11-06 22:22 UTC)

`commerce-webhook-check.mjs` con `CRM_WEBHOOK_BASE_URL=https://crm.example.test` y los secretos cargados
desde un archivo local fuera del repositorio (valores no impresos). Todos los casos `ok`:

| Caso | Resultado |
|---|---|
| Signup nuevo / repetido | `processed` → `duplicate` con los mismos ids |
| Compra antes de cualquier oportunidad | `processed`, atribución `none` |
| Conversación de Crisp del mismo contacto | oportunidad creada |
| `pending_review` → confirmación | sin atribución → `won` sobre esa oportunidad |
| Misma confirmación 4× en paralelo | 4 × `duplicate`, mismos ids |
| `pending_review` tras la confirmación | `duplicate`, sigue `won` (D-007-4) |
| Sin moneda / token inválido / `text/plain` / `schema_version` 2 | 400 / 401 / 415 / 422 |

Postcheck en Supabase (MCP, solo conteos y estados del contacto sintético de la corrida):

- Contacto con cuenta (`external_account_id`) y `signed_up_at`; eventos: 1 `signup`, 1 `crisp`, 3 `purchase`, todos
  `processed` (las 5 repeticiones no crearon filas).
- 2 ventas `confirmed`, 1 atribución; la oportunidad quedó `ganada` con `won_at` = `occurred_at` de la venta y
  actividades de sistema `created`, `purchase_attributed`, `stage_changed`.
- Globales: 0 claves `(source, idempotency_key)` repetidas, 0 `external_sale_id` repetidos, 0 oportunidades con más
  de una atribución.
- `integration_failures` de la corrida: 400 `invalid_payload`, 415 y 422, sin payload (el 401 no se registra).
- Las escrituras se hicieron con `crm_poc_app` bajo RLS (grants del paso 3), así que los permisos de ejecución quedan
  comprobados.

No verificado en la URL: la ficha con sesión iniciada («Tiene una compra atribuida: no se puede reabrir»); cubierta por
`purchase.int.test.ts` y la E2E autenticada del CI.
