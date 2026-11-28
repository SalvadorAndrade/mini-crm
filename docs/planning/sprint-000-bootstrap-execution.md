# Sprint 000 — Bootstrap técnico (orden de ejecución)

**Estado:** propuesta para revisión humana; no constituye implementación.
**Responsable de implementación:** Claude Code. **Responsable de aprobación/merge:** responsable del proyecto.

## Precondiciones
- Leer `CLAUDE.md`, ADR-001, ADR-002, `docs/specs/auth-google-workspace.md` y `docs/planning/sprint-000-supervised-delivery.md`.
- No modificar `main` directamente; usar una rama `feature/000-bootstrap-app` nacida de `main` después de aprobar este plan.
- Verificar que la infraestructura de evaluación es elegible para el uso previsto. Vercel Hobby no debe asumirse válido para un CRM empresarial.
- No tocar sistemas productivos, n8n ni datos reales.

## Entregables (en orden)
1. Inventariar repositorio, decisiones pendientes y versiones estables compatibles. Registrar elección de versiones y comandos reproducibles.
2. Crear una aplicación mínima Next.js + TypeScript con Tailwind CSS, estructura simple de rutas, pantalla inicial informativa y endpoint `GET /api/health` que devuelva JSON sin datos sensibles.
3. Incorporar Drizzle ORM con configuración PostgreSQL mediante variables de entorno. Crear directorio de migraciones y mecanismo reproducible; **no aplicar migraciones remotas** ni introducir tablas de negocio.
4. Configurar Vitest para pruebas unitarias del healthcheck y lógica aislada. Preparar Playwright para prueba de carga de página, sin depender de OAuth ni datos reales.
5. Añadir `Dockerfile`, `compose.yaml`, `.dockerignore` y `.env.example`. La alternativa Docker debe permitir arrancar app y PostgreSQL local sin credenciales reales en el repositorio.
6. Añadir workflow CI con instalación determinista, lint, typecheck, tests, build y comprobaciones de Docker/migraciones cuando sean ejecutables. Conservar `repository-guardrails`.
7. Documentar arranque local, comandos, fallos conocidos y prueba manual. Preparar integración Vercel **sin desplegar hasta validar términos de uso y autorización**.

## Seguridad y calidad
- Nunca commitear `.env`, tokens, secretos ni datos personales.
- No habilitar signup público ni login falso; la autenticación real Google Workspace se implementará después en una entrega separada.
- No usar conexión de base de datos en el healthcheck básico; exponer solo disponibilidad del proceso.
- Sin migraciones destructivas automáticas.
- Sin acceso a producción, sin cambios en workflows existentes.
- No incorporar dependencias superfluas ni arquitectura multi-servicio innecesaria.

## Criterios de aceptación
- `npm ci` (o gestor fijado por lockfile), lint, typecheck, tests y build pasan en CI con URL de ejecución.
- `GET /api/health` responde HTTP 200 y JSON mínimo.
- Prueba Playwright de página inicial pasa en ambiente reproducible.
- `docker compose up --build` levanta la aplicación y PostgreSQL de prueba, y healthcheck responde; registrar comandos y resultado real.
- `.env.example` documenta variables sin secretos.
- CI de PR y revisión QA independiente completadas, sin merge automático.
- Preview de Vercel y prueba de persistencia: PASS solo si se verifican realmente; en caso contrario BLOCKED con motivo.
- No se atribuyen a responsable del producto decisiones técnicas de implementación.

## Evidencias obligatorias
PR, SHA, CI run, comandos y resultados, logs sanitizados, prueba de Docker, riesgos, pendientes y propuesta de siguiente sprint.
