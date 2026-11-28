# Especificaciones

## Propósito
Esta carpeta contendrá la especificación aprobada del Mini CRM: alcance, requisitos funcionales y no funcionales, reglas de negocio, flujos, criterios de aceptación y escenarios límite.

## Estado
**Especificación consolidada propuesta para revisión (2026-10-24); no aprobada.** No autoriza implementación.

| Documento | Contenido |
|---|---|
| [00-registro-decisiones.md](00-registro-decisiones.md) | Decisiones confirmadas (`DC-*`, incluido el principio de simplicidad DC-10), recomendaciones (`R-*`), pendientes (`P-*`), contradicciones y su resolución |
| [01-especificacion-funcional.md](01-especificacion-funcional.md) | Entidades, etapas, seguimientos, reglas temporales, identidad, Crisp, atribución, indicadores y alcance inicial frente a avanzado |
| [02-criterios-aceptacion.md](02-criterios-aceptacion.md) | Criterios `AC-*` verificables con trazabilidad `responsable del producto-*` |
| [03-contratos-integracion.md](03-contratos-integracion.md) | Contratos lógicos de Crisp, signup y compra |
| [auth-email-allowlist.md](auth-email-allowlist.md) | Autenticación (correo y contraseña con allowlist) y autorización |
| [crisp-alta-automatica-oportunidad.md](crisp-alta-automatica-oportunidad.md) | Decisión funcional del botón «Datos CRM» |
| [eventos-signup-compra-pendientes.md](eventos-signup-compra-pendientes.md) | Alcance confirmado de signup y compra (contrato detallado en 03) |

## Convenciones
- Referenciar los IDs estables `responsable del producto-*` de los requisitos originales.
- Distinguir requisitos explícitos, decisiones de diseño y supuestos pendientes.
- Expresar criterios de aceptación de forma verificable.
- No implementar funcionalidades hasta que los requisitos, las especificaciones y el plan estén aprobados.
