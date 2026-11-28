# Arquitectura y decisiones técnicas

## Propósito
Esta carpeta contendrá la arquitectura de la solución, componentes, límites de confianza, modelo de datos, integraciones, seguridad y registros de decisiones de arquitectura (ADR).

## Estado
responsable del producto delegó la elección tecnológica (PRD-RST-004).
- **Aprobados:** [ADR-001](adr-001-deployment-portability.md) (hosting y portabilidad) y [ADR-002](adr-002-application-stack.md) (stack; bootstrap en `main`).
- **Enfoque aprobado (2026-10-24), con verificaciones pendientes:** [ADR-003](adr-003-idempotencia-webhooks.md) (webhooks idempotentes; HMAC o token, P-15) y [ADR-004](adr-004-sesiones-autorizacion.md) (sesiones y autorización; compatibilidad, P-16).
- **Propuesto para revisión:** [modelo de datos](modelo-datos.md).
- **Guía visual:** [design-system.md](design-system.md) y [lenguaje UX/UI](ux-ui-language.md) (login, sidebar dual, dashboard operativo, pipeline y timeline).

## Convenciones
- Documentar cada decisión significativa en un ADR con contexto, opciones, decisión, consecuencias y estado.
- Verificar los contratos reales de Crisp y de los webhooks de signup/compra antes de diseñar sus integraciones.
- Documentar seguridad, autenticación, gestión de secretos, idempotencia y separación entre prueba y producción.
- No efectuar cambios en sistemas productivos sin autorización de responsable del producto.
