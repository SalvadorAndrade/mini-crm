# Sprint 000 — Evidencias del bootstrap técnico

**Rama:** `feature/000-bootstrap-app`, publicada el 2026-10-24. **PR:** [#8](https://github.com/SalvadorAndrade/mini-crm/pull/8) (borrador).
**Fecha:** 2026-10-23. **Entorno:** macOS (Darwin 24.6), Node 24.22.1 vía `fnm`, npm 11.19.1, Docker 28.3.2 / Compose 2.38.2.
Los resultados locales son de ejecución real; CI en GitHub ejecutado en el pull request (ver tabla).

## Versiones fijadas (exactas en `package.json`)
next 16.4.3 · react/react-dom 19.3.1 · typescript 5.9.3 · tailwindcss 4.3.3 · drizzle-orm 0.45.4 · drizzle-kit 0.31.11 · postgres 3.4.9 · vitest 5.0.5 · @playwright/test 1.64.1 · eslint 9.39.5 · eslint-config-next 16.4.3 · @types/node 24.19.2.
Decisiones: TypeScript 5.9 en lugar de 7.x (port nativo, compatibilidad no garantizada con Next/typescript-eslint); ESLint 9 en lugar de 10 por compatibilidad de plugins de `eslint-config-next`.

## Resultados
| Comprobación | Comando | Resultado |
|---|---|---|
| Instalación determinista | `rm -rf node_modules .next && npm ci` | PASS — 407 paquetes |
| Lint | `npm run lint` | PASS — sin incidencias; reglas `@next/next/*` cargadas (22) y probadas con un archivo de sondeo |
| Typecheck | `npm run typecheck` | PASS |
| Unitarias | `npm test` | PASS — 3/3 (`/api/health`: 200 + JSON mínimo, `APP_VERSION`, no expone secretos) |
| Migraciones (consistencia) | `npm run db:check` | PASS — «Everything's fine» |
| Build | `npm run build` | PASS — `/` estática, `/api/health` dinámica |
| E2E | `npm run test:e2e` (Chromium, contra `next start`) | PASS — 2/2 |
| Docker Compose | `./scripts/compose-smoke.sh` | PASS — ver abajo |
| Auditoría | `npm audit --omit=dev` | 0 vulnerabilidades en runtime; 4 moderadas en dev (esbuild ≤0.24 vía `drizzle-kit` → `@esbuild-kit`), solo servidor de desarrollo |
| Secretos en diff | grep de patrones (keys, tokens, JWT, correos corporativos) | PASS — solo placeholders locales (`change_me_local_only`, `crm_local_only`) |
| CI GitHub (`ci`) | [run 40121620749](https://github.com/SalvadorAndrade/mini-crm/actions/runs/40121620749) sobre `3ac3f9f` | PASS — job `app` (npm ci, lint, typecheck, test, db:check, build, Playwright) y job `compose-smoke` |
| CI GitHub (`repository-guardrails`) | [run 40121620739](https://github.com/SalvadorAndrade/mini-crm/actions/runs/40121620739) | PASS — `hygiene` |
| Preview Vercel | estado `Vercel` de `3ac3f9f` y `f7e5ec7` | **Omitido a propósito** — «Canceled by Ignored Build Step» (18:37:59Z y 18:40:26Z, 2026-10-24); 0 deployments en GitHub. Preview no autorizado |
| Persistencia Supabase | — | Fuera de alcance por decisión G1 (solo PostgreSQL local) |

## Docker Compose (salida sanitizada)
```
== build and start
== health
{"status":"ok","version":"dev","timestamp":"2026-10-24T02:57:50.871Z"}
== migrations
migrations: up to date
migration tracking table present
== persistence across db restart
persisted: smoke-1792810672
== app healthy after db restart
SMOKE: PASS
```
El script usa el proyecto Compose `crm-smoke`, el puerto 3300 y elimina contenedores y volumen al terminar (verificado: 0 contenedores restantes).

## Incidencias durante la ejecución
- El sandbox local de Claude Code bloquea las descargas de imágenes Docker (el pull se quedaba colgado). Se ejecutó Docker fuera del sandbox; esto no afecta a CI.
- `next start` avisa si `output: "standalone"` está activo; ahora standalone solo se activa en el build de Docker (`NEXT_OUTPUT_STANDALONE=1`).

## Rollback
El cambio es aditivo. Revertir el merge (o descartar la rama) deja el repositorio en su estado documental. No hay migraciones aplicadas en entornos compartidos.

## Riesgo aceptado temporalmente — GHSA-67mh-4wv8-2f99
- **Decisión:** responsable del proyecto acepta temporalmente los 4 avisos moderados de desarrollo asociados a [GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99) (`esbuild` ≤0.24.2 vía `drizzle-kit@0.31.11` → `@esbuild-kit/esm-loader` → `@esbuild-kit/core-utils` → `esbuild@0.18.20`). Registrado el 2026-10-24.
- **Alcance verificado (QA del pull request):** `npm audit --omit=dev` = 0; la imagen runtime no contiene `drizzle-kit`, `esbuild` ni `@esbuild-kit`.
- **Controles:** no exponer herramientas de desarrollo (`drizzle-kit`, incluido `studio`, ni servidores de desarrollo) a redes no confiables; no degradar Drizzle Kit (p. ej. a `0.18.1`, propuesto por `npm audit fix --force`) para silenciar el aviso.
- **Fecha de revisión:** 2026-11-23 (o antes si aparece una versión estable de `drizzle-kit` sin `@esbuild-kit`).
- La aceptación **no** implica que las vulnerabilidades estén corregidas ni autoriza por sí sola el merge del pull request.

## Checkpoint de sesión — rama publicada y PR en borrador (2026-10-24)

### Estado
- Rama `feature/000-bootstrap-app` publicada; PR en borrador [#8](https://github.com/SalvadorAndrade/mini-crm/pull/8) contra `main`. Sin merge.
- Commits sobre `main` (`59fc967`): `50cc9cd` scaffold · `27dbda9` Drizzle · `df39009` tests · `5a0b71f` Docker/Compose · `3caed93` CI · `1007050` docs · `6150d67` checkpoint · `3ac3f9f` pausa · (+ este checkpoint).
- CI en GitHub sobre `3ac3f9f`: `ci` PASS (`app`, `compose-smoke`) y `repository-guardrails` PASS.
- Pruebas locales PASS (ver tabla «Resultados»).

### B-VERCEL (resuelto para la rama)
El administrador configuró en el panel de Vercel el Ignored Build Step `exit 0` (declarado; panel no inspeccionado). Observado en `3ac3f9f` y `f7e5ec7`: estado `Vercel` = «Canceled by Ignored Build Step», sin deployments. Check `Vercel Preview Comments` presente (integración de comentarios, no compilación). En `main` solo se ha observado el merge de documentación `d344632` (pull request), también cancelado; **no está verificado** el comportamiento con el merge del pull request ni el estado de producción. La protección depende de que el Ignored Build Step siga activo. Detalle: [vercel-autodeploy.md](../operations/vercel-autodeploy.md) (corrección del hallazgo QA F-04).

### Decisiones pendientes (responsable del proyecto)
1. Momento y forma de autorizar el primer despliegue a Vercel (hito día 1) y retirar el Ignored Build Step.
2. ~~Aceptar o diferir 4 vulnerabilidades moderadas dev-only (esbuild vía `drizzle-kit`).~~ Aceptación temporal registrada; revisión el 2026-11-23 (ver «Riesgo aceptado temporalmente»).
3. Merge del pull request tras QA independiente (G2).

### Riesgos de hito
- Hito día 1 («primera página desplegada») sigue sin cumplirse hasta autorizar Vercel.
- Sin protección técnica de `main` (GitHub Free): control procedimental.

### Siguiente paso mínimo
QA independiente del pull request (diff, CI, seguridad, evidencias) → decisión de merge de responsable del proyecto → smoke test posterior (G3) solo si se autoriza despliegue.
