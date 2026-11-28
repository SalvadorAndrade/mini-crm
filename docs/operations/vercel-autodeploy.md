> **HISTÓRICO — no vigente.** Entorno actual: [Render Free + Supabase](render-evaluacion.md). La integración de Vercel puede seguir publicando checks hasta desvincular el proyecto desde su panel.

# Vercel — despliegue automático desde GitHub (Sprint 000)

**Última verificación:** 2026-10-24. **Método:** solo lectura, API de GitHub (`commits/<sha>/statuses`, `deployments`). Sin acceso al panel de Vercel, Vercel CLI ni token.

## Antecedente (verificado 2026-10-23)
- El proyecto `smartinez2/mini-crm` publica estados `Vercel` en los commits del repositorio.
- Cada push a `main` desde al menos `44bad7c` generó un despliegue «Deployment has completed» (p. ej. `59fc967`, `6b81bc9`, `0ee8f8c`).
- El head del pull request (rama `chore/000-bootstrap-spec`) también recibió un despliegue: las ramas de PR generaban previews automáticamente.
- El contenido desplegado entonces era solo documentación (sin aplicación).

## Medida aplicada (declarada por el administrador)
El 2026-10-24 el administrador del proyecto configuró en el panel de Vercel (Project Settings → Git → *Ignored Build Step*) el comando `exit 0`, que hace que Vercel cancele el build. La configuración existe solo en el panel: no hay `vercel.json` en el repositorio y no se ha inspeccionado el panel directamente.

## Comportamiento observado (estados `Vercel` en GitHub)
| Commit | Rama | Estado `Vercel` | Fecha (UTC) |
|---|---|---|---|
| `3ac3f9f` | `feature/000-bootstrap-app` (pull request) | «Canceled by Ignored Build Step» | 2026-10-24T18:37:59Z |
| `f7e5ec7` | `feature/000-bootstrap-app` (head del pull request revisado por QA) | «Canceled by Ignored Build Step» | 2026-10-24T18:40:26Z |
| `5cdc0b4`, `47f4b4d` | `docs/visual-design-system` (pull request) | «Canceled by Ignored Build Step» | 2026-10-24T18:46Z |
| `d344632` | `main` (merge del pull request, solo documentación) | «Canceled by Ignored Build Step» | 2026-10-24T18:50:10Z |

- Los commits intermedios del pull request (`50cc9cd`…`6150d67`) no tienen estado `Vercel`: se publicaron en un solo push y Vercel solo evalúa el head.
- `GET /repos/.../deployments`: 0 registros (2026-10-24).
- El check `Vercel Preview Comments` es la integración de comentarios; no indica build ni despliegue.
- Comprobación: `gh api repos/SalvadorAndrade/mini-crm/commits/<sha>/statuses --jq '.[]|select(.context=="Vercel")'`.

## No verificado
- El contenido exacto de la configuración del panel; solo se infiere de los estados anteriores.
- Que el merge del pull request en `main` (primer commit con aplicación) quede cancelado. El único push a `main` observado tras la medida (`d344632`) es de documentación.
- Qué sirve hoy la URL de producción del proyecto Vercel. Se infiere que sigue el último despliegue completado anterior a la medida (solo documentación), pero no se ha consultado.
- La permanencia de la medida: un cambio en el panel reactivaría los despliegues sin dejar rastro en el repositorio.

**El comportamiento de producción no está comprobado.** Tras el merge del pull request, consultar los estados del commit resultante en `main` y registrar la evidencia en `docs/testing/sprint-000-evidence.md`.

## Retirada y alternativas
Retirar el *Ignored Build Step* corresponde a responsable del proyecto, junto con la autorización del primer despliegue (hito día 1). Alternativa no aplicada: `vercel.json` con `{"git":{"deploymentEnabled":false}}`, que viajaría con el código y quedaría versionada; habría que confirmar en el panel que se respeta.
