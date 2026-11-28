# ADR-002 — Stack del Mini CRM
**Estado:** aprobada conceptualmente por responsable del proyecto. Bootstrap implementado y validado en el Sprint 000 (pull request, `50e9e20`: Next.js, TypeScript, Tailwind, Drizzle/postgres.js, Vitest, Playwright, Docker y CI). **Supabase Auth ya se implementó y se validó el login en Render** ([ADR-004](adr-004-sesiones-autorizacion.md)).
**Contexto:** MVP de 15 días hábiles, desarrollo supervisado, portabilidad según ADR-001.
**Decisión:**
- Next.js + TypeScript para aplicación web y endpoints.
- Tailwind CSS para interfaz.
- PostgreSQL (Supabase para evaluación) y Drizzle ORM con migraciones versionadas.
- ~~Auth.js + Google Workspace OAuth/OpenID Connect~~ → **Supabase Auth** con correo y contraseña (revisión del 2026-10-28, [ADR-004](adr-004-sesiones-autorizacion.md) rev. 2).
- Vitest y Playwright para pruebas.
- Dockerfile y Docker Compose para instalación alternativa; no depender de servicios exclusivos sin sustituto.
- Integraciones n8n mediante contratos verificados, con idempotencia y secretos fuera del repositorio.

**Restricciones:** No crear tablas ni configurar OAuth de producción en esta etapa documental. Vercel Hobby no se usa; Render Free es solo evaluación, no producción; disponer de alternativa compatible con Docker. Sin datos reales en fixtures. No tocar n8n productivo.

**Criterios previos a implementación:** revisar compatibilidad Auth.js/Drizzle/Next.js, versiones concretas, esquema mínimo, seguridad de sesiones, manejo de migraciones y presupuesto de CI. El stack no se considera probado hasta ejecutar build, tests, preview y Compose. *Estado a 2026-10-24: build, tests y Compose ejecutados (pull request); preview no ejecutado (Vercel bloqueado a propósito); esquema mínimo en [modelo-datos.md](modelo-datos.md); sesiones en ADR-004.*

**Alternativas consideradas** (registradas en la consolidación de 2026-10-24):
- **Remix/SvelteKit:** sin ventaja para el MVP y menor integración con Vercel.
- **Prisma:** motor binario más pesado y migraciones menos transparentes que el SQL que genera Drizzle.
- **Supabase JS + RLS:** dependencia de Supabase, contraria a ADR-001.
- **Jest:** Vitest es más rápido y compatible con ESM y TypeScript sin configuración adicional.

**Consecuencias:**
- Un solo lenguaje para la interfaz, la API y las pruebas.
- Las migraciones SQL se revisan en los PR.
- Hay que verificar la compatibilidad de las versiones de Auth.js con Next.js 16 al implementar ADR-004.
