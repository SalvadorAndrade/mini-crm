# Propuesta — Claude Code ↔ Render mediante MCP (lectura)

**Estado:** propuesta, **no aplicada**. No crea claves ni cambia la configuración de Render ni de Claude Code. Fuentes consultadas el 2026-11-01: [Render MCP server](https://render.com/docs/mcp-server) y [Render API](https://render.com/docs/api). Etiquetas: **[V]** documentación oficial, **[I]** inferencia, **[PV]** por verificar.

## 1. Objetivo
Que Claude Code consulte, sin abrir el panel:
- el servicio `mini-crm`: rama y autodeploy;
- los despliegues: SHA, estado y fecha;
- los logs.

Todo lo demás queda **bloqueado**: desplegar, cambiar la configuración, crear recursos y leer o escribir variables de entorno.

## 2. Hechos relevantes
- Servidor alojado `https://mcp.render.com/mcp`. Admite OAuth (plugin de Render) o una API key enviada como `Authorization: Bearer` [V].
- **No hay modo de solo lectura.** Además de leer, el servidor puede:
  - crear servicios, bases de datos y Key Value;
  - **reemplazar todas las variables de entorno** de un servicio;
  - **lanzar despliegues**.

  Render advierte de que admite operaciones potencialmente destructivas [V].
- Intenta minimizar la exposición de datos sensibles, como cadenas de conexión, pero **no lo garantiza** [V].
- Las API keys estándar dan acceso a la cuenta. Las *scoped API keys*, con permisos finos por workspace, están en **acceso anticipado** y hay que solicitarlas [V].
- Las acciones operan sobre el workspace seleccionado [V].
- Estado local actual: ya existe un servidor `render` en la configuración local de este proyecto (`claude mcp get render`). Está **sin cabecera de autenticación** y falla con «does not support dynamic client registration», así que hoy no da acceso a nada [V, comprobado].

## 3. Propuesta mínima

**Opción recomendada: API key dedicada y reglas de denegación en Claude Code.**

1. **responsable del proyecto**, en el panel de Render:
   - Crear una API key con el nombre `claude-code-readonly-<fecha>`.
   - Si se concede el acceso anticipado, mejor una *scoped API key* de solo lectura limitada al workspace de evaluación [PV: permisos exactos disponibles].
   - La key no se pega en el chat ni en el repositorio.
2. **responsable del proyecto**, en su terminal (el valor solo existe en su variable de entorno y en la configuración local de Claude Code, fuera de Git):
   ```bash
   claude mcp remove render -s local
   claude mcp add --transport http render https://mcp.render.com/mcp -s local \
     --header "Authorization: Bearer $RENDER_API_KEY"
   ```
3. **Reglas de permisos** en `.claude/settings.local.json` (local, no versionado):
   - Se **deniegan** las herramientas de escritura.
   - **No** se añaden reglas `allow` generales, de modo que cada lectura sigue pidiendo confirmación hasta que responsable del proyecto decida permitirla.
   ```json
   {
     "permissions": {
       "deny": [
         "mcp__render__create_web_service",
         "mcp__render__create_static_site",
         "mcp__render__create_cron_job",
         "mcp__render__create_postgres",
         "mcp__render__create_key_value",
         "mcp__render__update_environment_variables",
         "mcp__render__query_render_postgres"
       ]
     }
   }
   ```
   Los nombres de las herramientas son **[PV]**, en especial el de «lanzar despliegue». Tras conectar, se listan con `/mcp`, se añade a `deny` toda herramienta que cree, actualice, despliegue o lea variables y se registra aquí la lista definitiva **antes del primer uso**.
4. **Herramientas permitidas:**
   - listar y consultar workspaces, seleccionar workspace (solo el de evaluación);
   - listar y consultar servicios;
   - listar y consultar despliegues;
   - consultar logs y valores de etiquetas;
   - métricas.
5. **Primer uso**, solo de lectura:
   - comprobar la rama `main` y `autoDeploy: no`;
   - el SHA del último despliegue `Live`;
   - los logs de la última hora, filtrados por el servicio.

   El resultado se anota en el runbook.

**Alternativa sin MCP:** un script local de solo GET contra la API REST (`/v1/services/{id}`, `/deploys`, logs), con la key en una variable de entorno. Así se controla exactamente qué endpoints se llaman, a cambio de algo más de mantenimiento.

## 4. Controles y riesgos
| Riesgo | Control |
|---|---|
| Una key estándar permite desplegar o cambiar variables a través de la API, aunque Claude Code tenga las herramientas denegadas | Las reglas `deny` limitan solo a Claude Code. Para limitar la key en sí, hay que pedir una *scoped API key*; mientras no exista, el riesgo se acepta de forma explícita |
| Exposición de secretos en las respuestas (variables, cadenas de conexión) o en los logs | No usar herramientas de variables. La aplicación solo registra códigos de error, nunca URLs ni correos. Si aparece un valor sensible, se detiene la sesión y se rota el secreto |
| Nombre real de la herramienta de despliegue distinto del previsto | Verificarlo con `/mcp` antes del primer uso (paso 3) |
| Key olvidada | Revocarla cuando no se necesite; revisar el uso en el panel |

## 5. Autorizaciones necesarias
1. Crear la key, o solicitar el acceso anticipado a las *scoped API keys*.
2. Reconfigurar el servidor `render` local y crear `.claude/settings.local.json`.
3. El primer uso de lectura.

Desplegar, cambiar la configuración y acceder a secretos siguen requiriendo una autorización individual y no forman parte de esta propuesta.
