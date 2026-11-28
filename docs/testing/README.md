# Pruebas y evidencias

## Propósito
Esta carpeta contendrá la estrategia de pruebas, casos manuales y automatizados, datos de demo, evidencias de ejecución y resultados de aceptación.

## Estado
- Existen pruebas del bootstrap (Vitest del healthcheck, Playwright de la página inicial y smoke de Compose) con evidencias en [sprint-000-evidence.md](sprint-000-evidence.md).
- Sprint 001: exposición mínima, `/api/health/db`, smoke de Compose ampliado y pgbouncer; verificación en la URL de Render; evidencias en [sprint-001-evidence.md](sprint-001-evidence.md).
- Sprint 002: estructura visual, axe, responsive y shell autenticado; evidencias en [sprint-002-evidence.md](sprint-002-evidence.md).
- Sprint 003: contactos, oportunidades, pipeline con paginación keyset, permisos de Supabase verificados y E2E como `crm_poc_app`; evidencias en [sprint-003-evidence.md](sprint-003-evidence.md).
- Los criterios de aceptación funcionales están propuestos en [02-criterios-aceptacion.md](../specs/02-criterios-aceptacion.md); ninguno se ha ejecutado todavía.

## Áreas mínimas previstas
- Acceso autorizado y rechazo de usuarios no autorizados.
- Crear, editar, consultar y mover oportunidades.
- Seguimientos, vencimiento y abandono según las definiciones de responsable del producto.
- Correlación de contactos y referencias de Crisp.
- Webhooks de signup y compra, incluidos reintentos e idempotencia.
- Exactitud de indicadores respecto a los eventos persistidos.
- Demo completa en el entorno desplegado.


Las capturas de Sprint 002 y Sprint 003 se excluyeron de esta copia pública porque muestran la identidad visual del contexto de origen. Se conservaron los registros textuales de pruebas; los archivos fuente no se modificaron.
