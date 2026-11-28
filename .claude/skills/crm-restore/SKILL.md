---
name: crm-restore
description: Recupera el contexto del Mini CRM al iniciar una sesión — lee docs/project-state/checkpoint.md, lo contrasta con Git, GitHub, Render y Supabase, muestra diferencias e identifica la siguiente tarea pendiente para continuar sin repetir trabajo. Argumento opcional `solo-lectura` para presentar el estado y detenerse.
argument-hint: "[solo-lectura]"
---
# Recuperar contexto — Mini CRM

El checkpoint es una pista, no la verdad: **no representa el estado actual hasta contrastarlo**.

## Límites
- Las fases 1–4 son de solo lectura: no modifican archivos (tampoco el checkpoint), ramas, PR, Render, Supabase ni n8n.
- No muestra secretos, connection strings ni datos personales; con datos de Supabase, solo conteos y estados.
- No repite trabajo con evidencia válida (pruebas, despliegues, migraciones ya registradas y confirmadas).

Si RTK u otro proxy recorta la salida, usar `rtk proxy <comando>`. Hora actual: `date -u` (el checkpoint está en UTC).

## 1. Leer
1. `CLAUDE.md` y `docs/operations/autonomia-operativa.md` (qué es rutina y qué requiere autorización).
2. `docs/project-state/checkpoint.md`.
3. Plan del sprint que cite (`docs/planning/sprints/sprint-NNN.md`) o su fila en `docs/planning/plan-maestro-sprints.md` §1,
   y su evidencia en `docs/testing/`.
4. Un documento que solo exista en un PR abierto se lee sin cambiar de rama: `git show origin/<rama>:<ruta>`.

## 2. Verificar el estado real
1. `git fetch origin`; rama, HEAD, `origin/main`, `git status --short`, commits sin subir, `git stash list`, `git branch -vv`.
2. Commits en `main` posteriores al checkpoint: `git log --oneline <sha_del_checkpoint>..origin/main`.
3. PR citados (`gh pr view <n> --json state,headRefOid,mergedAt`) y abiertos no citados (`gh pr list --state open`);
   `gh pr checks <n>` y `gh run list -b main -L 3`.
4. Render: despliegue `live` (ID, SHA, estado) con `mcp__render__list_deploys`.
5. Supabase (solo lectura): migraciones en `drizzle.__drizzle_migrations` frente a `drizzle/meta/_journal.json`;
   conteo de `integration_events` por `status` y estados de `processing` del último evento (señal de n8n).

## 3. Contrastar
Clasificar cada dato del checkpoint como **confirmado**, **cambiado** (valor actual y fuente) o **no verificable**.
Señalar en especial: PR fusionados o con otro SHA; CI rojo o en curso; `main` avanzado; trabajo local sin subir;
despliegue distinto de `origin/main`; migraciones distintas; pasos marcados pendientes que ya ocurrieron (o al revés);
checkpoint con más de 24 h.

## 4. Presentar
Resumen (≤ 15 líneas): antigüedad del checkpoint y diferencias · Git y PR · sprint, terminado y pendiente con evidencia ·
infraestructura · n8n · riesgos y restricciones aplicables · **siguiente tarea**: la primera pendiente del sprint en curso
cuyo trabajo no tenga evidencia, con quién la ejecuta.

## 5. Continuar
- Con argumento `solo-lectura`: detenerse tras el resumen.
- Si la siguiente tarea es rutina dentro de la autonomía (código, pruebas, docs, PR, merge, despliegue o migración de
  evaluación por los mecanismos permitidos): continuar con ella sin pedir confirmación. Si las diferencias del paso 3
  invalidan el checkpoint, actualizarlo con `/crm-checkpoint` al terminar el bloque, no antes.
- Si requiere a responsable del proyecto (sistemas productivos, n8n, secretos, decisiones de negocio, operaciones destructivas):
  indicarlo con el paso exacto que le toca y continuar con la siguiente tarea independiente, si la hay.
