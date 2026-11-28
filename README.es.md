# Mini CRM — Sales Pipeline & Customer Follow-up

Caso de estudio independiente del ciclo de entrega de software: desde los requerimientos de negocio y criterios de aceptación hasta la arquitectura, implementación, workflows de integración y evidencia documentada de validación.

**Autor:** Salvador Martínez Andrade · **Rol:** Technical Project Manager y responsable técnico individual · **Estado:** código y documentación; no se afirma que exista una demo pública ni integraciones externas activas.

[Read this README in English](README.md)

![Next.js](https://img.shields.io/badge/Next.js-16.4.6-000000?logo=next.js&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-5.9.3-3178C6?logo=typescript&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white) ![n8n](https://img.shields.io/badge/n8n-workflows-EA4B71?logo=n8n&logoColor=white)

## Project Highlights

| Evidencia | Alcance verificado |
|---|---|
| Alcance y estado de sprints | El plan maestro define 13 alcances del MVP (001–013). El Sprint 000 de bootstrap está cerrado; el Sprint 013 figura como completado pendiente de revisión; el Sprint 014 está planificado y no ejecutado. Los estados varían por sprint; no se afirma un total agregado de sprints completados. |
| Decisiones de arquitectura | 5 Architecture Decision Records (ADR-001–ADR-005). |
| Automatización | 3 workflows n8n principales y 4 simuladores sintéticos. |
| Trazabilidad | Requerimientos, criterios de aceptación, planes de sprint, pruebas y evidencia fechada se relacionan en el repositorio. |

## Explora el proyecto

- [Caso de estudio](docs/portfolio/case-study.md)
- [Gestión del proyecto](docs/portfolio/project-management.md)
- [Arquitectura del sistema y ADR](docs/architecture/README.md)
- [Retrospectiva técnica](docs/portfolio/engineering-retrospective.md)
- [Requerimientos y criterios de aceptación](docs/specs/README.md)
- [Planificación de sprints](docs/planning/README.md)
- [Evidencia de pruebas](docs/testing/README.md)
- [Workflows de integración](integrations/n8n/README.md)

## Mi rol

Lideré la entrega de producto y tecnología principalmente como responsable técnico individual. Mi trabajo incluyó traducir necesidades en requerimientos, planificar entregas incrementales, registrar decisiones de arquitectura, implementar la aplicación y las integraciones, y definir criterios de aceptación y evidencia de validación. Las herramientas de desarrollo asistido por IA apoyaron el proceso bajo especificaciones; no reemplazaron la revisión técnica ni la validación. Este caso no atribuye liderazgo de equipos.

## Problema y objetivos

La actividad comercial puede quedar fragmentada entre conversaciones, registros, compras y seguimientos manuales. El CRM modela contactos y oportunidades, registra actividad y recibe eventos normalizados mediante contratos explícitos. Los administradores pueden revisar compras inciertas antes de que afecten la atribución y los indicadores.

## Funcionalidades implementadas

- Inicio de sesión y recuperación de cuenta mediante Supabase Auth, con autorización de roles en servidor.
- Gestión de contactos y oportunidades, pipeline comercial y control de concurrencia optimista.
- Programación de seguimientos, línea de actividad e indicadores.
- Administración de usuarios, eventos de integración y compras por revisar.
- Webhooks autenticados para eventos de conversación, registro y compra.
- Idempotencia de eventos, escrituras transaccionales, revisión de conflictos de identidad, atribución de compras y confirmación o rechazo por un administrador.
- Workflows n8n versionados, schemas, adaptadores y simuladores sintéticos.

Estas capacidades están presentes en el código y las exportaciones locales. No implican una conexión con una instancia externa de n8n ni con un sistema productivo de origen.

## Capturas de pantalla

> Estas capturas ilustrativas se basan en la interfaz original. Los datos mostrados y algunos elementos visuales se modificaron para anonimización. Son imágenes estáticas de documentación, no una demo en vivo.

### Inicio (Dashboard)
Indicadores comerciales y operativos.

![Dashboard con indicadores comerciales y operativos](docs/portfolio/screenshots/dashboard.png)

### Pipeline
Gestión de oportunidades por etapa.

![Pipeline con oportunidades organizadas por etapa](docs/portfolio/screenshots/pipeline.png)

### Seguimientos
Control de actividades, vencimientos y seguimientos pendientes.

![Seguimientos con actividades y fechas de vencimiento](docs/portfolio/screenshots/follow-ups.png)

### Contactos
Administración de contactos.

![Contactos en la tabla de administración](docs/portfolio/screenshots/contacts.png)

### Validación de compras
Revisión de compras antes de confirmar su atribución.

![Validación de compras pendientes de revisión](docs/portfolio/screenshots/purchase-validation.png)

## Arquitectura

```mermaid
flowchart LR
  User[Usuario del CRM] --> Web[Next.js App Router]
  Web --> Auth[Identidad Supabase Auth]
  Web --> DAL[Autorización y servicios CRM en servidor]
  DAL --> DB[(PostgreSQL mediante Drizzle)]
  Sources[Fuentes externas de eventos] --> N8N[Adaptadores n8n]
  Crisp[Conversación Crisp] --> N8N
  N8N --> OpenAI[Enriquecimiento OpenAI, si se configura]
  N8N --> Hooks[Webhooks autenticados del CRM]
  Hooks --> DB
  DB --> Review[Revisión administrativa e indicadores]
```

El CRM controla la validación, idempotencia, transacciones de negocio y persistencia. n8n coordina proveedores y transforma eventos de origen a los contratos del CRM. Los endpoints, credenciales e IDs de workflows deben configurarse para el entorno de destino.

## Workflows de integración

El repositorio contiene tres exports principales: enriquecimiento de conversaciones Crisp, registro hacia el CRM y compra hacia el CRM. Cuatro workflows simuladores ofrecen ejemplos sintéticos. El CRM expone sus handlers correspondientes bajo `/api/webhooks/`.

Para importar workflows se deben asignar credenciales de destino y configurar la URL base del CRM. Los simuladores contienen placeholders para las referencias de workflows en la instancia n8n de destino. Esta copia no verificó importaciones ni ejecuciones externas. Consulta la [guía de workflows de integración](integrations/n8n/README.md).

## Tecnología

| Área | Stack |
|---|---|
| Aplicación | Next.js 16.4.6, React 19.3.1, TypeScript 5.9.3 |
| UI | Tailwind CSS 4.3.3, Lucide React 1.67.0 |
| Datos | PostgreSQL 17, Drizzle ORM 0.45.4, postgres.js 3.4.9 |
| Autenticación | Supabase Auth, `@supabase/ssr` 0.12.7 |
| Automatización | Workflows n8n; adaptadores para Crisp y OpenAI en sus exports |
| Calidad y entrega | Vitest 5.0.5, Playwright 1.64.1, ESLint 9.39.5, Docker Compose, GitHub Actions |

Las versiones provienen del manifiesto y configuración versionados. Consulta [`package.json`](package.json) y el [ADR del stack](docs/architecture/adr-002-application-stack.md).

## Gestión del proyecto y entrega

El proyecto utiliza requerimientos, trazabilidad, criterios de aceptación, decisiones, planes de sprint, evidencia de pruebas y guías operativas. El proceso guiado por especificaciones conecta requerimientos (`PRD-*`), decisiones de arquitectura, entregables, criterios de aceptación y evidencia fechada. Los estados históricos de terminación y aceptación varían por sprint. El registro no contiene documentos GoalSpec independientes.

La [guía de gestión del proyecto](docs/portfolio/project-management.md) explica priorización, riesgos, dependencias, controles de calidad y uso de herramientas de desarrollo asistido por IA bajo restricciones y revisión documentadas.

## Decisiones de arquitectura y seguridad

- PostgreSQL y sus constraints forman parte de la frontera de integridad, con claves de idempotencia e identificadores externos únicos.
- Las credenciales de webhooks se verifican antes de procesar; también se validan tamaño, content type, schema e identidad del evento.
- Supabase Auth verifica identidad; los roles y permisos de aplicación se comprueban en servidor.
- Los payloads se minimizan y las pruebas usan datos sintéticos.
- Las migraciones Drizzle son explícitas; la aplicación no altera el esquema al arrancar.
- Los webhooks usan credenciales bearer por origen sobre HTTPS. La documentación contempla alternativas de firma más fuertes; la implementación actual no usa HMAC.

## Línea base de migraciones

Este repositorio es una línea base independiente destinada a una **base de datos nueva**. Las migraciones incluidas crean el esquema actual desde esa línea base. No permiten actualizar directamente bases usadas por instalaciones anteriores. El cambio del contrato a `external_account_id` no es directamente compatible con ellas; integrar una instalación anterior requiere diseñar una estrategia específica de migración y compatibilidad. Este repositorio no incluye esa migración.

## Validación y limitaciones actuales

El repositorio define pruebas unitarias, integración con PostgreSQL, E2E con Playwright, lint, TypeScript, build, consistencia de migraciones y smoke tests de Docker Compose. GitHub Actions queda configurado para ejecución manual en esta copia. El checkpoint original registra resultados históricos al 18 de noviembre de 2026 en [`docs/project-state/checkpoint.md`](docs/project-state/checkpoint.md); no se han repetido sobre esta copia.

- Esta copia no incluye dependencias instaladas ni ha recibido validación funcional o de build.
- La autenticación depende de Supabase Auth; un proveedor autoalojado queda como trabajo futuro.
- Los workflows n8n requieren URLs, credenciales y referencias de workflows del entorno de destino.
- No se incluye ni se afirma una conexión productiva o demo pública.
- No se reporta ni se afirma un porcentaje de cobertura.

Se espera Node.js 24.x. Los requisitos y variables se describen en la [guía de arranque local](docs/operations/local-setup.md) y [`.env.example`](.env.example). Los checks comunes son `npm run lint`, `npm run typecheck`, `npm test` y `npm run test:integration`; las pruebas de navegador requieren su configuración local documentada.

## Roadmap

- Añadir pruebas de contrato para cambios en payloads de origen y evaluar una frontera configurable de proveedores.
- Mejorar la observabilidad estructurada sin registrar datos personales.
- Evaluar procesamiento de webhooks con colas si las mediciones de volumen o latencia lo justifican.
- Revisar autenticación y portabilidad de despliegue como proyectos futuros independientes.

Son oportunidades futuras, no funcionalidades implementadas. La [retrospectiva técnica](docs/portfolio/engineering-retrospective.md) registra los trade-offs.

## Autor

**Salvador Martínez Andrade** — Technical Project Manager enfocado en entrega de software, planificación de producto, arquitectura y colaboración técnica.
