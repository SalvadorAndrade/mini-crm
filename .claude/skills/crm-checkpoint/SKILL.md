---
name: crm-checkpoint
description: Registra el estado verificable del Mini CRM (sprint, funcionalidades, Git, PR, CI, Render, Supabase, migraciones, n8n, decisiones, riesgos y siguiente paso) en docs/project-state/checkpoint.md. Usar al cerrar una sesión, antes de compactar contexto o cuando responsable del proyecto pida guardar el estado.
---
# Checkpoint del proyecto — Mini CRM

Guarda el estado real para que otra sesión continúe sin depender de la memoria conversacional. GitHub, el repositorio
y la infraestructura de evaluación son la fuente de verdad; el checkpoint es un **índice verificable**, no una copia.

## Límites
- Lectura sobre Git, GitHub, Render, Supabase y n8n. Escribe solo en `docs/project-state/`.
- No despliega, no migra, no cambia configuración ni toca n8n. Commit y push del checkpoint sí son rutina
  (autonomía 005–013, [política](../../../docs/operations/autonomia-operativa.md)); el merge a `main` va con el PR de
  la tarea en curso o en uno propio `docs(project-state)`.
- **Nunca** escribe secretos, contraseñas, tokens, connection strings, URLs de hooks, correos reales, teléfonos,
  nombres de clientes ni contenido de conversaciones. Usa SHA, números de PR, IDs de despliegue, nombres de variables
  y conteos agregados; nunca valores.
- Cada dato lleva su fuente (comando, PR, run de CI, consulta o documento) y su hora. Lo no comprobado en esta
  sesión se marca **no reverificado (valor de AAAA-MM-DD)**. No inventar resultados.
- No redefine sprints, criterios ni decisiones: enlaza a `docs/planning/`, `docs/specs/` y `docs/architecture/`.

Si RTK u otro proxy recorta la salida (`ls`, `diff`, `log`), usar `rtk proxy <comando>`. Hora: `date -u`.

## 1. Git y GitHub
1. `git fetch origin`; rama, `git rev-parse --short HEAD`, `git rev-parse --short origin/main`.
2. `git status --short`, commits sin subir (`git log --oneline @{u}..HEAD`), `git stash list`, ramas con upstream
   desaparecido (`git branch -vv`). No crear worktrees.
3. PR abiertos: `gh pr list --state open --json number,title,headRefName`; para cada uno `gh pr checks <n>`.
   Un job en curso no cuenta como verde.
4. CI de `main`: `gh run list -b main -L 3`.

## 2. Producto
1. Sprint en curso: tabla de `docs/planning/plan-maestro-sprints.md` §1 y `docs/planning/sprints/sprint-NNN.md`.
2. Funcionalidades terminadas: solo las que tienen evidencia en `docs/testing/sprint-NNN-evidence.md` **y** están
   en `main` desplegado. Pendientes: tareas del plan sin evidencia.
3. Hitos (D1, D3, D7, D11, D15; §2 del plan maestro) con su fecha y riesgo.

## 3. Infraestructura de evaluación (solo lectura)
1. **Render** (`mcp__render__list_deploys` / `get_deploy` del servicio `mini-crm`): ID, SHA y estado del
   despliegue `live`, disparo (manual/auto) y si el SHA coincide con `origin/main`.
2. **Supabase** `supabase-project-placeholder` (`mcp__supabase__execute_sql`, solo lectura):
   `select id, hash, created_at from drizzle.__drizzle_migrations order by created_at` → número de migraciones y
   última; compararlas con `drizzle/meta/_journal.json`. Conteos agregados de tablas de negocio si aportan
   (`count(*)`; nunca filas con datos personales).
3. Si una herramienta no está disponible, copiar el último valor con su fecha y marcar **no reverificado**.

## 4. Integraciones n8n
El agente no se conecta a n8n (ADR-005). Registrar:
- Versión de trabajo en `integrations/n8n/workflows/` y última entrada de `integrations/n8n/history/CHANGELOG.md`;
  si existe exportación de la versión activa en `history/<id>/`.
- Señal real en el CRM: conteo de `integration_events` por `status` y, del último evento, solo los estados de
  `payload_minimized->'processing'` (p. ej. `insights_status`, `crisp_errors`). Sin IDs de sesión ni contenido.
- Lo que responsable del proyecto reporte en la sesión, marcado como «informado por responsable del proyecto» si no hay evidencia propia.

## 5. Decisiones, restricciones y riesgos
- Decisiones nuevas aprobadas por responsable del proyecto con su referencia; si aún no están en un documento versionado, marcarlas
  como pendientes de registrar.
- Pendientes `P-*` relevantes (`docs/specs/00-registro-decisiones.md`), solo los que afectan al siguiente paso o a
  un hito.
- Restricciones vigentes: resumen de una línea por regla de `CLAUDE.md` que condicione el siguiente paso.
- Riesgos con impacto en hitos.

## 6. Escribir
1. Reescribir `docs/project-state/checkpoint.md` con estas secciones, breve y con enlaces:
   `Actualizado` (UTC y fuentes) · `Sprint y avance` · `Funcionalidades` (terminadas / pendientes) · `Git y PR` ·
   `Infraestructura` (Render, Supabase, migraciones) · `n8n` · `Decisiones y restricciones` · `Pendientes y riesgos` ·
   `Siguiente paso` (una tarea concreta, quién la ejecuta y su criterio de terminado).
   Sin estados condicionales («si ya está abierto»): registrar lo que existe ahora.
2. Revisar lo escrito antes de guardar:
   `grep -nEi 'postgres(ql)?://|password|secret=|token=|key=|bearer [a-z0-9]|@[a-z0-9-]+\.[a-z]' docs/project-state/checkpoint.md`
   → solo se admiten nombres de variables y dominios de ejemplo (`example.test`).
3. Commit `docs(project-state): checkpoint <tema>` y push de la rama actual (nunca a `main` directo).

## 7. Entrega
Resumen en ≤ 8 líneas: rama y SHA, PR y CI, sprint y avance, infraestructura, n8n, lo no verificado y siguiente paso.
