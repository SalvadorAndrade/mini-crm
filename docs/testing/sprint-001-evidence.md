# Evidencias — Sprint 001 (infraestructura de evaluación)

Plan: [sprint-001.md](../planning/sprints/sprint-001.md). Rama: `feature/001-infra-evaluacion`. Datos: ninguno de negocio; credenciales locales de prueba (Compose, pgbouncer) y URLs sintéticas en las pruebas.

## A. Preparar (PR)

### Verificación local (macOS, Node 24, Docker Compose v2), 2026-10-26

| Comando | Resultado |
|---|---|
| `npm ci` | OK (sin cambios de dependencias) |
| `npm run lint` | OK |
| `npm run typecheck` | OK |
| `npm test` | OK — 5 archivos, 26 pruebas |
| `npm run db:check` | OK |
| `npm run build` | OK — rutas `/`, `/api/health`, `/api/health/db` |
| `npx playwright test` (puerto 3310, sin `DATABASE_URL`) | OK — 7 pruebas (home, health, exposición) |
| `./scripts/compose-smoke.sh` | `SMOKE: PASS` |
| `./scripts/pooler-smoke.sh` | `POOLER SMOKE: PASS` |

Los resultados de CI se enlazan en el PR.

### Salida relevante de `compose-smoke.sh` (sanitizada)

```
== migrations from another working directory (F-03)
migrations: up to date
== database readiness
/api/health/db -> 200 in 0.081233s: {"status":"ok"}
== frozen database: connections and queries hang (slow query / slow connection)
/api/health/db -> 503 in 2.031097s: {"status":"unavailable"}
/api/health -> 200 (liveness independent of the database)
/api/health/db -> 200 in 0.015618s: {"status":"ok"}
== persistence across db container recreation (F-01)
== database removed
/api/health/db -> 503 in 0.078741s: {"status":"unavailable"}
/api/health -> 200 (liveness independent of the database)
db container recreated: 6075931d0988 -> ccb814a1c92d
persisted: smoke-1793067418
== readiness recovers without restarting the app
/api/health/db -> 200 in 0.006389s: {"status":"ok"}
SMOKE: PASS
```

### Salida relevante de `pooler-smoke.sh`

```
/api/health/db -> 200 x5: {"status":"ok"}
pgbouncer pool_mode = transaction
POOLER SMOKE: PASS
```

### Criterios

| Criterio | Evidencia | Estado |
|---|---|---|
| S001-AC-01 (F-03) | `scripts/lib/migrations.test.mjs`: la prueba que ejecuta `migrate.mjs` desde otro directorio **falla con el código anterior** (salía con 0 e informaba «none generated yet») y pasa con el nuevo; journal ausente → error. Smoke: migraciones desde `/tmp` en el contenedor → «up to date». | Cumplido (pendiente de CI) |
| S001-AC-02 (F-01) | Smoke: el contenedor `db` se elimina y recrea (ID distinto), el volumen se conserva y el marcador persiste. | Cumplido (pendiente de CI) |
| S001-AC-03 | `pooler-smoke.sh`: 5 solicitudes 200 con `DB_PREPARE=false` vía pgbouncer en modo transacción (`max_prepared_statements = 0`). No sustituye la validación con Supavisor (S001-AC-11). El caso negativo (`DB_PREPARE=true`) queda documentado según Supabase; no se automatiza porque su fallo depende de la reutilización de conexiones y no es determinista. | Cumplido (pendiente de CI) |
| S001-AC-04 | Unitarias: éxito, error con detalles internos, consulta sin respuesta, respuesta tardía, conexión TCP aceptada sin protocolo PostgreSQL (driver real) y sin URL. Smoke: base congelada → 503 en 2,03 s; base eliminada → 503 en 0,08 s; recuperación sin reiniciar la app. Registro del servidor: solo `health/db: <código>`. | Cumplido (pendiente de CI) |
| S001-AC-05 | `e2e/exposure.spec.ts`: claves exactas, sin `X-Powered-By`, `X-Robots-Tag: noindex`, sin patrones de credenciales, variables, rutas, trazas o referencias internas; 404 sin datos internos; sin mapas de código de cliente. Verificación en la URL: paso B. | Cumplido en local; URL pendiente (B) |
| S001-AC-06 | Smoke: `/api/health` 200 con la base congelada y eliminada. | Cumplido (pendiente de CI) |
| S001-AC-07 | CI del PR. | Pendiente de CI |
| S001-AC-08 | [despliegue-evaluacion.md](../operations/despliegue-evaluacion.md). | A revisión |
| S001-AC-09 | [investigacion-hosting-evaluacion.md](../operations/investigacion-hosting-evaluacion.md): fuentes oficiales con fecha, confirmado frente a por verificar. | A revisión |
| S001-AC-10 | Búsqueda de patrones en el diff: solo valores locales de Compose, URLs sintéticas de prueba y marcadores de formato en la documentación. | Cumplido |
| S001-AC-11 (B) | — | Pendiente: P-10 y autorización de despliegue |
| S001-AC-12 (B) | — | Pendiente: aceptación de la invitación (P-11) |

### Hallazgos sin cambios

F-02, F-06 y F-07 siguen pendientes de recuperar su evidencia; este sprint no los describe, no propone soluciones y no los cierra.

## B. Ejecutar

P-10 se resolvió fuera de Vercel: Hobby es de uso no comercial, Cloudflare Workers Free fue NO-GO por CPU ([poc-a19](../operations/poc-a19-cpu-workers.md)) y el entorno de evaluación es Render Free + Supabase ([runbook](../operations/render-evaluacion.md)). Vercel y Workers quedan como antecedentes históricos.

### Hechos comprobados

| Hecho | Fuente | Fecha |
|---|---|---|
| pull request (Sprint 001) fusionado en `main` (`710e9de`) | API de GitHub, solo lectura | 2026-11-01 01:21Z |
| pull request (diagnóstico seguro de PostgreSQL) fusionado (`0a327b8`) y pull request (Supabase Auth + Render) fusionado (`1b8d79f`, cabeza de `main`) | API de GitHub | 2026-11-01 00:48Z / 01:41Z |
| `ci` y `repository-guardrails` en verde sobre `1b8d79f` | `gh run list --branch main` | 2026-11-01 |
| El servicio de Render despliega desde `main` con autodeploy desactivado; login con una cuenta autorizada correcto | Declarado por responsable del proyecto; panel no inspeccionado por el agente | 2026-11-01 |
| `main` es la única rama remota | `git ls-remote --heads origin` | 2026-11-01 |
| P-11: la invitación a la cuenta `servicio de origen` (permiso `write`) **sigue pendiente de aceptar**; no figura como colaboradora | API de GitHub (`/invitations`, `/collaborators`), solo lectura | 2026-11-01 |

### Verificación HTTP en la URL (agente, GET públicos)

`https://crm.example.test`, 2026-11-01:

| Ruta | Resultado |
|---|---|
| `/` | 200 (12,6 s: arranque en frío tras inactividad) |
| `/api/health` | 200 `{"status":"ok"}` |
| `/api/health/db` | 200 `{"status":"ok"}` (1,1 s) |
| `/login` | 200 |
| `/app` sin sesión | 307 → `/login` |
| Cabeceras de `/api/health` | `X-Robots-Tag: noindex, nofollow`; sin `X-Powered-By` |

No se verificó desde el agente qué SHA tiene el despliegue activo (requiere el panel de Render).

### Criterios B

| Criterio | Estado |
|---|---|
| S001-AC-05 en la URL | Cumplido en lo verificado: respuestas mínimas, `noindex` y sin `X-Powered-By`. El E2E de exposición completo no se ejecutó contra la URL |
| S001-AC-11 | Cumplido parcialmente: la URL responde y `/api/health/db` confirma Supabase. La comprobación de que la app sigue respondiendo tras un nuevo despliegue no tiene evidencia registrada |
| S001-AC-12 | **Pendiente:** responsable del producto no ha aceptado la invitación (P-11). Bloquea el cierre de D1 |
