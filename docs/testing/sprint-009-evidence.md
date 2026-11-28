# Evidencia — Sprint 009 (conversión visible)

Plan: [sprint-009.md](../planning/sprints/sprint-009.md). Datos sintéticos únicamente; sin secretos ni datos personales.

## Local (rama `feature/009-conversion-visible`)

| Prueba | Resultado |
|---|---|
| `npm run typecheck`, `npm run lint` | OK |
| `npm test` (unitarias, incluye `format.test.ts`) | 216/216 |
| `npm run test:integration` (PostgreSQL 17, RLS como `crm_app_test`; incluye `conversion.int.test.ts`) | 180 OK, 1 todo |
| `scripts/auth-e2e.sh` (Docker + Supabase Auth; incluye `e2e/conversion.spec.ts`) | PASS: auth 18, reinicio 1, CRM 8, seguimientos 8, Crisp 3, **conversión 4**, shell 5 |

## CI y publicación (2026-11-08 UTC)

| Paso | Resultado |
|---|---|
| pull request, HEAD `d4633ce` | CI verde sin omisiones: `changes`, `hygiene`, `app`, `compose-smoke`, `auth-e2e (docker)` |
| Merge a `main` | `1b7d4e4` (árbol idéntico a `d4633ce`); CI de `main` verde en ese SHA |
| Render `SERVICE_OR_DEPLOYMENT_ID_REDACTED` | `SERVICE_OR_DEPLOYMENT_ID_REDACTED`, SHA `1b7d4e4`, `live` 23:46 |
| `http-check.sh render` | `/api/health` 200, `/api/health/db` 200, `/login` 200, `/app/pipeline` 307 → `/login` sin sesión |
| Supabase (solo conteos) | `sales` 2, `attributions` 1, `ganada` 1, contactos con alta 1 (datos sintéticos del 007): las tres pantallas tienen datos que mostrar |
| Sin migraciones | `drizzle.__drizzle_migrations` = 7, igual que el journal |

## Pendiente

- **Comprobación autenticada en la URL** (ficha de la oportunidad ganada, ficha del contacto, «Ganadas recientes») y
  ejecución de `commerce-webhook-check.mjs` contra la URL: requieren una sesión del CRM y los secretos de los webhooks,
  que no están en el entorno del agente. Las ejecuta responsable del proyecto (o responsable del producto con su acceso); con eso, el paso 5 de la demo queda
  comprobable en la URL.
