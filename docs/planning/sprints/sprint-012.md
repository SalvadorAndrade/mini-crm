# Sprint 012 — Administración

**Estado:** alcance aprobado por responsable del proyecto el 2026-11-09 (decisiones A-1 a A-5, §3); implementación en
`feature/012-administracion` ([evidencia](../../testing/sprint-012-evidence.md)). Sin migraciones. **Requiere un grant
mínimo del rol de aplicación en Supabase alojado (§5)**, que queda a la espera de la autorización de responsable del proyecto antes del
merge y del despliegue.
**Base:** `main` @ `7b87ed4`. **Objetivo:** que un `admin` gestione desde la URL quién entra al CRM (alta en la allowlist,
desactivación y reactivación) y consulte los eventos de integración que requieren atención, y que un `user` no pueda
hacerlo (403).

## 1. Alcance y trazabilidad

- Requisitos: PRD-RNF-001 (login restringido al equipo).
- Decisiones: DC-05, DC-15, DC-17; **R-16 aprobada** (A-1).
- Criterios: AC-AUTH-03 (desactivación desde la interfaz), AC-AUTH-04 (`user` en función de `admin` → 403).
- Fuentes: [auth §4–§5](../../specs/auth-email-allowlist.md#4-aprovisionamiento-y-administración),
  [criterios](../../specs/02-criterios-aceptacion.md), [sistema visual](../../architecture/design-system.md),
  [UX](../../architecture/ux-ui-language.md).

## 2. Funcionalidades

| Ruta | Contenido |
|---|---|
| `/app/admin/usuarios` | Lista (correo, nombre, rol, activo/inactivo, registrado/pendiente de registro, alta); formulario «Agregar usuario» (correo + rol); botón Desactivar/Activar por fila, salvo la cuenta propia («Tu cuenta») |
| `/app/admin/eventos` | Solo lectura: eventos `needs_review` (recibido, origen, motivo, enlaces a contacto y oportunidad; total y los 100 más recientes) y las 50 entregas rechazadas o fallidas más recientes (fecha, origen, HTTP, código) |
| Menú | «Administración» solo para `admin`; pestañas Usuarios / Eventos de integración |

## 3. Decisiones aprobadas (responsable del proyecto, 2026-11-09)

| ID | Decisión |
|---|---|
| A-1 | R-16 aprobada: ambos roles operan el pipeline; solo `admin` gestiona usuarios y consulta eventos. `requireAdmin()` en servidor para páginas, consultas y Server Actions: sin sesión → login; `user` → 403. |
| A-2 | Cambio de rol fuera del MVP: no hay control en la interfaz (sigue el script `seed-allowlist.mjs`). |
| A-3 | `needs_review` de solo lectura: sin resolver, cerrar ni reprocesar. |
| A-4 | Fallos: solo los últimos 50, sin filtros ni paginación; sin payloads, tokens, claves ni hashes. |
| A-5 | El alta agrega el correo a `public.users` respetando la allowlist y el registro escalonado de DC-17. No crea usuarios en Supabase Auth ni envía invitaciones. |

## 4. Diseño y reglas de seguridad

- **Barrera:** `requireAdmin()` (`src/auth/guards.ts`) = `requireUser()` + rol; `forbidden()` de Next 16 con
  `experimental.authInterrupts` devuelve HTTP 403 y `src/app/forbidden.tsx`. Ocultar el enlace no es la barrera.
- **Doble comprobación:** las funciones de dominio (`src/auth/users.ts`) vuelven a comprobar **dentro de la transacción**
  que el actor sigue siendo `admin` activo; el actor lo da la sesión, nunca el formulario.
- **Transacción de activación:** bloquea (`FOR UPDATE`, en orden de `id`) al actor, al destino y a todos los `admin`
  activos. Dos administradores que se desactivan a la vez se serializan: el segundo ya no es `admin` activo y recibe
  `forbidden`, así que siempre queda al menos uno. Se rechaza la cuenta propia (`self`) y, por defensa en profundidad,
  dejar sin `admin` activo (`last_admin`). Reutiliza `deactivateUser()`.
- **Alta:** correo normalizado (minúsculas, sin espacios) y validado en servidor; rol `admin` | `user`;
  `insert … on conflict (email) do nothing` → duplicado sin modificar la fila existente (aunque esté inactiva).
- **Revocación:** sin cambios: la siguiente petición del usuario desactivado redirige al login aunque su sesión de
  Supabase siga viva.
- **Sin elevación de privilegios:** el rol de aplicación no puede actualizar `role` ni insertar `active`,
  `auth_user_id` o `name` (privilegios por columna, §5).

## 5. Privilegios del rol de aplicación (sin migración)

El esquema basta. En Supabase alojado `crm_poc_app` tiene hoy `SELECT` y `UPDATE (auth_user_id, active)` en `users` e
`INSERT` (sin `SELECT`) en `integration_failures`. Para el alta y la vista de fallos hacen falta exactamente:

```sql
grant insert (id, email, role) on public.users to crm_poc_app;
grant select on public.integration_failures to crm_poc_app;
```

Archivos: `docs/operations/sql/sprint-012-app-grants.sql` (idempotente) y `sprint-012-app-grants-check.sql` (lectura).
Se aplican en local y CI (`supabase-local-setup.mjs`) y en el gemelo de pruebas `crm_app_test`. En evaluación se
aplican como `postgres` **antes** del despliegue; sin ellos, el alta y la vista de eventos fallarían con permiso
denegado. Reversión documentada en el propio archivo.

## 6. Pruebas

- Integración como `crm_app_test` (`src/auth/users.int.test.ts`, `src/crm/integration-review.int.test.ts`): validación y
  normalización, alta, duplicado (también con otra capitalización y concurrente), actor `user`/inactivo/inexistente →
  `forbidden` sin escribir, desactivación → `resolveAccess` niega `inactive`, reactivación, idempotencia, cuenta propia,
  `not_found`, carrera entre dos administradores (10 rondas), privilegios por columna (42501), eventos y límite de 50.
- E2E (`e2e/admin.spec.ts`, fase `crm` de `auth-e2e.sh`): `user` sin enlace y 403 en ambas páginas; sin sesión → login;
  alta y duplicado; sin botón en la cuenta propia; desactivar → la sesión viva del `user` va a `/login`; reactivar →
  vuelve a entrar; vista de eventos sin botones; axe y 1440/1024/375 px. `shell.spec.ts` incluye «Administración».

## 7. Publicación

1. PR con CI verde. 2. Autorización de responsable del proyecto para aplicar `sprint-012-app-grants.sql` en Supabase alojado (cambio de
privilegios, no de esquema). 3. Aplicar y ejecutar el check. 4. Merge y despliegue manual en Render. 5. Verificación en
la URL sin modificar ni borrar usuarios existentes (solo lectura de las páginas y comprobación de 403/redirect).

## 8. Fuera de alcance

Cambio de rol, edición o borrado de usuarios, invitaciones por correo, restablecer contraseñas, limpiar `link_conflict`,
reasignar oportunidades de un usuario desactivado, resolver o reprocesar eventos, ver payloads, filtros y paginación,
visor de `access_log`, configuración de Supabase Auth/SMTP.
