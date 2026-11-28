# Integración de conversaciones de Crisp con el CRM

## Contexto

La integración conecta una acción de conversación con una oportunidad del Mini CRM. Crisp se conserva como proveedor técnico de la integración; los nombres e IDs de workflows del entorno anterior se omitieron.

## Comportamiento implementado en el adaptador

- Recibe el identificador de una conversación.
- Consulta metadatos y mensajes mediante la API de Crisp.
- Normaliza contacto y referencia de conversación.
- Puede solicitar a OpenAI una extracción estructurada de contexto comercial.
- Valida la salida frente a un schema allowlist antes de enviar el evento al CRM.
- Envía solo el evento autenticado al endpoint del CRM.
- No envía mensajes a Crisp, no agrega notas, no cambia el estado de la conversación y no accede al sistema de cuentas de origen.

La extracción de OpenAI es opcional. Email y teléfono se toman del contacto y no se pasan al modelo; si la respuesta del modelo falta, se niega o no cumple el contrato, el workflow puede enviar el evento sin insights. El CRM valida el payload nuevamente.

## Decisiones y límites

- Una conversación puede generar una oportunidad sin resolver una cuenta externa.
- Las consultas de identidad contra servicios externos no están activas en esta copia.
- El identificador de conversación permite deduplicar reintentos y mantener el enlace de origen.
- Los textos deben tratarse como información potencialmente sensible. Las pruebas usan exclusivamente datos sintéticos.
- El workflow necesita credenciales del destino y una configuración de website de Crisp; los valores no se incluyen aquí.

## Verificación

El repositorio contiene el workflow JSON, sus fuentes, el JSON Schema y pruebas locales del parsing y de la integración CRM/n8n. No se importó ni ejecutó este workflow en un servicio externo como parte de esta copia.
