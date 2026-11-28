# ADR-004 — Autenticación con Supabase Auth y autorización en servidor

**Estado:** revisión 2, aprobada conceptualmente por responsable del proyecto el 2026-10-28 (DC-05 rev. 2, D-1 opción B) y validada en local (puerta 1a). Sustituye a la revisión 1 (2026-10-24: Auth.js + Google con sesiones en PostgreSQL), descartada por no disponer de permisos de administración del Workspace. La duración (R-15) y la tabla de permisos (R-16) siguen como recomendaciones.
**Requisitos:** PRD-RNF-001; DC-05 ([auth-email-allowlist.md](../specs/auth-email-allowlist.md)); DC-10; DC-15.

## Contexto
- PRD-RNF-001 solo exige que el login esté restringido al equipo.
- Google OAuth con restricción de dominio requiere administrar el Google Workspace de la organización, y no se dispone de ese acceso.
- La PoC evaluó Cloudflare Workers Free (10 ms de CPU por petición), que fue descartado. El entorno de evaluación actual utiliza Render Free con Docker y conserva portabilidad mediante Docker Compose (ADR-001).
- Supabase Auth centraliza credenciales y evita implementar hashes de contraseña y recuperación en la aplicación. La limitación de CPU de Workers fue un motivo histórico, no una restricción del runtime vigente.

## Decisión
1. **Supabase Auth** gestiona credenciales, verificación de correo, sesiones y recuperación. El hash de contraseñas ocurre fuera del Worker.
2. **Allowlist en `public.users`** (correo normalizado, `role`, `active`, `auth_user_id`):
   - Hook *Before User Created* en Postgres (`public.crm_before_user_created`, ejecutado como `supabase_auth_admin`, sin `SECURITY DEFINER`) que rechaza el registro de correos fuera de la allowlist o inactivos.
   - `supabase_auth_admin` solo tiene `SELECT (email, active)` y una política RLS de lectura propia; `anon`, `authenticated` y `service_role` no pueden ejecutar el hook ni leer la tabla.
3. **Vinculación explícita** `public.users.auth_user_id = auth.users.id` (sin clave foránea entre esquemas, por portabilidad), solo desde una sesión de enlace de correo reciente al fijar la contraseña; después se revocan las demás sesiones.
4. **Validación en cada petición** en el servidor: `getUser()` contra Supabase Auth (detecta sesiones cerradas) y fila activa por `auth_user_id`. El rol sale solo de `public.users`.
5. **`@supabase/ssr`** con cliente de servidor únicamente, cookies `HttpOnly`/`Secure`/`SameSite=Lax`, y `proxy.ts` (Next 16) solo para renovar el token. La autorización real está en `requireUser()`/`requireRole()`.
6. **Datos de la aplicación** por PostgreSQL (conexión directa o pooler de Supabase) con el rol de mínimo privilegio `crm_poc_app`. La app no usa la Data API ni la clave `service_role`.
7. **Roles fijos** `admin` y `user` (`CHECK` en `users.role`), sin motor configurable de permisos (DC-15).

## Alternativas consideradas
- **Auth.js + Google (revisión 1):** descartada por la falta de acceso de administración al Workspace.
- **Credenciales propias (Auth.js Credentials o código propio):** el hash de contraseñas excede la CPU de Workers Free; además habría que construir verificación de correo, recuperación y límites de intentos.
- **Invitación desde el panel (D-1 opción A):** sin endpoint público de registro, pero no permite el autorregistro pedido. Descartada por responsable del proyecto.
- **Supabase Auth sin hook (solo bloqueo en el backend):** dejaría crear usuarios en Supabase Auth para cualquier correo. Insuficiente frente a la regla 2.

## Consecuencias
- Dependencia de Supabase Auth. Equivalente portable: GoTrue autoalojado (`supabase/auth`) en Docker Compose, por demostrar (P-18). El hook y las concesiones a `supabase_auth_admin` son específicos de Supabase y viven fuera de las migraciones de Drizzle (`docs/operations/sql/poc-auth-hook.sql`).
- Correo transaccional obligatorio (confirmación y recuperación). El SMTP por defecto de Supabase solo sirve para pruebas (P-17).
- Una llamada a Supabase Auth por petición protegida (`getUser()`): coste de latencia, no de CPU.
- Prerregistro con contraseña de un tercero: mitigado por el diseño de §3 (verificado en local).
- Los usuarios creados desde el panel o la API de administración **no pasan por el hook** (verificado en local): el backend los rechaza al no tener fila vinculada.
- La compatibilidad histórica con OpenNext/workerd no aplica al runtime vigente. En Render se usa el servidor Node.js de Next.js y el proxy de Next 16.
- Supabase Free no ofrece *time-box* ni expiración por inactividad; R-15 se aplicaría en el servidor (P-08).
