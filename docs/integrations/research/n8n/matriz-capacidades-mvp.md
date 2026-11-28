# Matriz de capacidades del Mini CRM

| Capacidad | Estado en el código | Evidencia o límite |
|---|---|---|
| Contactos y datos de identificación | Implementado | Modelo de contactos, identificadores normalizados y reglas de conflicto. |
| Pipeline de oportunidades | Implementado | Crear, editar, asignar y mover oportunidades con control de concurrencia. |
| Seguimientos | Implementado | Actividad, próximo contacto, colas de seguimiento y reglas de vencimiento. |
| Dashboard | Implementado parcialmente | Métricas de seguimiento y atribución están en la aplicación; no se afirma una integración analítica externa. |
| Acción de Crisp y snapshot de conversación | Implementado en código | Workflow, endpoint autenticado y panel de oportunidad. Requiere credenciales y configuración propias. |
| Enrichment con OpenAI | Implementado de forma opcional | El workflow valida el schema de salida y puede continuar sin insights. Requiere una API key externa no incluida. |
| Eventos de registro | Implementado en el CRM y en adaptador n8n | El endpoint aplica validación e idempotencia. No hay fuente de producción conectada en esta copia. |
| Eventos de compra | Implementado en el CRM y en adaptador n8n | Incluye estado de revisión, atribución e idempotencia. La completitud del evento depende de la fuente configurada. |
| Simuladores de registro y compra | Implementados | Workflows y tests usan cuentas y datos sintéticos. |
| Enriquecimiento desde la API de origen | No conectado | El flujo permite omitirlo sin bloquear la creación de oportunidad. |
| Comunicaciones y seguimiento externo | Fuera del alcance implementado | La aplicación no envía mensajes ni modifica sistemas externos. |

## Interpretación

“Implementado en código” no significa que exista un tenant externo activo o que una demostración pública esté disponible. El alcance del portafolio se verifica desde el repositorio; la integración operativa requiere configurar servicios propios.
