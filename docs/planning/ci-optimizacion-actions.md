# Optimización de GitHub Actions (P1–P3)

> **Contexto histórico:** este documento conserva decisiones, criterios y evidencia del CI del repositorio de origen. En esta copia de portafolio, `.github/workflows/ci.yml` se ejecuta solo bajo `workflow_dispatch`; los eventos `push`, pull request y `schedule` descritos a continuación no están habilitados.

Estado (2026-11-18): P2 y P3 fusionados en `main` (pull request, merge `1a4a293`). Ruleset de `main` con checks obligatorios aplicado el 2026-11-18 con autorización de responsable del proyecto; CA-2 (pull request) y CA-5 (pull request) cumplidos. P1 en PR-2 (`chore/ci-p1-sin-push`), pendiente de CI y de autorización de merge. Pendientes: CA-3 en PR-2, CA-4 real, CA-6, CA-7. P4 (caché npm/Playwright) y P5 (caché Docker) fuera de alcance. **La optimización no está terminada.**

## Decisiones (responsable del proyecto, 2026-11-18)

| ID | Decisión |
|---|---|
| D-CI-1 | Variante A de P1: GitHub Pro, checks obligatorios en `main` y rama actualizada antes del merge; después, retirar `push` de `ci.yml`. |
| D-CI-2 | P2 aprobado: la higiene de `repository-guardrails` pasa al job `changes`. |
| D-CI-3 | P3 aprobado: la nightly se omite si solo cambió documentación. |
| D-CI-4 | P4 y P5 fuera de alcance por ahora. |
| D-CI-5 | El ruleset no se modifica sin autorización explícita de responsable del proyecto. P1 no se implementa hasta comprobar que los checks obligatorios funcionan. |
| D-CI-6 | Autorizado y aplicado el 2026-11-18: checks obligatorios `changes`, `app`, `compose-smoke` con rama actualizada (ver «Ruleset de `main`»). |
| D-CI-7 | `actions/checkout@v4` (Node 20 obsoleto en runners) no se actualiza todavía: deuda técnica registrada. |

## Datos de partida (auditoría del 2026-11-17)

Medidos con la API de Actions (duración de cada job redondeada al minuto, como factura GitHub); no son la cifra de Billing.

- 1–17 nov: 1 922 min facturables estimados (≈ $11.53 a $0.006/min); Billing reportó $11.67. Del 18 nov (hasta las 14 h CST) se estiman ≈ 95 min más.
- 45 % del ciclo fue `auth-e2e`, retirado el 2026-11-11. Sin él, el ritmo de sprint proyecta ≈ 2 000 min/mes.
- Desperdicio identificado: push a `main` re-ejecuta lo probado en el PR (≈ 450 min/mes), `hygiene` y `changes` facturan 1 min cada uno por ≈ 6 s (≈ 270 min/mes), nightly completa con cambios solo de documentación (≈ 130–160 min/mes).
- Proyección tras P1–P3: ≈ 1 150 min/mes.

## Diseño

- `changes` (siempre): checkout completo → higiene (espacios y marcadores de conflicto en el diff, marcadores en el árbol excepto `*.lock`, archivos de gobierno) → filtro (`ci-changes.sh` en PR/push/manual, `ci-nightly-gate.sh` en schedule).
- `app` y `compose-smoke`: sin cambios; se omiten con `if:` de job cuando `code == false`.
- Checks obligatorios: `changes`, `app`, `compose-smoke` (GitHub Actions, `integration_id` 15368) con `strict_required_status_checks_policy: true`. Un job omitido por `if:` cuenta como satisfecho; un fallo de higiene falla `changes` y bloquea.
- Sin `paths`/`paths-ignore` a nivel de workflow: dejarían los checks obligatorios en *Pending*.
- Nightly: omite si `main` es el commit de la última nightly exitosa o si desde él solo cambió documentación; código, SQL versionado, commit ausente o error → batería completa.
- `workflow_dispatch` se conserva: batería completa.

## Ruleset de `main` (aplicado 2026-11-18)

«Mini CRM - main protegida» (id 25766379), `enforcement: active`, `refs/heads/main`, sin bypass. Reglas:

- `deletion`, `non_fast_forward` (sin cambios).
- `pull_request` (sin cambios): 0 aprobaciones, hilos resueltos, descarta revisiones obsoletas, métodos `merge`/`squash`/`rebase`.
- `required_status_checks` (nuevo): `changes`, `app`, `compose-smoke`, todos con `integration_id` 15368 (GitHub Actions); `strict_required_status_checks_policy: true`; `do_not_enforce_on_create: false`.

Verificación: `gh api repos/SalvadorAndrade/mini-crm/rules/branches/main` lista las cuatro reglas; parámetros de `pull_request`, condiciones y bypass idénticos a los anteriores. Reversión: `PUT` del ruleset con las tres reglas previas.

Reglas derivadas:

- Los nombres `changes`, `app` y `compose-smoke` no deben reutilizarse en otros workflows; `integration_id` impide que otra app los satisfaga, pero no otro workflow de Actions.
- Renombrar uno de esos jobs exige actualizar el ruleset en el mismo cambio; si no, el check queda en *Pending* y bloquea todos los PR.
- Una rama atrasada se actualiza con `gh pr update-branch` (merge de `main` en la rama, sin force-push) y vuelve a correr CI.

## Auditoría de la compuerta nightly (P3)

Revisión de `scripts/ci-nightly-gate.sh` en `main` (`1a4a293`):

| Caso | Comportamiento | Cobertura |
|---|---|---|
| Solo documentación desde la última nightly exitosa | `ci-changes.sh` → `code=false` → omite | Prueba unitaria con commits reales |
| Código en cualquier commit del rango | `code=true` → batería completa | Prueba unitaria |
| SQL versionado en `docs/` | `code=true` (regla `docs/*.sql` de `ci-changes.sh`) | Prueba unitaria |
| Commit de referencia ausente del clon, diff vacío o fallo de `git diff` | `code=true` | Prueba unitaria (ausente); los demás por diseño de `ci-changes.sh` |
| Error de API, token, `gh` ausente, respuesta inesperada, SHA actual inválido | `code=true` | Pruebas unitarias |
| Referencia | Último run `schedule` de `ci.yml` en `main` con `status=success`; los fallidos/cancelados no cuentan; push, PR y `workflow_dispatch` no cuentan; una noche omitida es `success` y pasa a ser la referencia (lo omitido era solo documentación) | Pruebas unitarias |

Validación real de CA-4 (no se da por cumplido solo con pruebas unitarias):

1. **Noche con código**: la última nightly exitosa es `393027f`; `main` incluye pull request (código). La siguiente nightly debe registrar en el log de `changes` `nightly: code changed from 393027f… → full battery` y ejecutar `app`/`compose-smoke`.
2. **Noche solo con documentación**: después de esa noche, fusionar un PR solo documental (sin otro código). La nightly siguiente debe registrar `nightly: only documentation changed since <sha de la noche 1> → skip` y omitir `app`/`compose-smoke`.
3. Evidencia: `gh run view <id> --log` (línea `nightly:`) y conclusiones de los jobs.

## Orden

1. **PR-1** `chore/ci-p2-p3-optimizacion` (conserva `push`): C1 higiene en `changes` y retiro de `repository-guardrails.yml`; C2 compuerta nightly; C3 documentación.
2. **Autorización** de responsable del proyecto → cambio del ruleset (checks obligatorios + rama actualizada).
3. **Validación del ruleset**: PR solo de documentación (CA-2) y PR desactualizado (CA-5).
4. **PR-2** `chore/ci-p1-sin-push`: retirar `push` de `ci.yml` y su documentación.
5. Observación: una nightly con código, una solo con documentación y un `workflow_dispatch`.

## Criterios de aceptación

| CA | Criterio | Prueba | Estado |
|---|---|---|---|
| CA-1 | La higiene conserva sus tres validaciones | `scripts/ci-hygiene.test.mjs` ejecuta los pasos copiados de `ci.yml` (20 casos); en CI, commit temporal con espacio final | **Cumplido**: run 44404704027 (`changes` failure por `trailing whitespace`, `app`/`compose-smoke` skipped); 20/20 en CI |
| CA-2 | PR solo de documentación: `changes` OK, `app`/`compose-smoke` omitidos y PR fusionable con checks obligatorios | PR de documentación tras el ruleset; `gh pr view --json mergeStateStatus,statusCheckRollup` | **Cumplido**: pull request, run 44411075023 (`changes` success con `code=false`; `app`/`compose-smoke` skipped; los tres `isRequired=true`); `CLEAN`/`MERGEABLE`; fusionado como `4b29aca` |
| CA-3 | PR con código ejecuta la batería completa | Ejecución de PR-1 y PR-2 | PR-1 cumplido (run 44404834377); PR-2 pendiente |
| CA-4 | Nightly: mismo commit o solo documentación → omite; código, SQL, commit ausente o error → completa | `scripts/ci-nightly-gate.test.mjs` (19 casos); dos noches reales (ver «Auditoría de la compuerta nightly») | Pruebas PASS (local y CI); real pendiente |
| CA-5 | PR desactualizado respecto a `main` no puede fusionarse | `mergeStateStatus == BEHIND` y merge rechazado | **Cumplido**: pull request desde `1a4a293` (`CLEAN` antes); tras fusionar #77 → `BEHIND`; `gh pr merge` rechazado y `PUT /pulls/78/merge` → HTTP 405 «Repository rule violations found — 3 of 3 required status checks are expected»; `main` siguió en `4b29aca`; PR cerrado sin fusionar y rama borrada |
| CA-6 | Tras PR-2, un merge no dispara `ci` por push | `gh run list --event push` | Pendiente |
| CA-7 | `workflow_dispatch` ejecuta la batería completa | Una ejecución manual | Pendiente |
| CA-8 | Ninguna prueba eliminada | Pasos de `app` y `compose` idénticos a `main`; higiene idéntica salvo el `echo` informativo «Scope notice» | **Cumplido** en PR-1: unitarias 385 (main 359 + 26 nuevas), integración 252 + 1 todo, E2E 35 passed / 62 skipped, `SMOKE: PASS`, `POOLER SMOKE: PASS`, igual que `main` |

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Un fallo de higiene omite app/Compose en ese evento | `changes` falla y, con el ruleset, bloquea; al corregir corre todo |
| Checks obligatorios en *Pending* permanente | Prohibidos los filtros de ruta a nivel de workflow (prueba en `ci-hygiene.test.mjs`) |
| `strict` obliga a actualizar PR abiertos (≈ 10 min cada vez) | Un desarrollador, pocos PR simultáneos; menor que el coste del push actual |
| Ruleset no exigible si Pro no está activo | Pro confirmado por responsable del proyecto en Billing; la exigencia real se demuestra con CA-2 y CA-5 |
| Renombrar un job obligatorio bloquea todos los PR | Regla derivada del ruleset; actualizarlo en el mismo cambio |
| `actions/checkout@v4` usa Node 20 (aviso de obsolescencia en todos los jobs) | Deuda técnica (D-CI-7); actualizar en un cambio separado |
| Nightly omite un cambio real | Mismo filtro de los PR; cualquier duda → batería completa |

## Consumo de CI estimado para implementar y validar

| Fase | Minutos |
|---|---:|
| PR-1: ejecución de PR + prueba negativa de higiene + push del merge | 21–25 |
| Nightly con código + nightly solo documentación | 10–11 |
| PR solo de documentación (CA-2) | 2 |
| PR-2 (+ una posible actualización por `strict`) | 10–20 |
| `workflow_dispatch` (CA-7) | 10 |
| **Total** | **53–68** |

## Consumo real (jobs redondeados al minuto)

| Ejecución | Min |
|---|---:|
| pull request, prueba negativa (run 44404704027) | 1 |
| pull request, batería completa (run 44404834377) | 8 |
| Push del merge `1a4a293` (run 44408669765) | 9 |
| pull request, solo documentación (run 44411075023) | 1 |
| pull request, prueba CA-5 (run 44411389986) | 1 |
| Push del merge `4b29aca` (run 44411676567, solo `changes`) | 1 |
| **Acumulado antes de PR-2** | **21** |

Billing (responsable del proyecto, 2026-11-18, antes de pull request): Pro, $18.00 incluidos, $12.24 consumidos, $5.76 disponibles.

## Evidencia

- 2026-11-18, local: `npx vitest run scripts/ci-hygiene.test.mjs scripts/ci-changes.test.mjs scripts/ci-nightly-gate.test.mjs` → 61/61 PASS.
- 2026-11-18, pull request: runs 44404704027 (negativa) y 44404834377 (completa); merge `1a4a293`, push run 44408669765 (`changes`, `app`, `compose-smoke` success).
- 2026-11-18: ruleset 25766379 actualizado (`updated_at` 2026-11-18T16:21:22-06:00) con `required_status_checks`.
- 2026-11-18: CA-2 en pull request (fusionado `4b29aca`); CA-5 en pull request (HTTP 405, cerrado sin fusionar).
