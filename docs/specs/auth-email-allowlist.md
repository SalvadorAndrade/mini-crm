# Autenticación — correo y contraseña con allowlist (Supabase Auth)
**Estado:** reglas funcionales aprobadas por responsable del proyecto el 2026-10-28 (DC-05 rev. 2, sustituye a Google Workspace OAuth por falta de permisos de administración del Workspace; DC-17, altas escalonadas y riesgo residual aceptado). D-1 opción B: autorregistro restringido por allowlist. Implementado y probado en local (fases 1b y 1c, §10); prueba real pendiente de autorización. La duración de sesión (R-15) y la tabla de permisos (R-16) siguen como recomendaciones.
**Decisión técnica asociada:** [ADR-004](../architecture/adr-004-sesiones-autorizacion.md) (revisión 2).

## 1. Reglas aprobadas
1. Acceso mediante **correo y contraseña** gestionados por **Supabase Auth**. Sin Google ni otros proveedores.
2. **Registro solo para correos autorizados:** la allowlist (`public.users`) se administra manualmente en Supabase. Un correo fuera de la allowlist se rechaza **antes de crear el usuario** en Supabase Auth (hook *Before User Created*).
3. La persona autorizada se registra con su correo y **elige su propia contraseña**. No hay registro público abierto ni alta automática por iniciar sesión.
4. Se **verifica la propiedad del correo**: la contraseña solo se fija desde el enlace enviado al correo, y el acceso exige `email_confirmed_at`.
5. Allowlist: **cinco personas previstas, dos `admin` y tres `user`** (P-01), incorporadas **por etapas** (§4.1, DC-17). Las direcciones no se versionan: se cargan directamente en cada ambiente, una a una.
6. **Roles `admin` y `user`, asignados exclusivamente desde el backend** (columna `public.users.role`). Nunca se leen de `user_metadata` ni de `app_metadata`, que no se usan para autorizar.
7. Solo entra quien tiene **una fila activa en `public.users` vinculada** a su usuario de Supabase Auth (`auth_user_id`). Un usuario de Supabase Auth sin esa fila (por ejemplo, creado desde el panel) es rechazado.
8. Autorización en servidor para páginas, Server Actions y route handlers, no solo en la interfaz.
9. Controles mínimos: contraseña de al menos 12 caracteres, mensajes que no revelan si un correo está autorizado, límites de intentos de Supabase Auth, cookies `HttpOnly`/`Secure`/`SameSite=Lax`, CSRF y revocación (§6).
10. La clave `service_role` (o *secret key*) de Supabase **no se usa en la aplicación**: solo la URL del proyecto y la clave *publishable*.

## 2. Registro (autorregistro restringido)
1. La persona abre `/signup` e introduce su correo corporativo. La interfaz responde siempre lo mismo: «Si el correo está autorizado, recibirás un enlace…».
2. El servidor llama a `signUp` con una contraseña aleatoria **que se descarta**. La contraseña real se elige después de demostrar la propiedad del correo (evita la toma de cuenta por prerregistro, §2.1).
3. Supabase Auth ejecuta el hook `public.crm_before_user_created` (Postgres, como `supabase_auth_admin`): si el correo normalizado no está en `public.users` con `active = true`, devuelve 403 y **no se crea el usuario**.
4. Si se crea, Supabase envía su correo de confirmación **predeterminado** (`{{ .ConfirmationURL }}`; editar plantillas exige SMTP propio, A-8′). `signUp` usa PKCE (`@supabase/ssr`): guarda la cookie `…-code-verifier` en ese navegador y pide volver a `APP_URL/auth/confirm` (`APP_URL` configurada y validada, nunca desde cabeceras).
5. El enlace va a `<proyecto>/auth/v1/verify`: Supabase confirma el correo en ese GET y redirige a `/auth/confirm?code=…` (o con `error_code=otp_expired` si el enlace ya se usó o caducó). `/auth/confirm` **solo muestra un botón**; al pulsarlo, una Server Action canjea el código (`exchangeCodeForSession`), que solo funciona con la cookie del verificador del mismo navegador y **dentro de los 5 minutos siguientes a la solicitud** (estado de flujo PKCE de Supabase Auth, contado desde el `signUp` o `resetPasswordForEmail`, no desde el clic; si no, `flow_state_expired`), y abre una sesión con método `email/signup` en el claim `amr`; redirige a `/set-password`. Si el canje falla (caducado u otro navegador), redirige a `/forgot-password?error=link`: el correo ya quedó confirmado en el GET, así que un enlace de recuperación nuevo completa el acceso. Las pantallas de envío avisan del límite de 5 minutos y del mismo navegador.
6. En `/set-password` el servidor, en este orden y sin vincular nada si un paso falla:
   1. exige una sesión de enlace de correo reciente (`amr` = `email/signup` o `recovery`, ≤ 15 min) y una cuenta no alterada (sin cambio de correo pendiente, sin identidades distintas de `email` y sin factores MFA);
   2. fija la contraseña (`updateUser`);
   3. **revoca las demás sesiones** de ese usuario (`signOut({ scope: "others" })`, con error tratado);
   4. vincula `auth_user_id` con la fila de la allowlist (actualización condicional, idempotente).

### 2.1 Toma de cuenta por prerregistro (comprobada y bloqueada en local)
La clave *publishable* es pública, así que cualquiera puede llamar a la API de registro con un correo de la allowlist y una contraseña propia. Si el dueño abre después el enlace de confirmación, Supabase acepta el login con la contraseña del atacante (verificado en local). Mitigación:
- La vinculación con la allowlist solo ocurre en `/set-password` desde una sesión de enlace de correo; una sesión por contraseña nunca vincula (`not_email_link`).
- Sin vínculo no hay acceso: el atacante entra en Supabase pero no en el CRM.
- Al fijar la contraseña se revocan las demás sesiones; la contraseña del atacante deja de servir.
- Con la plantilla predeterminada (A-8′), el enlace que dispara el tercero no da sesión al dueño: confirma el correo y nada más (sin código PKCE canjeable en su navegador). El dueño completa el acceso con «Olvidé mi contraseña» desde su navegador (`amr = recovery`). Probado en E2E.

### 2.2 Riesgo residual aceptado (DC-17, responsable del proyecto, 2026-10-28)
La mitigación anterior impide que un tercero entre al CRM, pero **no elimina el riesgo de prerregistro**, y verificar el correo **no lo elimina por completo**. Mientras una dirección de la allowlist no esté vinculada:
1. Un tercero puede registrarla con una contraseña propia a través de la API pública de Supabase Auth. Se crea un usuario en Supabase Auth (no en el CRM) y el dueño recibe un correo de confirmación que no pidió.
2. Si el dueño abre ese enlace (con la plantilla predeterminada, abrirlo nunca le da sesión; debe usar «Olvidé mi contraseña») y no completa `/set-password`, la cuenta de Supabase Auth queda confirmada con la contraseña del tercero, que puede autenticarse en Supabase (con el rol `authenticated` de la Data API, sin privilegios sobre las tablas del CRM gracias a A-5b) hasta que el dueño fije su contraseña o un administrador borre ese usuario.
3. **Enumeración de la allowlist:** la API de registro responde distinto a un correo no autorizado (403 del hook) que a uno autorizado; la interfaz lo oculta, la API no.
4. Correos no solicitados al dueño (molestia o confusión, aprovechable para engaños) dentro de los límites de envío de Supabase.
5. Si el buzón del dueño está comprometido, la verificación por correo no protege.

**Mitigación operativa: altas escalonadas** (§4.1). Reduce el número de direcciones expuestas y la duración de la ventana, sin eliminar el riesgo.

**Detección y respuesta:** después de cada alta, `poc-a7-check.sql` debe mostrar la fila vinculada y ningún usuario de Supabase Auth sin fila (`auth_users_without_allowlist_row = 0`). Si aparece un usuario de Supabase Auth para una dirección cuyo dueño no se registró, o el dueño recibe una confirmación que no pidió, un administrador borra ese usuario en Supabase Auth (panel), comprueba que la fila no quedó vinculada y vuelve a pedir el registro.

### 2.3 Revisión de seguridad independiente (fase 1c, 2026-10-28)
Revisión de solo lectura del código y de `@supabase/ssr` 0.12.7, `@supabase/auth-js` 2.117.3 y Next 16.4.3:

| ID | Hallazgo | Estado |
|---|---|---|
| H-1 (alta) | `/set-password` vinculaba antes de cambiar la contraseña y de revocar las demás sesiones; si `updateUser` o la revocación fallaban, la sesión de quien prerregistró la dirección entraba al CRM | **Corregido:** orden de §2 paso 6; cualquier fallo deja la fila sin vincular. GoTrue también revoca las demás sesiones al cambiar la contraseña (verificado en local) |
| H-2 (media) | Un GET a `/auth/confirm` consumía el token: un escáner de enlaces podía confirmar la cuenta y quedarse la sesión | **Corregido:** GET con botón y canje en POST. Con la plantilla predeterminada (A-8′) el GET al enlace de Supabase consume el token y confirma el correo, pero el código solo se canjea con el verificador del navegador que pidió el enlace: el escáner no obtiene sesión y la persona ve un error genérico y pide otro enlace (pruebas E2E: enlace ya usado y enlace abierto en otro navegador) |
| H-6 (alta si la configuración lo permite) | Con una sesión en la ventana de §2.2, un tercero podría dejar un cambio de correo pendiente, vincular otra identidad o enrolar MFA | **Mitigado en código:** cuentas con `new_email`, identidades no `email` o factores MFA se rechazan (`account_tampered`) al vincular y en cada petición (prueba E2E con cambio de correo pendiente). **Configuración** en §8 |
| H-5 (baja) | El proxy descartaba las cabeceras `Cache-Control: no-store` que `@supabase/ssr` envía con cookies renovadas | **Corregido** |
| H-3 (media, disponibilidad) | Sin CAPTCHA ni límites propios: envíos masivos a `/signup`, `/forgot-password` y `/login` pueden agotar la cuota de correo del proyecto; como la app llama a Supabase Auth desde la IP del Worker o del contenedor, los límites por IP de Supabase podrían compartirse entre todo el equipo | **Pendiente (P-19):** CAPTCHA de Supabase (Turnstile) o limitador propio; vigilar en la prueba real |
| H-4 (baja) | Enumeración de la allowlist por la API (403 frente a 200) y, posiblemente, por el tiempo de respuesta de `/signup` | **Aceptado** (DC-17, §2.2) |
| H-7 (baja) | Un miembro puede enviar a otro su propio enlace (login-CSRF): la víctima quedaría en `/set-password` con la sesión de quien lo envió | **Cerrado por PKCE (A-8′):** el código solo se canjea en el navegador que pidió el enlace |
| H-8 (info) | Cambiar el `email` de una fila ya vinculada no retira el acceso del `auth_user_id` anterior | **Procedimiento:** para reasignar, `auth_user_id = null` y borrar el usuario de Supabase Auth |

Comprobado correcto por la revisión: sin redirecciones abiertas; CSRF de Server Actions (Next compara `Origin` con `Host`); `getUser()` en cada petición y `getClaims()` con firma verificada (el `amr` no se puede falsificar); roles solo desde `public.users`; vinculación condicional con `UNIQUE(auth_user_id)`; hook sin `SECURITY DEFINER`, con `search_path` vacío y privilegios mínimos; Data API sin privilegios; mensajes y logs sin correos; contraseña desechable de 256 bits; sin configuración de Supabase, las páginas protegidas fallan cerradas.

## 3. Inicio de sesión
1. `/login`: correo y contraseña → `signInWithPassword` en una Server Action. Error genérico «Correo o contraseña incorrectos».
2. Cada petición protegida: `getUser()` valida la sesión con Supabase Auth (rechaza sesiones cerradas o eliminadas), después se busca la fila por `auth_user_id`, que debe estar activa.
3. Motivos de rechazo registrados (sin correos): `email_unverified`, `not_allowlisted`, `inactive`, `not_email_link`, `link_conflict`. La página de acceso denegado es genérica.
4. **Recuperación de contraseña:** `/forgot-password` → correo predeterminado (`type=recovery`, PKCE) → `/auth/confirm?code=…` → botón → `/set-password`. Mismo mensaje genérico para cualquier dirección. La sesión queda con `amr = recovery` (verificado en local, [poc-a8-default-email-pkce.md](../operations/poc-a8-default-email-pkce.md)).
5. **Mismo navegador:** el enlace de alta o de recuperación debe abrirse en el navegador donde se pidió. En otro, el correo queda confirmado pero sin sesión; la persona pide un enlace con «Olvidé mi contraseña» desde ese navegador.

## 4. Aprovisionamiento y administración
- Alta en la allowlist: fila en `public.users` (correo normalizado, rol, `active = true`, `auth_user_id` nulo) cargada por un administrador como `postgres`: la primera con `poc-a7-allowlist.sql` (A-7) y las siguientes con `allowlist-add.sql`, desde psql para que la dirección no quede en el historial del SQL editor. Las direcciones vienen del entorno seguro, nunca del repositorio.
- **Desde el Sprint 012** un `admin` agrega la entrada (correo y rol) en `/app/admin/usuarios`, y desactiva o reactiva desde la misma pantalla; no se crea el usuario en Supabase Auth ni se envía invitación (su dueño se registra en `/signup`). El rol de aplicación solo puede insertar `id`, `email` y `role` ([sprint-012 §5](../planning/sprints/sprint-012.md#5-privilegios-del-rol-de-aplicación-sin-migración)). El cambio de rol sigue fuera de la interfaz.

### 4.1 Altas escalonadas (DC-17)
| Etapa | Quién | Rol | Cuándo |
|---|---|---|---|
| 1 | Responsable del proyecto (responsable del proyecto) | `admin` | Ya cargada (A-7); se registra en la prueba real |
| 2 | Segundo administrador | `admin` | Cuando responsable del proyecto lo indique |
| 3 | Tres personas del equipo | `user` | Una a una, conforme se les avise |

Reglas: una dirección se carga **solo justo antes** de que su dueño se registre y tras avisarle; las demás no se cargan, ni siquiera como inactivas; tras el registro se ejecuta la comprobación de §2.2.
- Desactivar (`active = false`) bloquea la siguiente petición aunque la sesión de Supabase siga viva, y también nuevos registros de ese correo. Reactivar restaura el acceso.
- Si se elimina un usuario de Supabase Auth, su fila conserva el `auth_user_id` antiguo y un nuevo registro con el mismo correo se rechaza (`link_conflict`) hasta que un administrador limpie el vínculo.
- Un `admin` no puede desactivarse a sí mismo desde la interfaz, y la operación nunca deja el CRM sin `admin` activo (comprobación transaccional, Sprint 012).

## 5. Roles y permisos
Roles fijos `admin` y `user` (DC-05, DC-15). Tabla de permisos (R-16), **aprobada por responsable del proyecto el 2026-11-09** (sprint-012 A-1; el cambio de rol queda fuera de la interfaz del MVP):

| Acción | `user` | `admin` |
|---|---|---|
| Ver y gestionar contactos, oportunidades, actividades y dashboard | Sí | Sí |
| Asignar o reasignar responsables y cerrar o reabrir oportunidades | Sí | Sí |
| Dar de alta, desactivar o cambiar el rol de usuarios | No | Sí |
| Ver eventos de integración (`needs_review`, fallos) | No | Sí |
| Borrar contactos u oportunidades | No | No (R-13) |

## 6. Sesiones, cookies, CSRF y revocación
- **Sesiones de Supabase Auth:** token de acceso JWT (1 h por defecto) y *refresh token* con rotación. El `proxy.ts` de Next 16 renueva el token antes de que caduque y reescribe las cookies; no es una barrera de autorización.
- **Revocación:** logout revoca la sesión en Supabase y `getUser()` rechaza en la siguiente petición incluso el token de acceso anterior (verificado en local); la desactivación en `public.users` también es inmediata.
- **Duración:** Supabase Free no ofrece *time-box* ni expiración por inactividad (funciones de pago). R-15 (8 h) queda pendiente: se puede aplicar en el servidor con la marca de tiempo de autenticación del JWT (P-08).
- **Cookies** de `@supabase/ssr` configuradas `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`; solo se usa el cliente de servidor.
- **CSRF:** las mutaciones son Server Actions (Next compara `Origin` con `Host`); los route handlers internos validan `Origin`.
- **Secretos y configuración:** `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` y `APP_URL` (origen público de la app, https salvo loopback) por ambiente. `AUTH_SECRET` y `AUTH_GOOGLE_*` desaparecen.
- **Registro de accesos:** `access_log` sin tokens, contraseñas ni correos de cuentas rechazadas.

## 7. Ambientes
| Ambiente | Supabase Auth | URL de redirección (`/auth/confirm`) | Correo |
|---|---|---|---|
| Local / CI | `supabase start` (CLI) o GoTrue en Compose (fase 2) | `http://localhost:8787` (workerd) y `http://localhost:3000` | Mailpit |
| Evaluación (Workers) | Proyecto `mini-crm-dev` | `https://worker.example.test` | PoC: SMTP por defecto (solo miembros del equipo, 2 por hora); MVP: SMTP propio (P-17) |
| Docker en servidor | GoTrue autoalojado (`supabase/auth`) sobre el mismo PostgreSQL | Dominio del servidor | SMTP propio |

## 8. Configuración de Supabase Auth (por ambiente, sin secretos en Git)
- *Allow new users to sign up*: activado (lo limita el hook). Confirmación de correo: **activada**. Inicio de sesión anónimo: desactivado.
- **Secure email change: activado**; **manual linking: desactivado**; proveedores externos (OAuth, teléfono): desactivados; MFA: sin uso (H-6).
- Longitud mínima de contraseña: 12.
- *Site URL* y *Redirect URLs* del ambiente; *Redirect URLs* incluye exactamente `APP_URL/auth/confirm`. Plantillas: las **predeterminadas** de Supabase (sin edición; editarlas exige SMTP propio).
- Hook *Before User Created* → `pg-functions://postgres/public/crm_before_user_created` (disponible en Free y Pro según la documentación de Supabase).
- SMTP: ver P-17 y [smtp-mvp.md](../operations/smtp-mvp.md).

## 9. Pruebas negativas obligatorias
- Registro de un correo fuera de la allowlist: no se crea usuario en Supabase Auth y la respuesta es genérica.
- Prerregistro con contraseña de un tercero (§2.1): sin acceso al CRM; tras fijar el dueño su contraseña, la del tercero deja de servir.
- Usuario de Supabase Auth sin fila en la allowlist: sin acceso.
- Contraseña incorrecta: error genérico. Correo sin confirmar: sin acceso.
- Logout: la cookie anterior reproducida no da acceso. Usuario desactivado durante la sesión: siguiente petición rechazada.
- Renovación del token y varias pestañas tras la caducidad: la sesión sigue.
- `user` invocando una acción de `admin`: 403. Mutación sin sesión: 401. Mutación con `Origin` ajeno: 403.
- La Data API (clave *publishable* o JWT `authenticated`) no lee ni escribe `public.users` ni ejecuta el hook.

## 10. Evidencia local (puerta 1a, 2026-10-28)
Rama local `spike/supabase-auth-1a` (sin push), Supabase CLI 2.120.0 (`supabase start`, PostgreSQL 17.11), `@supabase/ssr` 0.12.7, `@supabase/supabase-js` 2.117.3, OpenNext 1.20.12 en workerd con Hyperdrive local como `crm_poc_app`. Estado de la base reproducido con A-5a, A-4, A-6, A-5b y A-7 y después la migración 0001 y el hook. Resultado: 8/8 pruebas E2E (§9, salvo roles y CSRF, que llegan con las funciones de negocio), 41/41 unitarias, 0 errores de E/S entre peticiones, Worker de 1,88 MB comprimido. Detalle en [cloudflare-workers-auth.md](../planning/poc/cloudflare-workers-auth.md).

### 10.1 Fases 1b y 1c (2026-10-28, local, rama de la PoC)
- Unitarias 44/44; integración 9/9 en tres ejecuciones (vinculación condicional, idempotencia, `link_conflict`, 10 rondas de carrera con dos usuarios de Auth, 10 rondas de doble envío del mismo usuario: carrera detectada en el primer CI de GitHub y corregida en `decideLink`); `tsc`, ESLint y `drizzle-kit check` limpios.
- `scripts/auth-e2e.sh workers` y `docker`: **16/16 en cada runtime** (15 + 1 tras reiniciar la app) contra el Supabase local preparado como el proyecto real; 0 errores de E/S entre peticiones en workerd.
- Job `app` del CI (build y Playwright por defecto) 7/7; `compose-smoke` y `pooler-smoke` PASS.
- Los postchecks de A-7b y A-7c y la comprobación de la allowlist se ejecutaron contra el Supabase local con los valores esperados; el SQL del hook es reaplicable.
- Limitación local: Docker Desktop de este equipo no comparte `/Applications` con los contenedores, así que la CLI de Supabase no puede montar las plantillas desde el repositorio; los E2E se ejecutaron desde una copia idéntica en el *scratchpad*. En CI no aplica.
- CI de GitHub: el workflow está actualizado pero **no se ha ejecutado** (sin push).

## 11. Pendientes
- P-01: cargar las entradas por etapas (§4.1) en cada ambiente, fuera de Git.
- P-17: SMTP propio para el MVP (proveedor, remitente y DNS).
- P-19: CAPTCHA o limitación de intentos en registro, recuperación y login (H-3).
- P-08: R-15 (duración) y R-16 (permisos).
- P-18: portabilidad de Supabase Auth en Docker (GoTrue autoalojado) demostrada con prueba real.
- Vigilar en la prueba real el aviso de OpenNext sobre el *middleware* de Node.js (experimental).
