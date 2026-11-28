# Riesgos y verificaciones de integración

## Riesgos técnicos conservados

| Riesgo | Tratamiento en el diseño actual | Verificación necesaria para un destino propio |
|---|---|---|
| Entrega repetida o fuera de orden | Claves idempotentes y transacciones en el CRM; reglas de compra conservadoras. | Repetir eventos con el mismo identificador y comprobar que no se creen duplicados. |
| Identidad ambigua | Prioridad de identificadores estables; conflictos requieren revisión, sin fusión automática. | Confirmar contrato y unicidad del ID externo del proveedor. |
| Timestamp ausente o sin zona | El adaptador no inventa fechas; compra incompleta puede quedar pendiente de revisión. | Confirmar el campo y la semántica temporal de cada fuente. |
| Proxy con acceso amplio | El CRM no depende directamente de la API de origen. | Sustituir cualquier proxy por una interfaz allowlist con permisos mínimos. |
| Autenticación de webhooks de terceros | Los endpoints del CRM usan Bearer por integración sobre HTTPS. | Configurar secretos por entorno y comprobar firma/autenticación del proveedor. |
| Payload con PII | Contratos allowlist, minimización y datos sintéticos en las pruebas. | Inspeccionar exports, execution data, screenshots y logs antes de publicar o activar. |
| Dependencias externas sin configuración | Workflows comienzan deshabilitados; URLs e IDs son marcadores. | Importar inactivos, revisar credenciales, probar con datos sintéticos y revertir el interruptor. |
| Cambios del proveedor | Contratos versionados; el proyecto no controla APIs externas. | Añadir pruebas de contrato y revisar la compatibilidad antes de una activación. |

## Decisiones ya reflejadas

- El CRM decide idempotencia, atribución, transacciones y estados de revisión.
- n8n adapta eventos, pero no recibe credenciales persistidas en los JSON.
- Una lista de cuentas vacía deniega el envío.
- La importación por sí sola no activa workflows.
- No se atribuye estado operativo externo a esta copia del portafolio.

## Preguntas previas a una futura conexión

1. ¿Qué sistema propio emite el evento y quién es responsable de su contrato?
2. ¿Qué identificador y timestamp son estables y cuál es su semántica?
3. ¿Qué autenticación soporta el emisor y cómo se rotan sus credenciales?
4. ¿Qué campos son estrictamente necesarios para el CRM?
5. ¿Cómo se prueba, detiene y revierte una integración sin afectar la fuente?
