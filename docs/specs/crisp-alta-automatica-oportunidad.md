# Decisión funcional — Alta automática de oportunidad desde Crisp

**Estado:** decisión funcional confirmada por responsable del proyecto; pendiente de diseño técnico, pruebas y aprobación de fase.
**Origen:** aclaración del responsable del Mini CRM, 2026-10-23.
**Relación:** requisitos originales de responsable del producto en `docs/requirements/`; investigación técnica en `docs/integrations/research/n8n/`.
**Consolidación 2026-10-24:** la regla de reutilizar o crear (DC-11, confirmada por responsable del proyecto) está en [01-especificacion-funcional.md §7](01-especificacion-funcional.md#7-alta-desde-crisp) y el contrato lógico en [03-contratos-integracion.md §1](03-contratos-integracion.md#1-crisp--datos-crm). Esta decisión funcional no cambia.

## Comportamiento esperado

1. Durante la atención de un cliente o prospecto en Crisp, el agente identifica una oportunidad comercial.
2. El agente presiona el botón **«Datos CRM»** de la conversación. El botón envía el evento `crm_info` hacia n8n mediante la integración existente.
3. El punto de entrada preparado por responsable del producto es el workflow **`workflow de Crisp existente (identificador omitido)`** (workflow de plugin de Crisp para datos del CRM). **responsable del proyecto autoriza expresamente modificar este workflow específico** para implementar el flujo. Esta excepción no autoriza modificar otros workflows.
4. n8n obtiene los datos disponibles de la conversación/contacto y consulta, cuando sea posible y necesario, los endpoints de la API del sistema de origen para enriquecer el perfil.
5. n8n entrega la información normalizada al backend del Mini CRM. El CRM identifica o registra el contacto y **crea automáticamente la oportunidad**, sin una pantalla intermedia de confirmación.
6. La oportunidad queda vinculada a la conversación de Crisp y disponible en el pipeline para asignación, notas, seguimiento y próxima fecha.

## Criterios de aceptación propuestos para validar en la especificación

- Al presionar «Datos CRM», se crea una oportunidad persistente en el Mini CRM sin confirmación manual adicional.
- La oportunidad conserva un identificador estable de la conversación Crisp, para consultar su origen.
- Si el contacto todavía no existe en el sistema de origen, puede registrarse como prospecto con los datos disponibles en Crisp; no se exige una cuenta en el sistema de origen.
- Repetir el mismo evento no crea oportunidades abiertas duplicadas para la misma conversación de forma accidental; la política exacta para múltiples oportunidades legítimas queda pendiente de diseño.
- Si la API del sistema de origen falla o no encuentra coincidencias, la oportunidad no se pierde; el enriquecimiento puede quedar pendiente.
- Los datos provenientes de Crisp y de la API del sistema de origen se validan y normalizan antes de persistirse.
- La identificación y asignación del agente responsable, cuando no sea inequívoca, queda pendiente de diseño; no inventar responsables.

## Responsabilidades propuestas

- **Crisp:** origen de la acción manual y de la referencia de conversación.
- **n8n:** recepción del evento, orquestación y enriquecimiento con la API del sistema de origen.
- **API del sistema de origen:** aporta datos existentes de cuentas y contactos; el pipeline nuevo reside en el CRM.
- **Backend Mini CRM:** persistencia y reglas de contacto, oportunidad, seguimiento e idempotencia.

## Alcance y restricciones

- **Excepción acotada:** se permite modificar `workflow de Crisp existente (identificador omitido)`. Los demás workflows existentes siguen siendo de solo referencia y no deben modificarse.
- Los workflows adicionales creados para el CRM usarán el prefijo exacto `CRM -` conforme a las directrices originales de responsable del producto.
- La autorización funcional de responsable del proyecto **no sustituye** la autorización operativa de responsable del producto que corresponda para desplegar cambios en producción. No modificar, activar ni ejecutar n8n productivo sin cumplir ese requisito.
- No se asume que el router de eventos de Crisp de origen deba cambiarse ni que el payload, autenticación o contratos estén confirmados. Verificarlos en la fase de diseño/pruebas.
- Este documento registra la decisión funcional; no implica implementación, despliegue ni aprobación automática de la fase de especificación.
