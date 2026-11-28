# PoC Render Free — prevalidación (sin crear servicios)

> **HISTÓRICO — ejecutado.** El servicio de Render ya existe y despliega desde `main` con autodeploy desactivado. Procedimiento vigente: [render-evaluacion.md](render-evaluacion.md). No repetir los pasos de este documento.

Fecha: 2026-10-31. Autorizado por responsable del proyecto: solo prevalidación. No se creó ninguna cuenta ni servicio, no se desplegó nada, no se tocó Supabase alojado. Presupuesto obligatorio: **0 MXN**. Contexto: [investigación de hosting gratuito](investigacion-hosting-gratuito.md).

Etiquetas: **[V]** documentación oficial de Render, **[M]** medido en local, **[I]** inferencia, **[PV]** por verificar.

## 1. Compatibilidad con Render Free

| Punto | Resultado |
|---|---|
| Build desde `Dockerfile` | Render construye con BuildKit desde el `Dockerfile` del repositorio, admite builds multietapa y respeta `.dockerignore` [V] ([Docker](https://render.com/docs/docker)). Construye la última etapa (`runtime`), igual que `docker build .` [I]; probado en local sin `--target` [M] |
| Free con runtime Docker | Las instancias Free sirven para *web services* [V]. El formulario de creación ofrece el plan Free en el flujo de imagen Docker ([web services](https://render.com/docs/web-services)) [V]; **para la build desde `Dockerfile` no hay confirmación literal** [PV]. Se comprueba en el formulario antes de crear (puerta 1) |
| Despliegue desde GitHub | Servicio conectado al repositorio [V]; builds en máquina de 2 CPU / 8 GB, 500 min/mes, 120 min por build [V] ([build pipeline](https://render.com/docs/build-pipeline)) |
| Tarjeta / facturación | La documentación oficial no exige método de pago para servicios Free; solo lo menciona para excedentes: **sin método de pago, Render suspende en lugar de cobrar** [V] ([free](https://render.com/docs/free)). El soporte de Render ha indicado en su foro que puede pedirse una tarjeta por controles antifraude [PV] ([foro](https://community.render.com/t/unable-to-create-web-service-on-free-plan/6046)). Se comprueba al crear la cuenta (puerta 2) |
| CPU y memoria | **0,1 CPU, 512 MB**, plan `free` [V] ([compute plans](https://render.com/docs/compute-plans)) |
| Inactividad | Se apaga tras **15 min** sin tráfico entrante; reanudar tarda «about one minute» [V]. 750 h de instancia por workspace y mes [V] |
| Otros límites | 5 GB/mes de salida en Hobby [V]; sin escalado, discos persistentes, *one-off jobs* ni *shell* [V]; puertos salientes 25/465/587 bloqueados [V]; puede reiniciarse en cualquier momento [V] |
| Restricciones de uso | «Do not use them for production applications»: pruebas, proyectos personales o probar Render [V]. El uso comercial no se aborda [V]. La evaluación interna no es producción [I] |
| Puerto | `PORT` vale `10000` por defecto y hay que escuchar en `0.0.0.0` [V]. La imagen usa `HOSTNAME=0.0.0.0` y `node server.js` lee `PORT`, y la variable inyectada por Render prevalece sobre el `ENV PORT=3000` de la imagen [I]; probado con `PORT=10000` [M] |
| Variables en la build | Render pasa todas las variables como *build args* [V]. El `Dockerfile` solo declara `NODE_VERSION` y `APP_VERSION`, de modo que `DATABASE_URL` y la clave no entran en la imagen [I, revisado en el código] |
| PostgreSQL | Salida IPv4 → pooler de Supabase en **modo sesión 5432** como `crm_poc_app`, el mismo origen que Hyperdrive (A-11a, A-13). postgres.js 3.4.9 aplica `?sslmode=require` de la URL (`node_modules/postgres/src/index.js:443`) [V, código] |

## 2. Prueba local con las restricciones de Render [M]

La misma imagen (`docker build .`, 16 s), con `--cpus=0.1 --memory=512m --memory-swap=512m` y `PORT=10000`, contra el Supabase local de la CLI (sin acceso al proyecto alojado):

| Medida | Resultado |
|---|---|
| Arranque hasta el primer 200 de `/api/health` | 14,1 s |
| Primera carga de `/login` | 3,6 s; en caliente, 0,2–0,9 s |
| `scripts/poc-verify-real.sh http://localhost:3000` | **12/12 PASS** |
| `e2e/auth-supabase.spec.ts` (fase principal: registro, login, contraseña incorrecta, recuperación, logout, desactivación, rechazo fuera de la allowlist, renovación del token…) | **18/18 PASS** (4,5 min; 1 *skip* propio de la fase de reinicio) |
| Memoria | 66–79 MiB de 512 MiB; sin OOM ni reinicios |

Salvedad: `--cpus=0.1` limita una fracción de la CPU de un Mac; la de Render es otro hardware [I]. Los tiempos son una aproximación, no una garantía.

## 3. Cambios necesarios en la aplicación

**Ninguno.** No hacen falta cambios de código, de `Dockerfile` ni de dependencias. Solo configuración:
- La `HEALTHCHECK` del `Dockerfile` no la usa Render: hay que configurar *Health Check Path* `/api/health` en el panel [I].
- `.dockerignore` no excluye `.open-next/` ni `.wrangler/`, pero están en `.gitignore` y no existen en el clon de Render [I]; no afecta.

## 4. Pasos de configuración (preparados, **no ejecutados**; requieren autorización)

**Puertas de NO-GO inmediato:** (1) si al crear la cuenta se exige tarjeta o facturación → parar; (2) si el formulario no ofrece *Instance Type: Free* con *Language: Docker* → parar, sin crear el servicio.

Render (panel, responsable del proyecto):
1. Cuenta nueva en Render (workspace Hobby) con GitHub, **sin método de pago**. Permisos de la app de GitHub limitados a este repositorio.
2. *New → Web Service* → repositorio → rama `poc/cloudflare-workers-auth` (o la que se apruebe) → *Language* `Docker`, *Dockerfile Path* `./Dockerfile`, contexto la raíz → *Region* la más cercana a `us-east-2` (Ohio, si está disponible [PV]) → *Instance Type* **Free**.
3. *Advanced*: *Health Check Path* `/api/health`; *Auto-Deploy* **Off** (despliegue manual, como en la PoC de Workers).
4. Variables (los secretos solo en el panel, nunca en el repositorio ni en el chat):

| Variable | Valor |
|---|---|
| `DATABASE_URL` | `postgresql://crm_poc_app.<ref>:<contraseña>@aws-<n>-us-east-2.db.example.test:5432/postgres?sslmode=require` (secreto; el mismo rol y pooler que Hyperdrive) |
| `DB_PREPARE` | `true` (modo sesión) |
| `DB_POOL_MAX` | `2` (cuenta en el *pool size* de Supavisor) |
| `SUPABASE_URL` | `https://<ref>.supabase.co` |
| `SUPABASE_PUBLISHABLE_KEY` | la *publishable* del proyecto (pública por diseño; nunca `service_role`) |
| `APP_URL` | `https://<servicio>.onrender.com` (se conoce al elegir el nombre) |
| `PORT` | no definirlo: Render inyecta `10000` |

5. *Create Web Service* → primer despliegue manual del commit aprobado.

Supabase:
- **Para la prueba mínima no hace falta ningún cambio:** el login con contraseña y el logout no usan *Redirect URLs*, la allowlist ni el hook cambian, y no se crean usuarios.
- Solo si después se prueban correos (alta o recuperación) en Render: añadir `https://<servicio>.onrender.com/auth/confirm` a *Redirect URLs* (cambio de configuración, con autorización). El *Site URL* no se toca.

Verificación tras el despliegue (Claude, solo lectura, salvo lo que hace responsable del proyecto en el navegador):
1. `scripts/poc-verify-real.sh https://<servicio>.onrender.com` → 12/12.
2. responsable del proyecto: login con su cuenta → `/app` → logout; contraseña incorrecta → rechazo.
3. A-17 por el MCP de solo lectura: `users = 1`, `auth_users = 1`, `auth_users_without_allowlist_row = 0`.
4. Arranque en frío: sin tráfico ≥ 15 min, medir el tiempo hasta el 200 de `/login`; memoria en el panel.

Criterio GO del despliegue de prueba: puertas 1–2 superadas, verificaciones 1–3 en verde, arranque en frío ≤ 90 s y memoria < 512 MB sin reinicios.

## 5. Recomendación

**GO para autorizar el primer despliegue de prueba en Render Free**, condicionado a las dos puertas del §4, que solo pueden comprobarse en el panel. La aplicación funciona sin cambios con las restricciones de CPU y memoria de Free (simulación local: 12/12 y 18/18, 79 MiB) y no requiere cambios en Supabase. Riesgos que se aceptan para la evaluación: el arranque de ~1 min tras 15 min sin tráfico (demo y webhooks de n8n), «no production» y la falta de SLA.
