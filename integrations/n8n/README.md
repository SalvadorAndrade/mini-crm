# Automatización con n8n

## Alcance de esta copia

El repositorio conserva tres workflows de integración, cuatro simuladores sintéticos, sus fuentes JavaScript y contratos JSON Schema. n8n es la capa de orquestación: adapta eventos externos y llama a webhooks autenticados del CRM. La validación, idempotencia, transacciones y persistencia pertenecen al CRM.

Los archivos no contienen credenciales funcionales ni identificadores de workflows de una instancia. Las URL con example.test son marcadores no operativos. La copia no está conectada a un n8n, Crisp, OpenAI, Supabase ni Render externo.

## Inventario

| Archivo | Responsabilidad | Evidencia en esta copia |
|---|---|---|
| workflows/datos-crm.json | Lee una conversación de Crisp, minimiza el contexto, solicita extracción opcional a OpenAI y prepara un evento para el CRM. | Código del workflow, schema y pruebas locales. |
| workflows/crm-signup.json | Normaliza un evento de registro y lo envía al webhook de signup. | Código, contrato y simuladores. |
| workflows/crm-compra.json | Normaliza un evento de compra y lo envía al webhook de purchase. | Código, contrato y simuladores. |
| test/simulador-signup.json | Ejecuta escenarios sintéticos contra el workflow de signup importado. | No contiene credenciales ni llama fuentes de producción. |
| test/simulador-compra.json | Ejecuta escenarios sintéticos contra el workflow de purchase importado. | No contiene credenciales ni llama fuentes de producción. |
| test/simulador-demo-signup.json y simulador-demo-compra.json | Preparan eventos sintéticos para una demostración de extremo a extremo. | Requieren IDs nuevos del destino y configuración manual. |

Los fuentes están en src/, los contratos en schemas/ y el registro histórico generalizado en history/CHANGELOG.md. El único workflow histórico retenido es un esqueleto sanitizado; la exportación original no forma parte de esta copia.

## Contratos y reglas de seguridad

- El CRM recibe signup en /api/webhooks/signup, purchase en /api/webhooks/purchase y Crisp en /api/webhooks/crisp.
- La autenticación del webhook usa credenciales Bearer por integración. Los valores se administran fuera del repositorio, en el gestor de credenciales del entorno.
- Los adaptadores envían una lista explícita de campos. Los campos de origen no incluidos en el contrato se descartan.
- La fecha de registro y la fecha efectiva de compra no se inventan a partir de la hora de ejecución.
- Una compra incompleta o dudosa puede quedar pendiente de revisión en el CRM.
- Los adaptadores de signup y compra inician con enabled en false y allowed_user_ids vacío. La lista vacía deniega todo; la activación requiere una configuración consciente en el destino.
- Los simuladores usan datos sintéticos con el dominio reservado example.test.

La autenticación implementada usa un secreto Bearer sobre HTTPS. No describirla como firma HMAC.

## Importación en un entorno propio

1. Genera o revisa el JSON con las herramientas locales de este repositorio.
2. Importa cada workflow como uno nuevo en tu propia instancia de n8n; el export sanitizado no conserva IDs de workflows externos.
3. Sustituye la URL marcador del CRM por una URL HTTPS de un entorno que controles.
4. Asigna credenciales del proveedor y del webhook desde el gestor de n8n. No escribas sus valores en el JSON, los logs o el chat.
5. En los simuladores, configura las referencias del workflow importado en el destino.
6. Ejecuta primero los simuladores con el interruptor apagado. Revisa que la compuerta impida enviar eventos.
7. Para pruebas con un CRM propio, habilita únicamente una cuenta de prueba sintética y revierte la compuerta al terminar.
8. Conserva los workflows nuevos inactivos hasta completar su revisión y prueba local.

No uses datos reales de clientes en las pruebas de portafolio. La documentación histórica describe un entorno anterior; no es una guía para operar servicios de terceros.

## Generación y comprobaciones

- node scripts/n8n-build.mjs genera los JSON desde integrations/n8n/src/.
- node scripts/n8n-json-check.mjs <archivo.json> valida estructura y busca patrones sensibles sin imprimir valores.
- Las pruebas locales relacionadas están en test/n8n-*.test.ts y src/integrations/*.test.ts.

Estos comandos no se ejecutaron durante la preparación de esta copia. El paquete de dependencias no está instalado aquí.

## Historial y privacidad

La cronología de history/CHANGELOG.md conserva decisiones y resultados tal como fueron registrados para el proyecto de origen, con nombres de personas, URLs privadas e IDs de workflows omitidos. Las anotaciones históricas sobre importación o pruebas externas no se verificaron nuevamente para esta copia. Requieren configuración propia antes de ser repetidas.
