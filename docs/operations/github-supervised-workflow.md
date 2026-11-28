# GitHub — flujo supervisado (Sprint 000)

## Alcance
Este documento configura el control de cambios; no certifica que CI, Vercel o la aplicación funcionen. `repository-guardrails` valida higiene; `ci` (Sprint 000) ejecuta lint, typecheck, tests, `drizzle-kit check`, build, Playwright y smoke de Docker Compose.

**GitHub Free (repo privado):** branch protection y rulesets no están disponibles (HTTP 403). El control es procedimental: prohibido push directo o merge a `main` sin autorización expresa de responsable del proyecto.

**Actualización 2026-11-18:** responsable del proyecto informa la contratación de GitHub Pro para exigir checks obligatorios en `main` (ver [optimización de Actions](../planning/ci-optimizacion-actions.md)). El ruleset de `main` exige desde el 2026-11-18 (autorización de responsable del proyecto) los checks `changes`, `app` y `compose-smoke` con rama actualizada; verificado en pull request (fusionable con jobs omitidos) y pull request (rama desactualizada rechazada con HTTP 405). La autorización expresa de responsable del proyecto para cada merge sigue vigente. `hygiene` ya no existe como check: sus validaciones corren dentro de `changes`; los checks candidatos a obligatorios son `changes`, `app` y `compose-smoke`.

## Reglas
1. Claude Code trabaja en `feature/<sprint>-<slug>` (o `chore/` para infraestructura), nunca directamente en `main`.
2. Abre PR con plantilla y evidencia. No fusiona ni habilita auto-merge.
3. CI y QA independientes revisan los criterios. Estado FAIL o BLOCKED impide aprobación.
4. responsable del proyecto autoriza expresamente cada merge.
5. No ejecutar cambios productivos, migraciones destructivas ni workflows existentes de n8n.
6. Tras el merge, ejecutar smoke test y registrar resultado; PM solo entonces cierra sprint.

## Configuración manual obligatoria en GitHub
En Settings → Rules → Rulesets (o Branch protection), crear una regla para `main`:
- Require a pull request before merging.
- Require status checks to pass; seleccionar `hygiene` **solo después de su primera ejecución exitosa**. (Histórico: desde 2026-11-18 los checks son `changes`, `app` y `compose-smoke`, con rama actualizada.)
- Block force pushes and deletions.
- No bypass para agentes. No habilitar auto-merge.
- Requerir al menos una revisión solo si existe un segundo revisor disponible; si responsable del proyecto es único colaborador, el requisito de revisión puede bloquear todos los PR. La autorización humana de responsable del proyecto sigue siendo obligatoria en el proceso.
- Verificar que las reglas estén activas y sean exigibles en el plan y tipo de repositorio actuales.

## Render, Supabase y Vercel (histórico)
- Render: entorno de evaluación vigente, despliegue manual desde `main` con autodeploy desactivado ([runbook](render-evaluacion.md)). Un merge no publica nada.
- Vercel (histórico, no se despliega): `mini-crm` (equipo `smartinez2`), GitHub vinculado. Hasta el 2026-10-23 desplegaba automáticamente cada push a `main` y a ramas de PR; desde el 2026-10-24 un *Ignored Build Step* `exit 0` configurado en el panel cancela los builds observados. Hechos y pendientes de verificación en `vercel-autodeploy.md`.
- Supabase: `mini-crm-dev` (`us-east-2`); no almacenar secretos en GitHub.
- Vercel Hobby se descartó por ser de uso no comercial; no desplegar en Vercel.
- No asociar migraciones automáticas a `main` hasta contar con revisión y rollback.
- Usar únicamente datos sintéticos para evaluación.

## Evidencia pendiente
- Captura/configuración comprobada de protección de `main`.
- Ejecución exitosa de `hygiene` en PR.
- Aprobación de stack y CI completo.
- Preview, healthcheck, persistencia y Docker Compose.
