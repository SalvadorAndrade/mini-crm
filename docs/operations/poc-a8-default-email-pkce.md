# A-8′ — Plantilla de correo predeterminada de Supabase con PKCE (experimento local)

Estado: **evidencia local, sin cambios de código**. Fecha: 2026-10-30. Autorizado por responsable del proyecto: `npm ci`, experimento local con correos sintéticos y documentación. Sin cambios en Supabase alojado ni en Cloudflare.

## Motivo
Supabase exige SMTP propio para editar plantillas y la PoC no lo configura (A-9′). El flujo actual depende de una plantilla personalizada (`/auth/confirm?token_hash=…&type=email|recovery` + `verifyOtp`). La plantilla predeterminada envía `{{ .ConfirmationURL }}`.

## Montaje
- Proyecto Supabase local aislado (`project_id` distinto) con `supabase/config.toml` del repositorio **sin** las secciones `[auth.email.template.*]`; resto igual (confirmación activada, contraseña mínima 12, hook `before_user_created`). CLI 2.120.0, GoTrue v2.197.0, PostgreSQL 17.
- Base preparada con `scripts/supabase-local-setup.mjs` (A-5a, migraciones 0000–0001, rol de la app, hook).
- Cliente `@supabase/ssr` 0.12.7 (`createServerClient`, flujo PKCE forzado), con un almacén de cookies por «navegador», como hace la Server Action.
- Correos sintéticos `*@example.test`, leídos en Mailpit. Pila detenida y volúmenes eliminados al terminar.

## Resultados (hechos observados)
| # | Caso | Resultado |
|---|---|---|
| 1 | Alta de un correo fuera de la allowlist | 403 del hook; 0 filas en `auth.users`; sin correo |
| 2 | Alta autorizada con `emailRedirectTo = <app>/auth/confirm` | Sin sesión; cookie `…-code-verifier` guardada. Correo «Confirm your email address» con `<supabase>/auth/v1/verify?token=pkce_…&type=signup&redirect_to=<app>/auth/confirm` |
| 3 | GET del enlace | 303 a `<app>/auth/confirm?code=…`; el correo queda confirmado con el GET |
| 3b | Segundo GET del mismo enlace (p. ej., tras un escáner) | 303 a `<app>/auth/confirm?error=access_denied&error_code=otp_expired&error_description=…` |
| 4 | Canje del `code` en otro navegador (sin verificador) | `pkce_code_verifier_not_found`, sin sesión |
| 4b | Canje después en el navegador original | Sesión con `amr = [{ method: "email/signup" }]` (no `otp`). El intento fallido no consumió el código |
| 4c | `getClaims()` / `getUser()` | `amr` firmado = `email/signup`; correo confirmado; identidad solo `email`; 0 factores; sin `new_email` |
| 4d–e | `updateUser({ password })` y `signOut({ scope: "others" })` con esa sesión | Ambos sin error |
| 5 | Login con contraseña | `amr = password` |
| 6 | Recuperación (`resetPasswordForEmail` con `redirectTo`) | Correo «Reset your password», `type=recovery`, token `pkce_`; 303 con `code`; canje: `amr = recovery` |
| 7 | Toma de cuenta por prerregistro: el atacante registra la dirección de la víctima con su contraseña | La víctima pulsa: correo confirmado, pero su canje falla (`pkce_code_verifier_not_found`). El atacante entra con contraseña: `amr = password` (rechazado por `not_email_link` y sin vinculación). La víctima recupera: `amr = recovery` (puede fijar contraseña y revocar al atacante) |
| 8 | `redirect_to` a otro host (`https://evil.example/…`, `http://localhost:8787.evil.example/…`) | Se sustituye por la *Site URL* (`/?code=…`). Sin redirección abierta |
| 8b | Sin `redirectTo` | Va a la *Site URL* raíz con `?code=` |
| 8c | Otra ruta del mismo host que la *Site URL* o de `localhost` | Aceptada aunque no esté en `additional_redirect_urls` (comportamiento local; en el proyecto alojado mantener la URL exacta en *Redirect URLs*) |

## Conclusiones
1. **Compatible con las reglas de seguridad**, con un ajuste: `isFreshEmailLink` solo acepta `otp`, así que hoy rechazaría el alta y la recuperación con `not_email_link`. Con PKCE los métodos son `email/signup` y `recovery`; ambos exigen acceso al buzón. `password` sigue sin servir para vincular.
2. Se conservan sin cambios: hook de allowlist, contraseña desechable, orden de `/set-password` (comprobación → `updateUser` → revocar otras sesiones → vincular), roles en `public.users`, `getUser()` por petición, límite de 15 min.
3. **Limitación nueva:** el enlace debe abrirse en el mismo navegador donde se pidió (verificador PKCE). En otro dispositivo, el correo queda confirmado pero sin sesión; se usa «Olvidé mi contraseña».
4. **Limitación nueva:** el token se consume en el GET a Supabase, antes del botón de `/auth/confirm`. Un escáner de enlaces lo gasta (3b); la persona ve un error genérico y pide otro enlace (correo predeterminado: 2 por hora, A-9′). El botón sigue protegiendo el canje del `code`.
5. La URL de retorno debe venir de configuración explícita (`APP_URL`), no de cabeceras de la petición.

Salida completa del experimento: fuera del repositorio (scratchpad de la sesión). Las claves usadas son las predeterminadas públicas de la CLI local.

## Implementación y pruebas (2026-10-30, local, sin commit)
Autorizada por responsable del proyecto (7 puntos del cambio mínimo). Sin cambios en Supabase alojado ni en Cloudflare.
- Código: `APP_URL` validada (`emailLinkRedirectUrl`, https salvo loopback, solo origen; falla cerrada); `signUp`/`resetPasswordForEmail` con `emailRedirectTo`/`redirectTo`; `/auth/confirm` con botón POST que canjea `code` (`exchangeCodeForSession`) y error genérico ante `error_code` o sin código; `EMAIL_LINK_METHODS = {email/signup, recovery}`; plantillas personalizadas eliminadas de `supabase/config.toml`.
- Configuración: `APP_URL` en `wrangler.jsonc` (`vars`), `compose.yaml`, `compose.e2e.yaml`, `.env.example` y `scripts/auth-e2e.sh`; `scripts/poc-verify-real.sh` comprueba `/auth/confirm?code=forged`.
- Resultados (Node 24.22.1): ESLint y `tsc` limpios; unitarias 46/46; integración 9/9 (PostgreSQL 17 desechable); `scripts/auth-e2e.sh docker` 17/17 + 1/1 tras reinicio; `scripts/auth-e2e.sh workers` 17/17 + 1/1 tras reinicio, 0 errores de E/S entre peticiones.
- E2E nuevos o reescritos: enlace abierto en otro navegador (sin sesión, sin vínculo), enlace ya usado por un escáner (`otp_expired`, error genérico), código falsificado / retorno con error / sin código, y prerregistro y cambio de correo pendiente con el dueño completando por recuperación.
- Ya no aplica la limitación de §10.1 de la spec (montaje de plantillas desde `/Applications`): los E2E se ejecutaron desde el repositorio.

## A-16: el enlace terminó en `/login` (2026-10-30)
Síntoma en Workers: correo recibido, enlace abierto, «Continuar» → `/login?error=link`, sin llegar a `/set-password`. A-15 (12/12) descartó `APP_URL`, cookies `Secure`, rutas y Hyperdrive; la redirección de la Server Action en Workers funciona (POST con código falso → 303 a la página de error esperada).

Experimento local (misma pila aislada, `@supabase/ssr` como la Server Action):
| Caso | Resultado |
|---|---|
| Alta, clic y canje inmediatos | Sesión |
| Alta, clic y canje a los 270 s | Sesión |
| Alta, clic a los 330 s y canje | `flow_state_expired`, sin sesión; correo confirmado por el GET |
| Alta, clic inmediato, canje a los 330 s | `flow_state_expired` |
| Recuperación, clic y canje a los 330 s | `flow_state_expired` |

**Causa raíz:** Supabase Auth caduca el estado de flujo PKCE de alta y recuperación a los 5 minutos de la **solicitud** (`auth.flow_state.created_at`), aunque el enlace se pulse después; el plazo del correo (`otp_expiry`, 1 h) no aplica al canje. Los E2E pulsaban el enlace en segundos y no lo cubrían. La app no controla ese plazo (no se ha verificado ningún ajuste equivalente en el panel alojado) y evitarlo exige cambiar de flujo (plantilla con `token_hash`, que exige SMTP propio, o flujo implícito, que entregaría los tokens en la URL a los escáneres de enlaces).

**Corrección mínima (sin cambios de seguridad):** el canje fallido lleva a `/forgot-password?error=link` con el formulario para pedir otro enlace (el correo ya está confirmado); `/signup`, `/forgot-password` y `/auth/confirm` avisan: «ábrelo en este navegador antes de 5 minutos». E2E de regresión: alta con el estado de flujo envejecido 6 min → `/forgot-password?error=link`, sin sesión ni vínculo → recuperación → `/set-password` → `/app` vinculado.

Para confirmar la causa en Workers (solo lectura): en los logs del Worker, la línea `auth: link_exchange_failed code=flow_state_expired` (otro navegador: `pkce_code_verifier_not_found`).

Pruebas locales de la corrección (Node 24.22.1): ESLint y `tsc` limpios; unitarias 46/46; `scripts/auth-e2e.sh docker` 18/18 + 1/1 tras reinicio; `scripts/auth-e2e.sh workers` 18/18 + 1/1 tras reinicio, 0 errores de E/S entre peticiones. Desplegado (`2bed45b`, versión `[identificador de infraestructura omitido]`, 2026-10-31); A-16 completado por recuperación en el Worker real. Pendiente: repetir el alta inicial desde `/signup` abriendo el enlace antes de 5 minutos.
