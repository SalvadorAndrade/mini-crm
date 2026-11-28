# Despliegue, operación y mantenimiento

**Estado:** la documentación de Render y Supabase describe un entorno de evaluación histórico, con URLs e identificadores sustituidos por marcadores reservados. No representa infraestructura activa ni una demo pública; la copia de portafolio no se conectó ni se validó contra esos servicios. Consulta el [registro histórico de Render](render-evaluacion.md) y el [checkpoint fechado](../project-state/checkpoint.md).

**Acceso de Claude Code a Render (propuesta, no aplicada):** [MCP de solo lectura](render-mcp-propuesta.md).

**Portabilidad:** [arranque local y Compose](local-setup.md). Las migraciones alojadas requieren aprobación y ejecución explícitas; no son parte del build.

**Investigaciones históricas (conservar para trazabilidad):** [Cloudflare Workers](poc-cloudflare-workers.md) (NO-GO Free), [CPU de Workers](poc-a19-cpu-workers.md), [Vercel](vercel-autodeploy.md) y [despliegue Vercel](despliegue-evaluacion.md) (reemplazados), [investigación de hosting de Vercel](investigacion-hosting-evaluacion.md), [hosting gratuito](investigacion-hosting-gratuito.md) y [prevalidación de Render](poc-render-prevalidacion.md) (ya ejecutada). No son instrucciones para el entorno vigente.

## Reglas
- No registrar secretos en repositorio, logs ni capturas.
- No usar Render Free como producción; puede suspenderse por inactividad.
- No habilitar autodeploy ni aplicar migraciones sin autorización específica.
- Verificar salud, autenticación y permisos después de cada despliegue manual.
