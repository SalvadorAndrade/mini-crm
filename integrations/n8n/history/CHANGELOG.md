# Historial técnico de los workflows n8n

## Nota de alcance

Este documento conserva la secuencia técnica registrada para el proyecto de origen. Personas, marcas empresariales, URLs internas, IDs de workflows y datos de ejecución se generalizaron. Las referencias a una importación o prueba externa son anotaciones históricas y no describen el estado actual de esta copia. No se conserva aquí una instancia operativa ni credenciales.

## Hitos registrados

### 2026-11-04 — estructura inicial y workflow de Crisp

Se creó una estructura versionada para fuentes, schemas, workflows de trabajo y pruebas. La revisión histórica describía un esqueleto de workflow activado por una acción del plugin de Crisp. La copia actual conserva solo un JSON sanitizado de ese esqueleto; se excluyeron exportaciones con datos fijados o metadatos privados.

El primer diseño funcional se mantuvo de solo lectura respecto a la conversación: obtiene metadatos y mensajes, no envía mensajes ni modifica el estado de Crisp. La extracción con OpenAI es opcional. Una respuesta ausente o inválida no debe impedir crear la oportunidad; la aplicación vuelve a validar los datos recibidos.

### 2026-11-06 — validación de configuración de Crisp

La anotación histórica registró una falla por configuración incompleta del identificador de sitio de Crisp. La solución fue validar la configuración antes de ejecutar llamadas externas y documentar el dato como configuración específica del destino. El valor privado no se conserva en esta copia.

### 2026-11-08 — adaptadores de registro y compra

Se añadieron dos workflows nuevos para adaptar eventos de registro y compra, más simuladores sin conexión a las fuentes de origen. La responsabilidad de deduplicación quedó en el CRM, mediante claves de idempotencia y restricciones de base de datos.

Los adaptadores no derivan fechas de negocio a partir del reloj de ejecución. El registro requiere una fecha efectiva; una compra con información incompleta puede ser enviada para clasificación y revisión en el CRM. Los campos no incluidos en el contrato se descartan.

### 2026-11-10 — anotación de validación histórica

El registro original afirma que los workflows y simuladores fueron importados y ejecutados en el entorno de evaluación de ese momento. Esta copia no incluye IDs, resultados de ejecución ni conexión a ese entorno, y no repite esa validación como resultado actual.

### 2026-11-11 a 2026-11-13 — protección fail-closed

Se incorporó una compuerta explícita por cuenta sintética y un interruptor. Una lista vacía, mal formada o que no incluya la cuenta deniega el envío. Una revisión posterior corrigió el comportamiento para que la lista vacía nunca significara “todas las cuentas”. El estado de revisión comercial de una compra lo decide el CRM.

### 2026-11-16 — escenarios adicionales de los simuladores

Se registraron escenarios de duplicado, sandbox, cuenta no autorizada, compra incompleta y fechas configurables por nombre o ruta. Los escenarios están diseñados para probar las reglas de los adaptadores sin invocar las fuentes originales.

### 2026-11-19 — simuladores para demostración integral

Se añadieron simuladores que describen el recorrido de una conversación de Crisp y eventos sintéticos de registro y compra. La anotación de origen indica que no se importaron ni ejecutaron en esa fecha. Las referencias a contactos y configuraciones del entorno se eliminaron de esta copia.

## Invariantes de diseño conservados

- Credenciales y endpoints se configuran en el entorno de destino, fuera del repositorio.
- Los eventos se minimizan antes de llegar al CRM.
- El CRM autentica, valida, deduplica y persiste los eventos.
- Los adaptadores fallan de forma cerrada cuando la compuerta no está habilitada.
- Los datos sintéticos se usan para pruebas y demostraciones.
- La integración externa requiere revisión independiente de configuración, permisos y payloads.
