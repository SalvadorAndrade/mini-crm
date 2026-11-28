# Investigación histórica de integraciones n8n

## Propósito

Esta carpeta conserva aprendizajes de una revisión histórica de workflows de automatización que sirvió para delimitar el CRM. La copia de portafolio generaliza nombres de workflows, identificadores, hosts, rutas privadas y nombres de herramientas empresariales.

La investigación no constituye una conexión activa ni una garantía sobre el estado actual de ningún sistema de origen. Los findings se deben volver a verificar antes de integrar un entorno propio.

## Hallazgos técnicos preservados

- La automatización puede actuar como adaptador entre eventos externos y contratos estables del CRM.
- Los eventos de registro y compra requieren una identidad externa estable y una fecha efectiva para asociar actividad y atribución correctamente.
- La recepción de eventos puede repetirse; la deduplicación debe vivir en el sistema que controla las entidades de negocio.
- Una consulta de contexto conversacional puede crear una oportunidad sin convertir la aplicación en un sistema de mensajería.
- Un proxy genérico con credenciales de servicio amplía demasiado la superficie de acceso; conviene limitarlo a operaciones y rutas explícitas.
- Los payloads de origen pueden contener PII y campos de marketing que el CRM no necesita. La allowlist de campos y los datos sintéticos reducen exposición.
- La semántica de un estado HTTP no basta para interpretar el éxito de una respuesta de negocio.
- Fechas ausentes, flags ambiguos y entregas parciales deben quedar visibles para revisión, no inferirse silenciosamente.

## Documentos

- inventario-workflows-n8n.md: clasificación general de capacidades y límites observados.
- anexo-filtro-nombres-n8n.md: alcance de la anonimización del inventario empresarial.
- catalogo-endpoints-internos.md: lecciones de seguridad de una API de origen y sus proxies.
- crisp-followups-y-datos-crm.md: diseño de la adaptación de conversaciones de Crisp.
- matriz-capacidades-mvp.md: distingue capacidades implementadas, parciales y no conectadas.
- riesgos-y-preguntas.md: riesgos de integración y verificaciones pendientes.

Los nombres y los IDs del inventario empresarial original no se publican. La trazabilidad de producto se conserva mediante requisitos, decisiones, contratos, sprints y pruebas del CRM.
