# Revisión generalizada de API de origen

## Alcance

Este documento conserva una revisión histórica de una API de cuentas utilizada por automatizaciones del sistema de origen. No publica hosts, rutas privadas, tokens, nombres de workflows ni IDs. Mini CRM no llama directamente a esa API; el enrichment de identidad se considera opcional y puede quedar como skipped.

## Hallazgos de seguridad y contrato

| Área | Hallazgo histórico | Implicación de diseño |
|---|---|---|
| Semántica HTTP | Algunas respuestas usaban un mismo código HTTP para éxito y error de negocio. | Validar cuerpo, campos y estado de dominio; no confiar solo en el status HTTP. |
| Proxy de servicio | Una automatización podía pasar rutas y parámetros libres a un proxy con credencial de servicio. | Alto riesgo de acceso excesivo. Preferir operaciones allowlist con autorización por acción. |
| Operaciones de escritura | Algunas operaciones modificaban estado aunque el nombre o método pareciera de lectura. | Separar lectura y escritura; no permitir efectos secundarios por GET. |
| Identidad | Las búsquedas por correo o teléfono podían ser ambiguas frente a un identificador externo. | No fusionar contactos automáticamente; mandar conflictos a revisión. |
| Webhooks | El inventario histórico no confirmó validación de firmas en todos los proveedores. | Verificar autenticidad en el adaptador o el endpoint antes de procesar eventos. |
| Payload | Los eventos contenían datos de marketing y atributos personales no necesarios para el CRM. | Aplicar allowlist, reducir retención y no enviar PII a servicios de enriquecimiento. |

## Política de integración del CRM

La aplicación recibe payloads normalizados por endpoints autenticados. El CRM valida el esquema, la identidad del evento y los límites de tamaño, aplica idempotencia y persiste la información dentro de una transacción. Los datos incompletos que afectan la atribución quedan marcados para revisión administrativa.

Las credenciales de proveedores se mantienen en n8n. La aplicación no consulta la API de origen durante su operación. Todo endpoint de destino debe sustituirse por configuración de un entorno controlado por quien lo opera.
