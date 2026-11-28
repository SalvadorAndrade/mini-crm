# Investigación de n8n como fuente de datos del Mini CRM

## Objetivo
Identificar, con evidencia real y sin cambiar workflows, cómo se originan y transforman los datos que necesita el CRM: conversaciones de Crisp, registros/signup, compras/ventas e identidad del contacto. Esta investigación forma parte de la fase de requisitos; no autoriza desarrollo ni cambios externos.

## Estado
- Pendiente de inspección real de la instancia de n8n de origen (URL omitida).
- responsable del proyecto indica que hay llamadas a una API interna que consulta usuarios registrados y puede devolver una respuesta vacía si no encuentra coincidencias.
- responsable del proyecto indica que existen ejemplos del uso de conectores de Crisp por responsable del producto.
- Estos dos puntos son pistas por verificar, no contratos de API confirmados.
- El workflow Crisp denominado `Datos CRM` fue referenciado por responsable del producto: instancia de n8n de origen (URL e identificador omitidos).
- responsable del producto indicó que no se modifique ningún workflow existente y que los workflows nuevos deben usar el prefijo exacto `CRM -`.

## Preguntas de investigación

### A. Crisp
- ¿Qué payload produce el workflow `Datos CRM`?
- ¿Qué IDs estables están disponibles para conversación, contacto/persona y website/inbox?
- ¿Qué campos tienen timestamps y cuál es su zona horaria?
- ¿Cómo usa responsable del producto los conectores/nodos de Crisp en otros workflows y qué patrones son relevantes?
- ¿Qué datos llegan directamente y cuáles son enriquecidos después?
- ¿Hay mensajes, datos personales o campos que deban excluirse de persistencia/logs?

### B. Signup y usuarios registrados
- ¿Qué workflow procesa el signup y cuál es el disparador?
- ¿Qué API interna consulta los usuarios registrados? Identificar método, ruta, parámetros, autenticación por referencia (sin extraer secretos), estructura de respuesta y semántica de respuesta vacía.
- ¿Respuesta vacía significa “usuario no existe”, “sin resultados” o error transformado? Verificar ramas de manejo de errores.
- ¿Cuál es el identificador estable del contacto y cómo se normalizan correo/teléfono?
- ¿Qué evento o fecha indica el registro efectivo?

### C. Compra/ventas
- ¿Qué workflow detecta la compra?
- ¿Cuál es el ID único de la transacción/evento, fecha efectiva, importe, moneda y estado?
- ¿Hay reintentos y qué identificador estable permite la idempotencia?
- ¿Cómo se correlaciona la compra con el contacto y con una oportunidad?
- ¿Qué significa “venta” en el flujo real (compra aprobada, saldo, recarga u otro evento)? No asumir hasta verificar.

### D. Operación y límites
- ¿Qué workflows están activos y cuáles son relevantes para signup, compra y Crisp?
- ¿Qué nodos son origen de datos y cuáles son transformaciones?
- ¿Qué dependencias internas, webhooks y credenciales referenciadas existen? Registrar solo nombre/tipo de credencial, nunca su valor.
- ¿Qué puede verificarse con datos de prueba sin disparar efectos comerciales?
- ¿Qué información mínima necesita el CRM para cumplir los criterios de responsable del producto?

## Método seguro de inspección

1. Preferencia inicial: usar el MCP de n8n ya configurado en el VPS si permite una inspección estrictamente de solo lectura. Ejecutar una única auditoría consolidada y devolver un informe estructurado y sanitizado para evitar intercambios manuales repetidos.
2. Antes de usar una API key, comprobar en la instancia qué scopes ofrece el plan y qué acceso conceden. No asumir que una API key es de solo lectura.
3. La documentación oficial de n8n indica que las API keys de instancias Enterprise pueden restringirse por scopes; en instancias no Enterprise, las keys tienen acceso completo a los recursos y capacidades de la cuenta. Por eso, si no existen scopes de solo lectura, preferir el MCP existente en modo read-only. Si se necesita una key amplia, solicitar confirmación consciente antes de crearla y usarla.
4. Si se autoriza una API key: etiqueta clara, expiración corta, almacenamiento local fuera de Git, variable de entorno o gestor de secretos, nunca pegarla en chats ni incluirla en comandos guardados. Usar solo llamadas HTTP GET durante la investigación. No consultar ni exportar valores de credenciales.
5. No activar, desactivar, editar, ejecutar manualmente, importar ni borrar workflows existentes. No enviar pruebas a webhooks productivos.
6. Si un MCP o key no puede garantizar la lectura exclusiva, detenerse y documentar la limitación.

Referencia oficial: https://docs.n8n.io/api/authentication/

## Resultado esperado
Crear un informe posterior, una vez inspeccionada la instancia, con:
- Inventario de workflows relevantes (ID, nombre, activo/inactivo, propósito inferido con evidencia).
- Diagrama textual de las rutas de datos para Crisp, signup y compra.
- Contratos de eventos con campos necesarios y ejemplos sintéticos/anónimos.
- Identificadores y estrategia de correlación disponible.
- Casos de respuesta vacía, error y reintento.
- Riesgos, campos faltantes y preguntas que realmente requieran a responsable del producto.
- Recomendación de la integración mínima para el MVP y datos que quedan fuera del alcance.

No registrar payloads con datos personales reales, secretos ni exportaciones completas de workflows en el repositorio.

## Condición de cierre
La investigación se considera terminada solo cuando los contratos y las rutas relevantes estén respaldados por evidencia real, las incertidumbres estén anotadas y responsable del proyecto apruebe los requisitos actualizados. Hasta entonces, no se debe diseñar una integración basándose en suposiciones.
