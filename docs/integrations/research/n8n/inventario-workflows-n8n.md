# Inventario generalizado de capacidades de automatización

## Contexto y método

La investigación histórica revisó definiciones y registros de automatización disponibles en el contexto de origen. En esta copia se omitieron nombres e IDs de workflows, URLs internas, identificadores de ejecución y nombres de sistemas empresariales. La lista no intenta reproducir el inventario original.

## Patrones de integración observados

| Categoría | Patrón técnico | Relevancia para Mini CRM |
|---|---|---|
| Evento de conversación | Un router de eventos recibe una acción de Crisp y deriva el identificador de conversación a un workflow. | Puede iniciar la consulta de contexto conversacional. |
| Contexto de usuario | Un workflow de automatización consulta un servicio de cuenta para resolver identidad y datos de perfil. | Requiere minimizar PII y restringir operaciones de lectura. |
| Registro | Un evento de alta recorre uno o más pasos antes de llegar a consumidores posteriores. | El CRM necesita una señal estable de registro, con ID externo y fecha efectiva. |
| Compra | Eventos de venta pueden llegar por varios emisores y representar estados distintos. | La clasificación, idempotencia y atribución deben quedar en el CRM. |
| Seguimiento | Workflows pueden crear notas, cambiar estado o enviar comunicaciones. | Estas acciones no forman parte del workflow de captura de contexto del CRM. |

## Hallazgos que guiaron el diseño

1. El flujo del CRM no debe asumir que un evento recibido es único.
2. Las fuentes observadas no garantizaban un identificador de evento ni timestamps de negocio completos.
3. Los workflows intermedios podían transformar o filtrar datos antes de que llegaran al consumidor.
4. Las acciones de escritura sobre cuentas y las consultas de lectura estaban detrás de una interfaz genérica; esa frontera no era suficientemente restrictiva para reutilizarla sin rediseño.
5. El CRM implementa sus contratos y su persistencia independientemente del inventario de workflows del entorno de origen.
6. Los adaptadores de n8n del portafolio permanecen desactivados de forma predeterminada y requieren configuración propia.

## Limitación

Los datos de esta investigación describen un corte histórico de sistemas externos. No son dependencias de ejecución del nuevo repositorio, no se incluyen como exports y no se deben usar para operar o contactar servicios de terceros.
