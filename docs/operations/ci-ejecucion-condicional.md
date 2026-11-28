# CI — estrategia económica de GitHub Actions

> **Estado en esta copia de portafolio:** `.github/workflows/ci.yml` conserva únicamente `workflow_dispatch`. No hay ejecuciones automáticas por push, pull request ni programación nocturna. Las secciones de eventos programados describen el diseño y evidencia históricos del repositorio de origen; no representan triggers activos aquí.

Diseño histórico: vigente en el repositorio de origen desde 2026-11-11; actualizado el 2026-11-18 (P2/P3 de la [optimización de Actions](../planning/ci-optimizacion-actions.md)). Fuente: `.github/workflows/ci.yml`, `scripts/ci-changes.sh` y `scripts/ci-nightly-gate.sh`.

## Jobs del diseño histórico de GitHub Actions

| Workflow | Job / check | Cuándo corre |
|---|---|---|
| `ci` | `changes` (higiene: espacios, marcadores de conflicto y archivos de gobierno; después decide si hay cambios de código) | Siempre. |
| `ci` | `app` (lint, typecheck, unitarias, integración, db:check, build y E2E sin sesión) | Cuando `code == true`. |
| `ci` | `compose-smoke` | Cuando `code == true`. |

Hasta el 2026-11-18 la higiene corría en un workflow aparte (`repository-guardrails` / `hygiene`) en todo PR y push a `main`. Los mismos comandos pasaron al job `changes`; la evidencia histórica que cita `hygiene` sigue siendo válida para su fecha. Si la higiene falla, `changes` falla y `app`/`compose-smoke` se omiten en ese evento.

**Se retiró `auth-e2e (docker)` de GitHub Actions por decisión del propietario del proyecto para reducir consumo de minutos durante el MVP.** No se borró `scripts/auth-e2e.sh`, ni las pruebas E2E autenticadas ni la infraestructura local de Supabase. Se pueden ejecutar manualmente/localmente cuando se necesiten y se reconsiderará su automatización al terminar el MVP.

Esto implica que GitHub Actions ya no ejecuta automáticamente la batería Docker de autenticación ni las E2E autenticadas (CRM, seguimientos, Crisp, conversión, dashboard, administración y shell/axe). La cobertura existente permanece en el repositorio, pero su ejecución queda fuera del CI remoto por ahora.

## Eventos del diseño histórico

En la configuración histórica, `ci` corría en PR, en la nightly (`schedule`) y a demanda (`workflow_dispatch`); la documentación registra después la retirada del trigger `push` y los checks exigidos por las reglas del repositorio de origen. Estos eventos y requisitos sirven como evidencia del diseño anterior, no como configuración del workflow de portafolio.

## Regla para checks obligatorios

No usar `paths`/`paths-ignore` a nivel de workflow: un workflow que no arranca deja los checks obligatorios en *Pending*. La omisión se hace con `if:` a nivel de job, que GitHub reporta como satisfecha (verificado en pull request). Los nombres `changes`, `app` y `compose-smoke` son los checks obligatorios del ruleset de `main`: no renombrarlos sin actualizar el ruleset en el mismo cambio ni reutilizarlos en otros workflows.

## Filtro de cambios

- Documentación Markdown y `docs/**`, excepto SQL versionado: omite app y Compose.
- SQL versionado, código, dependencias, configuración, infraestructura y scripts: ejecuta app y Compose.
- Base desconocida o diff vacío: ejecuta app y Compose.

## Ejecución completa local

Desde el checkout del repositorio, con Docker disponible y dependencias instaladas:

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run test:integration
npm run db:check
npm run build
npm run test:e2e
./scripts/compose-smoke.sh
./scripts/pooler-smoke.sh
./scripts/auth-e2e.sh docker
```

La última orden ejecuta la batería Auth E2E con Supabase local en Docker; no se dispara desde GitHub Actions.

## Ejecución programada histórica (inactiva en esta copia)

La compuerta nocturna compara `main` con la última ejecución nocturna exitosa usando el mismo filtro de los PR. Si el commit es el mismo o desde entonces solo cambió documentación, solo corre `changes`; si cambió código (incluido SQL versionado en `docs/`) o no puede determinarse el estado anterior, corre app y Compose. Una noche omitida cuenta como referencia: lo omitido era solo documentación.

La ejecución manual mediante `workflow_dispatch` también corre app y Compose. No incluye Auth E2E.

## Decisión de alcance

La retirada es temporal durante el MVP y prioriza el presupuesto de GitHub Free. No equivale a eliminar las pruebas ni a afirmar que no sean útiles. Antes de cerrar el MVP, se revisará si conviene reactivar su ejecución automatizada.
