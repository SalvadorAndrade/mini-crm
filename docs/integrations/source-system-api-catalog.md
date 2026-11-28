# Catálogo generalizado del servicio de origen

## Propósito y alcance

Este documento conserva decisiones de una revisión histórica de un servicio de cuentas y datos usado por automatizaciones del sistema de origen. Sus hosts, rutas exactas, nombres internos, IDs y credenciales se omitieron. Mini CRM no depende de ese servicio en ejecución.

## 1. Frontera de integración

Los workflows históricos consultaban un servicio de datos de cuenta y, en algunos casos, escribían información de usuario. Parte del acceso pasaba por un proxy genérico con una credencial de servicio. Esa combinación de rutas arbitrarias y permisos amplios se consideró de alto riesgo y no se copió como dependencia de Mini CRM.

## 2. Lecciones sobre consultas de cuenta

- Un status HTTP exitoso no garantiza que el resultado de negocio sea válido.
- La búsqueda por correo, teléfono e identificador externo debe tener reglas de precedencia explícitas.
- Una coincidencia por datos de contacto no autoriza a fusionar registros cuando existe conflicto de identidad.
- Los endpoints de lectura deben exponer solo los campos requeridos y no incluir tokens, datos fiscales, direcciones IP ni eventos de marketing.

## 3. Lecciones sobre eventos

Los eventos de registro y compra pueden carecer de un identificador único o de una fecha efectiva. El CRM adopta claves de idempotencia basadas en la identidad de negocio disponible y conserva las operaciones incompletas para revisión, en vez de inferir un estado.

## 4. Decisiones conservadas

- El CRM es el sistema de registro para oportunidades, actividad y atribución.
- La automatización transmite contratos normalizados y minimizados.
- Los proveedores externos y sus credenciales se configuran fuera del código versionado.
- La aplicación no realiza consultas directas al servicio histórico de origen.

## 5. Enriquecimiento de una oportunidad: qué guardar

El panel de conversación conserva únicamente la referencia necesaria para regresar al contexto de Crisp y un snapshot de los insights estructurados que el workflow puede producir. El snapshot es opcional. Campos omitidos o inválidos no bloquean la creación de la oportunidad.

El esquema de datos y la política de minimización están descritos en [el modelo de datos](../architecture/modelo-datos.md) y en [los contratos de integración](../specs/03-contratos-integracion.md).

## 6. Extracción con OpenAI: contrato opcional de insights

El workflow envía el texto minimizado de la conversación, sin email ni teléfono, a OpenAI cuando la configuración lo permite. La salida se valida por campos, límites y procedencia explícita o inferida. Una respuesta ausente, rechazada o inválida se descarta y la oportunidad puede continuar sin insights.

Esta integración requiere configurar la credencial de OpenAI fuera del repositorio. El estado de la copia no implica que la llamada externa esté habilitada.

## 7. Retención y minimización

La aplicación persiste los campos de CRM requeridos y no guarda en el registro del evento todo el payload recibido. Las pruebas usan valores sintéticos. Los logs no deben incluir credenciales, conversaciones completas ni datos personales.

## 8. Estado de verificación

Los detalles operativos del servicio de origen eran una dependencia externa y no forman parte de esta copia. Los hallazgos anteriores se conservan como lecciones arquitectónicas; no son una auditoría actual del proveedor ni una autorización para conectarlo.
