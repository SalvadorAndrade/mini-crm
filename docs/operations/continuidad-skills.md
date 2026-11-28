# Skills de continuidad: `/crm-checkpoint` y `/crm-restore`

Dos skills de proyecto de Claude Code para guardar y recuperar el estado del Mini CRM entre sesiones sin depender de
la memoria conversacional. Origen: pull request (no fusionado; su checkpoint está obsoleto), adaptadas a la autonomía de los
Sprints 005–013, a Render + Supabase y a la integración n8n (ADR-005).

| Skill | Archivo | Qué hace |
|---|---|---|
| `/crm-checkpoint` | `.claude/skills/crm-checkpoint/SKILL.md` | Verifica Git, PR, CI, Render, Supabase (migraciones), n8n y el sprint; reescribe `docs/project-state/checkpoint.md`; commit y push de la rama actual |
| `/crm-restore` | `.claude/skills/crm-restore/SKILL.md` | Lee el checkpoint, lo contrasta con el estado real, muestra diferencias, identifica la siguiente tarea y continúa. `/crm-restore solo-lectura` se detiene tras el resumen |

## Instalación
No requieren instalación: están versionadas en `.claude/skills/` y Claude Code las carga al abrir una sesión en la raíz
del repositorio. Tras clonar o fusionar el PR que las trae, **reiniciar Claude Code** si la sesión ya estaba abierta y
`/crm-checkpoint` no aparece al escribir `/crm`.

Requisitos para que la verificación sea completa: `gh` autenticado y los MCP de Render y de Supabase (este último en
solo lectura). Sin ellos, las skills marcan esos datos como **no reverificados**.

## Uso
- Al iniciar una sesión: `/crm-restore` (o `/crm-restore solo-lectura` para solo ver el estado).
- Al cerrar una sesión, antes de compactar contexto o tras un hito: `/crm-checkpoint`.

## Seguridad
Ambas skills registran solo SHA, números de PR, IDs de despliegue, nombres de variables, conteos y estados. Nunca
secretos, connection strings, URLs de hooks, correos, teléfonos ni contenido de conversaciones. `crm-checkpoint`
revisa lo escrito con un `grep` de patrones sensibles antes de hacer commit.

## Mantenimiento
- Cambiar las skills solo por PR, como cualquier archivo del repositorio.
- Si cambian las fuentes de verdad (rutas del plan, evidencia, servicio de Render, proyecto de Supabase, carpeta de
  n8n), actualizar las rutas en ambos `SKILL.md` y en esta página.
- Si la política de autonomía cambia, ajustar la sección «Límites» de `crm-checkpoint` y «Continuar» de `crm-restore`.
