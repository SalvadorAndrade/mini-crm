# Evidencia — Sprint 012 (Administración)

Plan: [sprint-012](../planning/sprints/sprint-012.md). Rama `feature/012-administracion`, base `main` @ `7b87ed4`.
Datos sintéticos únicamente (`*@example.test`). Sin migraciones.

## Pruebas locales (2026-11-09)

| Prueba | Resultado |
|---|---|
| `npm run typecheck` | OK |
| `npm run lint` | 0 errores (1 aviso previo en `eslint.config.mjs`) |
| `npm test` (unitarias) | 241 OK |
| `npm run test:integration` (PostgreSQL 17, RLS como `crm_app_test` con los grants del 012) | 217 OK, 1 todo (+18: `users.int.test.ts` 15, `integration-review.int.test.ts` 3) |
| `scripts/auth-e2e.sh docker` | PASS: auth 18, reinicio 1, CRM 8, seguimientos 8, Crisp 3, conversión 4, dashboard 3, **admin 5**, shell 5. Primera corrida: el paso final de la prueba de reactivación iba a `/login` con la sesión viva (que redirige a `/app`); se corrigió la prueba para comprobar que esa misma sesión vuelve a entrar y se repitió completo |
| `supabase-local-setup.mjs` (dentro del E2E) | `sprint-012-app-grants.sql` aplicado y `sprint-012-app-grants-check.sql` OK sobre el Supabase local |

Cobertura de las reglas pedidas: permisos (`user` → 403 en páginas, `forbidden` en dominio; sin sesión → login),
alta duplicada (misma y distinta capitalización, concurrente), desactivación con efecto en la siguiente petición,
reactivación, cuenta propia, último `admin` (carrera de 10 rondas entre dos administradores), sin elevación de
privilegios (42501 al actualizar `role` o insertar `active`/`auth_user_id`/`name`).

## Publicación

| Paso | Estado |
|---|---|
| PR y CI | pull request, HEAD `e9c8d7d`: `changes`, `hygiene`, `app`, `compose-smoke`, `auth-e2e (docker)` en verde; `MERGEABLE`/`CLEAN` |
| Grants en Supabase alojado | Aplicados por responsable del proyecto como `postgres` (2026-11-09); `sprint-012-app-grants-check.sql` sin errores (responsable del proyecto). El agente lo confirmó en solo lectura: `INSERT users.email` sí; `INSERT users.active` y `UPDATE users.role` no; `SELECT integration_failures` sí; `anon` sin `SELECT`; migraciones = 7. No se volvieron a ejecutar |
| Merge | pull request fusionado 2026-11-09 18:05 UTC, merge `f13e43f` (fijado a la HEAD verificada) |
| Despliegue en Render | `SERVICE_OR_DEPLOYMENT_ID_REDACTED` (API, manual) → **`live` = `f13e43f`** a las 18:06 UTC |
| `http-check.sh render` (sin sesión) | `/api/health` 200 ok · `/api/health/db` 200 ok · `/app`, `/app/admin/usuarios`, `/app/admin/eventos` 307 → `/login` · `/login` 200 |
| CI de `main` sobre `f13e43f` | **Rojo** (intentos 1 y 3; el 2 no ejecutó jobs): `auth-e2e` falla en `crm.spec.ts` (Sprint 003), no en administración. Causa: en el detalle de contacto, «Creado por» muestra el correo del creador sin nombre (`one.<RUN>@example.test`), sin puntos de corte; a 375 px sobresale ~1 px según los dígitos de `E2E_RUN_ID` (el PR, con el mismo árbol, pasó con otro `RUN`; la traza de CI muestra el correo en el borde derecho). El «50 de 103» de «Cargar más» es consecuencia: la suite es serial y el reintento reinserta sus 52 tarjetas. Defecto preexistente |
| Corrección | pull request (`break-words` en los `dd` de «Datos»), CI 5/5 verde, fusionado → `main` @ `362739d`; **CI de `main` sobre `362739d` verde** (`changes`, `app`, `compose-smoke`, `auth-e2e (docker)`) |
| Despliegue de `362739d` | **`live`**: `SERVICE_OR_DEPLOYMENT_ID_REDACTED`, commit `362739d06a50c3244d00d81d6fffb77cd92a700a`, verificado por responsable del proyecto en Render (2026-11-10). `http-check.sh render` (agente): health y health/db 200; `/app/admin/usuarios` 307 → `/login` |
| Usuarios existentes | Sin cambios (no se dio de alta, desactivó ni modificó ninguno) |
| Pendiente (responsable del proyecto, con sesión) | Como `admin`: ver ambas páginas y el enlace «Administración»; como `user`: sin enlace y 403. El alta/desactivación real queda a su criterio |
