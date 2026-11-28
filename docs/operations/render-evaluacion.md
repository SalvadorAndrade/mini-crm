# Runbook — Render Free + Supabase (evaluación)

**Estado:** entorno de **evaluación y demostración**, no producción. Render Free no ofrece SLA, se suspende por inactividad y su documentación indica no usarlo para aplicaciones productivas. No se garantiza disponibilidad.

**Comprobado (2026-11-01):**
- responsable del proyecto: el servicio despliega desde `main`, el autodeploy está **desactivado** y el login con una cuenta autorizada funciona (panel no inspeccionado por el agente).
- Agente, con GET públicos: `/api/health` y `/api/health/db` responden `200 {"status":"ok"}`, `/login` responde 200, `/app` sin sesión redirige (307) a `/login` y las respuestas llevan `X-Robots-Tag: noindex, nofollow`. Evidencia: [sprint-001-evidence.md §B](../testing/sprint-001-evidence.md#b-ejecutar).

La aplicación todavía no tiene pipeline, seguimientos ni dashboard funcional.

## Infraestructura
- Web Service `mini-crm` (Render Free, runtime Docker, región Oregon). URL: `https://crm.example.test`.
- Panel de servicio: referencia histórica omitida; no se conserva un enlace operativo.
- Rama: `main` (la única rama permanente del repositorio). Dockerfile: `./Dockerfile`. *Health Check Path*: `/api/health`. Autodeploy: **off**.
- Supabase: PostgreSQL mediante el pooler en modo sesión (5432) con el rol de mínimo privilegio `crm_poc_app`; Supabase Auth para credenciales y sesiones (correo, contraseña y allowlist). La aplicación no usa `service_role`.

## Variables (solo nombres; los valores existen únicamente en Render)
`APP_URL`, `DATABASE_URL`, `DB_PREPARE=true`, `DB_POOL_MAX=2`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`. `PORT` no se define (Render inyecta `10000`).
- `DATABASE_URL` usa `sslmode=require` y el pooler en modo sesión.
- El modo transacción (6543) requiere `DB_PREPARE=false` y se prueba aparte.
- No copiar valores al repositorio, al chat, a los logs ni a capturas.
- `APP_URL` = `https://crm.example.test`: el origen público, https, sin ruta ni barra final de más.
  Desde el fix de 2026-11-11 la app rechaza en Render un `APP_URL` de loopback y no envía el correo.

## Supabase Auth: URL de los correos (obligatorio)
Los correos de alta y de recuperación llevan `redirect_to` = `APP_URL/auth/confirm`.
- **Supabase solo lo respeta si esa URL exacta está en *Redirect URLs*.** Si no lo está, la sustituye en silencio por el
  **Site URL**, y en un proyecto nuevo el Site URL es `http://localhost:3000`.
- El enlace consume su token al abrirse, así que la persona acaba en `localhost` con el enlace ya gastado. Una segunda
  apertura da `error_code=otp_expired`. Es lo que pasó el 2026-11-11.

En el panel de Supabase, en *Authentication → URL Configuration*:

| Campo | Valor |
|---|---|
| **Site URL** | `https://crm.example.test` |
| **Redirect URLs** | `https://crm.example.test/auth/confirm` (URL exacta). En el proyecto alojado no se añade `localhost`: el desarrollo local usa su propio Supabase (`npx supabase start`, `supabase/config.toml`) |

Con el Site URL correcto, si un enlace volviera a la raíz, `/` lo reenvía a `/auth/confirm`.

**Comprobación sin crear usuarios:** pedir un enlace de recuperación (`/forgot-password`) para una cuenta existente y
**mirar el enlace sin abrirlo**. Su `redirect_to` debe ser `https://crm.example.test/auth/confirm`.

**Límites que no cambian** (correo predeterminado de Supabase con PKCE;
[PoC A-8](poc-a8-default-email-pkce.md)):
- **Mismo navegador:** el enlace se abre en el navegador donde se pidió, y antes de unos 5 minutos.
- **Un solo uso:** el primer clic ya confirma el correo. Si algo falla después, el camino es *Olvidé mi contraseña*.

## Despliegue autónomo controlado
Conforme a [la política de autonomía](autonomia-operativa.md), el agente puede desplegar sin aprobación individual cuando el commit ya está en `main` y toda la CI obligatoria está verde sobre ese SHA.
1. Confirmar el SHA de `main`, el resultado de CI y que el servicio destino es `mini-crm` (`SERVICE_OR_DEPLOYMENT_ID_REDACTED`).
2. Ejecutar el despliegue manual de ese SHA. El autodeploy permanece desactivado; el agente controla el momento.
3. Esperar `Live`, verificar SHA y ejecutar los checks de abajo.
4. Si falla, revisar eventos/logs sin exponer secretos y recuperar el despliegue de aplicación anterior si es compatible con el esquema actual.

## Verificación tras un despliegue
1. En Render: SHA y rama del despliegue, estado `Live`.
2. `GET /api/health` → 200 `{"status":"ok"}`.
3. `GET /api/health/db` → 200 `{"status":"ok"}`, sin secretos ni detalles internos.
4. `/login` → cuenta autorizada → `/app` → logout; contraseña incorrecta rechazada; `/app` sin sesión redirige a `/login`.
5. Logs de Render: solo códigos de error permitidos; no imprimir errores crudos ni URLs de conexión.

Los GET públicos de los pasos 2–4 se comprueban con `scripts/http-check.sh`, de solo lectura: un GET por ruta contra un origen fijo (`render` = `https://crm.example.test`, `local` = `http://localhost:3000`), sin cuerpo, sin seguir redirecciones y sin `~/.curlrc`. Valida antes de enviar nada: 1–10 rutas absolutas con caracteres seguros y consulta opcional; rechaza `..`, `//`, opciones y URLs embebidas (código 2). Imprime `<ruta> <código>`, `-> <Location>` en las redirecciones y el cuerpo de `/api/health*` (máx. 200 caracteres); un error de conexión sale con el código de `curl`.

```sh
./scripts/http-check.sh render /api/health /api/health/db /login /app/seguimientos
```

Tras ≥ 15 min sin tráfico, la primera petición tarda alrededor de un minuto (arranque en frío). No se considera una caída.

## Rollback
- En Render: *Rollback* al despliegue anterior que funcionaba, o *Manual Deploy* del SHA previo.
- No restaurar respaldos ni revertir destructivamente el esquema. La recuperación de base de datos requiere autorización expresa.
- No cambiar contraseñas administrativas ni configuración global de autenticación. Las correcciones ordinarias de esquema/permisos del CRM siguen la política de autonomía.
- Si el fallo es de configuración que requiere revelar o sustituir secretos, detenerse y solicitar intervención de responsable del proyecto; el agente no imprime ni registra valores.

## Migraciones
- No forman parte del build ni del arranque del contenedor.
- Cada migración contra Supabase de evaluación se prueba localmente, se revisa en el PR y se aplica de forma explícita por el agente después del merge y CI verde, conforme a [autonomia-operativa.md](autonomia-operativa.md) y [modelo de datos §7](../architecture/modelo-datos.md#7-migraciones). Debe existir comprobación de compatibilidad y postcheck; el respaldo verificable solo es obligatorio antes de operaciones destructivas, cambios de datos sensibles o el paso a producción. Migraciones destructivas y restauraciones requieren autorización expresa.

## Seguridad
- Secretos solo en el panel de Render; la `publishable key` es pública por diseño, `service_role` nunca se usa en la aplicación.
- Mantener autodeploy desactivado para que el agente despliegue solo después de CI verde y merge. No cambiar la rama del servicio ni sus variables/secretos sin autorización expresa.
- No usar datos reales de clientes en la demo. SMTP de confirmación y recuperación: se valida por separado ([smtp-mvp.md](smtp-mvp.md)).
- Vercel puede seguir publicando checks de integración en GitHub hasta que se desvincule desde su panel; no indican un despliegue.
