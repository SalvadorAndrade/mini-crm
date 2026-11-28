# Investigación: Vercel (Hobby) y Supabase (Free) para el entorno de evaluación

> **HISTÓRICO.** Vercel Hobby se descartó por ser de uso no comercial. Entorno vigente: [Render Free + Supabase](render-evaluacion.md).

Sprint 001, tareas 8 y 9 (S001-AC-09). Uso: [despliegue-evaluacion.md](despliegue-evaluacion.md).

Fecha de consulta: 2026-10-26

Alcance: solo documentación pública oficial (vercel.com/docs, vercel.com/legal, supabase.com/docs, supabase.com/pricing, supabase.com/terms). No se abrió ningún panel, cuenta ni CLI. Las citas están en inglés, como aparecen en la fuente, y tienen 25 palabras o menos. Cuando la página indica fecha de actualización (`last_updated`), aparece entre paréntesis.

Leyenda: **CONFIRMADO** = explícito en la documentación oficial. **POR VERIFICAR** = no está explícito, es ambiguo o es una inferencia.

---

## Vercel

### V1. Uso comercial en Hobby

**Hallazgo.** Hobby está restringido a uso personal y no comercial. Vercel define "commercial usage" como cualquier deployment usado para la ganancia económica de *cualquier persona* que participe en *cualquier parte* de la producción, **incluido un empleado o consultor pagado que escribe el código**. Un CRM interno del sistema de origen, construido por un empleado o consultor pagado y usado para operar la venta de la empresa, cae dentro de esa definición aunque no cobre a visitantes. Los Terms of Service no definen "commercial use", pero exigen uso "personal or non-commercial". Las Fair Use Guidelines remiten a los ToS.

- https://vercel.com/docs/limits/fair-use-guidelines#commercial-usage (2026-09-14)
  - "Hobby teams are restricted to non-commercial personal use only. All commercial usage of the platform requires either a Pro or Enterprise plan."
  - "...used for the purpose of financial gain of anyone involved in any part of the production of the project, including a paid employee or consultant writing the code."
  - Ejemplos citados: cobro a visitantes, anuncios, venta de productos o servicios, pago por crear u hospedar el sitio, afiliados. La lista "not limited to" no es exhaustiva.
  - "If you are unsure whether or not your site would be defined as commercial usage, please contact the Vercel Support team."
- https://vercel.com/docs/plans/hobby (2026-09-14): "the Hobby plan restricts users to non-commercial, personal use only."
- https://vercel.com/legal/terms (Last Updated October 19, 2026), sección 4 (Hobby Plan): "You shall only use the Services under a Hobby plan for your personal or non-commercial use."

**Estado.** CONFIRMADO: Hobby es solo para uso no comercial y personal, y la definición incluye el código escrito por un empleado o consultor pagado. La conclusión de que este CRM interno es uso comercial es una inferencia muy fuerte a partir de esa definición. La documentación no menciona expresamente las "internal tools", así que la confirmación formal solo puede darla Vercel Support (POR VERIFICAR con Support). **Riesgo de hito:** evaluar en Hobby puede incumplir los términos. Las alternativas son Pro (Developer seat de $20 USD por usuario al mes, según la página de Hobby) o el Pro trial, que tiene limitaciones propias.

Nota adicional (CONFIRMADO, https://vercel.com/docs/limits): "Vercel does not support connecting a project on your Hobby team to Git repositories owned by Git organizations." Si el repositorio pasa a una organización de GitHub, Hobby no puede conectarlo.

### V2. Métodos de deploy manual y efecto del Ignored Build Step

#### Contexto: cómo funciona el Ignored Build Step
- https://vercel.com/docs/project-configuration/project-settings#ignored-build-step (2026-09-21)
  - "By default, Vercel creates a new deployment and build ... for every commit pushed to your connected Git repository."
  - "When your deployment enters the `BUILDING` state, the command you've entered in the Ignored Build Step section will be run."
  - "If the command exits with code `0`, the build is immediately aborted, and the deployment state is set to `CANCELED`"
  - "canceled builds initiated using the ignore build step will still count towards your deployment quotas and concurrent build slots."
- https://vercel.com/docs/project-configuration/vercel-json (`ignoreCommand`, 2026-08-14): "This `ignoreCommand` property will override the Command for Ignoring the Build Step for a given deployment."

**Interpretación.** Según la redacción, el comando se ejecuta cuando **cualquier** deployment entra en `BUILDING`, sin distinguir el origen. Con `exit 0`, todo build remoto se cancelaría, sea de Git, CLI con build remoto o deploy hook. La documentación **no dice explícitamente** si aplica o no al CLI ni a los deploy hooks. La guía KB (https://vercel.com/kb/guide/how-do-i-use-the-ignored-build-step-field-on-vercel) solo trata casos con Git. → **POR VERIFICAR** con una prueba controlada y autorizada.

Hay otra consecuencia (CONFIRMADO): cada push cancelado también **consume cuota** (100 deployments por día en Hobby). La alternativa documentada para no desplegar desde Git es `git.deploymentEnabled: false` en `vercel.json`:
- https://vercel.com/docs/project-configuration/git-configuration#git.deploymentenabled (2026-08-25): "To turn off automatic deployments for all branches, set the property value to `false`."
- La documentación no indica si `git.deploymentEnabled` afecta al CLI o a los deploy hooks: POR VERIFICAR. Sí lo indica para la propiedad heredada `github.enabled`: "Deploy Hooks will not be triggered if you have the `github.enabled = false` configuration" (https://vercel.com/docs/deploy-hooks). CONFIRMADO para `github.enabled` (deprecated).

#### (a) `vercel deploy` / `vercel --prod` desde un directorio local
- **Sube archivos locales:** CONFIRMADO. https://vercel.com/docs/deployments/vercel-ignore (2025-03-12): "Aside from the default exclusions, all files within your project are uploaded to Vercel if no source path is specified to be excluded in a `.vercelignore`".
- **Archivos ignorados:** CONFIRMADO para `.vercelignore` y la lista por defecto. https://vercel.com/docs/builds/build-features#ignored-files-and-folders (2026-09-16): "These ignored files are only relevant when using Vercel CLI." La lista incluye `.git`, `.next`, `.vercel`, `node_modules`, `.env.local`, `.env.*.local` y el archivo `.gitignore` en sí.
  - **No se documenta que el CLI respete los patrones de `.gitignore`.** POR VERIFICAR. Por precaución, conviene usar un `.vercelignore` explícito.
  - **Riesgo (CONFIRMADO por omisión):** `.env` (sin sufijo `.local`) **no** está en la lista por defecto. Un `.env` local con secretos se subiría si no se excluye en `.vercelignore`.
  - Límite de subida por CLI en Hobby (https://vercel.com/docs/limits): "the maximum size of the source files that can be uploaded is limited to 100 MB for Hobby and 1 GB for Pro." CONFIRMADO.
- **Build local o remoto:** sin `--prebuilt`, el CLI sube el código fuente y el build ocurre en Vercel, en remoto. CONFIRMADO de forma indirecta. https://vercel.com/docs/cli/deploying-from-cli dice que con prebuilt se sube "without a remote build of your source code", lo que implica que el modo normal sí hace build remoto.
- **`--prebuilt`:** CONFIRMADO. https://vercel.com/docs/cli/deploy#prebuilt (2026-09-18): "The `--prebuilt` option can be used to upload and deploy the results of a previous `vc build` execution located in the .vercel/output directory." El flujo es `vercel pull --environment=...`, después `vercel build` y después `vercel deploy --prebuilt [--prod] [--archive=tgz]`.
  - Advertencia (CONFIRMADO): "When using the `--prebuilt` flag, System Environment Variables will be missing at build time".
  - Si `--prebuilt` evita el Ignored Build Step: **POR VERIFICAR**. Es una inferencia razonable, porque no hay build remoto, pero no está documentado.
- **`--prod --skip-domain` + `vercel promote`:** CONFIRMADO (https://vercel.com/docs/cli/deploying-from-cli): permite preparar un build de producción y promoverlo después a mano.
- **Ignored Build Step en un deploy por CLI con build remoto:** **POR VERIFICAR**. Según la redacción general, se ejecutaría al entrar en `BUILDING` y `exit 0` cancelaría el deploy.

#### (b) Deploy Hooks
- https://vercel.com/docs/deploy-hooks (2026-09-16)
  - "Deploy Hooks allow you to create URLs that accept HTTP `POST` requests to trigger deployments and re-run the Build Step."
  - Requieren un proyecto conectado a Git y despliegan la rama elegida desde el repositorio, no archivos locales.
  - Seguridad: "This allows anyone with the URL to deploy your project, so treat it with the same security as you would any other token or password."
  - Límites: 5 hooks por proyecto en Hobby y Pro, y "up to 60 times per hour per project".
- **¿Aplica el Ignored Build Step?** **POR VERIFICAR.** La documentación de deploy hooks no lo menciona. Como un hook "re-run the Build Step", lo más probable es que un `exit 0` cancele el build (inferencia).

#### (c) Redeploy y promote desde el dashboard
- CONFIRMADO: el redeploy desde el dashboard permite **omitir** el Ignored Build Step. https://vercel.com/docs/project-configuration/project-settings#ignore-build-step-on-redeploy:
  - "you can also skip the build step when redeploying your app" … "Uncheck the **Use project's Ignore Build Step** checkbox".
  - Es la **única** mención oficial explícita de cómo interactúa el Ignored Build Step con un método manual. El redeploy reconstruye un deployment existente, que puede venir de Git o del CLI.
- Promote: `vercel promote [deployment-id or url]` o el dashboard (https://vercel.com/docs/cli/deploying-from-cli). Promover un deployment ya construido no vuelve a hacer build, así que no debería ejecutar el ignore command. Esto es una inferencia: POR VERIFICAR.

**Método más seguro respaldado por documentación (propuesta, no aprobada):** `vercel pull` → `vercel build` → `vercel deploy --prebuilt` (preview), seguido de `vercel promote` o `--prod`. Si un build remoto se cancela por el ignore command, el redeploy desde el dashboard con la casilla desmarcada está documentado. Antes de usarlo como estándar hay que validar con una prueba que `--prebuilt` no queda bloqueado.

### V3. Rollback
- https://vercel.com/docs/instant-rollback (2026-07-07)
  - "For teams on a Pro or Enterprise plan, all deployments previously aliased to a production domain are eligible to roll back. Hobby users can roll back to the immediately previous deployment."
  - "After a rollback, Vercel turns off auto-assignment of production domains." Esto se deshace con "Undo Rollback" o con `vercel promote`.
  - Solo es elegible un deployment que haya estado asignado (aliased) a producción. Hay un único rollback simultáneo por proyecto.
- **Estado:** CONFIRMADO. En Hobby solo se puede volver al deployment de producción **inmediatamente anterior**. Para ir más atrás, cabe la promoción manual de un deployment concreto con `vercel promote`. La documentación de promote no se revisó a fondo para Hobby: POR VERIFICAR.

### V4. Node.js 24
- https://vercel.com/docs/functions/runtimes/node-js/node-js-versions (2026-02-27): "Current available versions are: **24.x** (default) / **22.x**".
- Se fija en Project Settings o en `package.json` con `"engines": { "node": "24.x" }`, que tiene prioridad sobre la configuración del proyecto.
- Página relacionada: "Node.js 20 is being deprecated on October 1, 2026".
- **Estado:** CONFIRMADO. Node 24.x está soportado y es la versión por defecto.

### V5. Región de funciones
- https://vercel.com/docs/functions/configuring-functions/region (2026-08-11)
  - "By default, Vercel Functions execute in Washington, D.C., USA (`iad1`) for all new projects".
  - Límites: "Hobby | Single region".
  - Se configura en Settings → Functions → Function Regions, con `"regions": ["cle1"]` en `vercel.json` o con `vercel --regions`.
- https://vercel.com/docs/project-configuration/vercel-json#regions: "Hobby plans can select any single region."
- https://vercel.com/docs/regions (2026-08-11): fila "cle1 | us-east-2 | Cleveland, USA". También: "Functions should be executed in the same region as your database, or as close to it as possible".
- **Estado:** CONFIRMADO. La región por defecto es `iad1` (us-east-1). Hobby puede elegir **una** región. `cle1` corresponde exactamente a AWS us-east-2, la misma región que el proyecto Supabase.

### V6. Límites de Hobby relevantes
Fuentes: https://vercel.com/docs/plans/hobby, https://vercel.com/docs/limits y https://vercel.com/docs/limits/fair-use-guidelines. Todas CONFIRMADO.

| Recurso | Hobby | Cita o fuente |
|---|---|---|
| Duración máxima de función | 300 s (default y máximo) | limits: "300s (5 minutes) default and max" |
| Memoria y CPU de función | 2 GB / 1 vCPU | limits: "2 GB / 1 vCPU default and max" |
| Function Invocations | primeras 1,000,000 al mes | plans/hobby: "First 1,000,000" |
| Active CPU | 4 CPU-hrs | plans/hobby |
| Provisioned Memory | 360 GB-hrs | plans/hobby |
| Fast Data Transfer | primeros 100 GB | plans/hobby: "First 100 GB" |
| Fast Origin Transfer | primeros 10 GB | plans/hobby |
| CDN Requests | primeros 1,000,000 | plans/hobby |
| Build time por deployment | 45 min | limits: "The maximum duration of the Build Step is 45 minutes." |
| Deployments por día | 100 | limits |
| Builds por hora | 100 | limits: "build `100` Deployments every `3600` seconds" |
| Deployments concurrentes | 1 | limits |
| Runtime logs | 1 hora | plans/hobby |
| Subida de código por CLI | 100 MB | limits |

- **"Build minutes" como cuota mensual:** la documentación de Hobby **no indica** una cuota mensual de minutos de build. Solo aparecen el límite de 45 min por deployment y los límites de cantidad de builds.
- Si se excede una cuota: "if you exceed your usage limits on the Hobby plan, you will have to wait until 30 days have passed before you can use the feature again." (plans/hobby). CONFIRMADO.

### V7. Deployment Protection en Hobby
- https://vercel.com/docs/plans/hobby: Hobby incluye "Vercel Authentication for preview and production deployments, Deployment Protection Exceptions, and Shareable Links".
- https://vercel.com/docs/deployment-protection (2026-09-15): "Standard Protection is available on all plans" (protege todo excepto los dominios de producción). "Protecting all deployments is available on all plans". Password Protection: "Not available on Hobby".
- https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication: "Those on the Hobby plan can only have one external user per account." Los Shareable Links permiten acceso sin cuenta.
- **Estado:** CONFIRMADO. Vercel Authentication está disponible en Hobby, tanto para previews (Standard) como para todos los deployments. **Riesgo:** solo se permite un usuario externo por cuenta. Si responsable del producto debe entrar con su cuenta de Vercel, consume ese cupo. Las alternativas son los Shareable Links o dejar producción sin protección de Vercel y depender de la autenticación propia del CRM.

---

## Supabase

### S1. Cadenas de conexión, pooler y prepared statements
- https://supabase.com/docs/guides/database/connecting-to-postgres
  - Transaction mode (shared pooler, Supavisor): puerto **6543**. Formato: `postgresql://postgres.[PROJECT-REF]:[YOUR-PASSWORD]@aws-[INDEX]-[REGION].db.example.test:6543/postgres`.
  - "`[INDEX]` in the shared pooler host is a pooler cluster index, not part of the region name." Para este proyecto la región sería `us-east-2`. El índice se obtiene del dashboard, pero aquí no se consultó.
  - Session mode: "Port `5432` reaches Postgres for a direct connection and Supavisor for session mode."
  - "Transaction mode does not support prepared statements. To avoid errors, turn them off in your connection library."
  - Ejemplo oficial con postgres.js: `postgres(process.env.DATABASE_URL, { max: 1, prepare: false, ssl: 'require' })`. También: "Create the client once at module scope, not per request."
  - Dedicated pooler: "On paid plans, Supabase provisions a dedicated pooler that runs alongside your Postgres database." "The dedicated pooler runs in transaction mode only." "Port `6543` reaches PgBouncer for the dedicated pooler and Supavisor for shared transaction mode."
  - Conexión directa: "Direct connections are on IPv6, or on IPv4 if the project has the IPv4 add-on." En redes solo IPv4 hay que usar el shared pooler.
- https://supabase.com/docs/guides/database/drizzle: la guía de Drizzle usa `postgres(connectionString, { prepare: false })` con el comentario "Disable prefetch as it is not supported for "Transaction" pool mode".
- **Estado:** CONFIRMADO. En Free se usa el shared pooler (Supavisor). El dedicated pooler (PgBouncer) es solo de planes de pago.

### S2. Pausa por inactividad (Free)
- https://supabase.com/docs/guides/platform/free-project-pausing
  - "pauses Free Plan projects that show low activity over a 7-day period to save server resources."
  - Actividad suficiente: "a few user requests to the database each day over the previous week". La página también menciona visitar el proyecto en el Dashboard o hacer llamadas a la API.
  - Avisos: "A warning email roughly one week before the pause takes effect" y "A confirmation email once the project has been paused."
  - Restauración: Dashboard → proyecto → "Resume project". "there is a 1-year window to restore the project on the platform from within Supabase Studio".
- https://supabase.com/pricing: "Free projects are paused after 1 week of inactivity."
- Discrepancia: un changelog de 2024 (https://supabase.com/changelog/27497-paused-free-plan-projects-are-restorable-for-90-days) decía 90 días. La guía vigente dice 1 año.
- **Estado:** CONFIRMADO para los 7 días, los avisos y el botón "Resume project". La ventana de 1 año está CONFIRMADA en la guía vigente, pero contradice el changelog antiguo. La documentación no detalla qué ocurre al vencer la ventana: POR VERIFICAR. El umbral exacto de actividad no está definido ("a few requests"): POR VERIFICAR. Los planes de pago no se pausan.

### S3. Backups, tamaño, egress y conexiones (Free)
- **Backups.** https://supabase.com/pricing indica automatic backups "Not included" para Free. https://supabase.com/docs/guides/platform/backups: "We automatically back up all Pro, Team, and Enterprise Plan projects on a daily basis." También: "We recommend that free tier plan projects regularly export their data using the Supabase CLI `db dump` command." PITR: "Pro, Team and Enterprise Plan projects can enable PITR as an add-on" (requiere al menos compute Small). **Estado:** CONFIRMADO. Free no tiene backups diarios ni PITR. Se necesita un respaldo propio con `supabase db dump` o `pg_dump`.
- **Tamaño de base de datos:** "500 MB database size per project included" (pricing). CONFIRMADO.
- **Egress:** "5 GB egress" (pricing y https://supabase.com/docs/guides/platform/free-plan). CONFIRMADO.
- **Compute y conexiones:** https://supabase.com/docs/guides/platform/compute-and-disk, fila "Nano (free) | 5 | 5 | 60 | 200": 60 conexiones directas y **200 clientes máximos en el pooler**. Nano usa CPU compartida y hasta 0.5 GB de RAM. Pricing: "Shared CPU • 500 MB RAM". CONFIRMADO. La página advierte que los recursos de compute de Free pueden cambiar.
- Otros límites: "Limit of 2 active projects" y una retención de logs de 1 día (pricing). CONFIRMADO.

### S4. Uso comercial en Free
- https://supabase.com/terms (versión sin fecha visible): no hay una restricción explícita de uso no comercial para Free. El uso se limita a "Customer's internal business purposes" (sección 2(a)). Las referencias a "commercial purposes" aparecen solo en la cláusula de arbitraje (13(b)(iii)). La página menciona "Supplemental Terms" que no se revisaron.
- **Estado:** POR VERIFICAR. No se encontró ninguna prohibición de uso comercial en Free en los ToS ni en pricing. A diferencia de Vercel Hobby, el texto de los ToS contempla expresamente el uso para "internal business purposes". Hay que revisar los Supplemental Terms o la AUP antes de afirmarlo.

### S5. Recomendación para entornos serverless
- https://supabase.com/docs/guides/database/connecting-to-postgres: para el shared pooler en transaction mode, "Use it for serverless and edge functions, which open many short-lived connections."
- Configuración recomendada: cliente creado una vez a nivel de módulo, "Set the pool to 1 connection", `prepare: false` y "Set SSL to `require`".
- **Estado:** CONFIRMADO. Para Vercel Functions, usar el puerto 6543 (transaction mode) con postgres.js `{ max: 1, prepare: false, ssl: 'require' }`. Las migraciones de Drizzle, que necesitan una conexión de sesión, deberían ir por session mode (5432 del pooler) o por conexión directa. Esto último es una inferencia de buena práctica: POR VERIFICAR en la documentación de migraciones.

---

## Resumen de riesgos para el plan
1. **Elegibilidad de Vercel Hobby:** la definición oficial de uso comercial incluye "a paid employee or consultant writing the code". Un CRM interno de empresa muy probablemente no es elegible para Hobby. Hace falta una decisión de responsable del proyecto o responsable del producto: Pro, Pro trial o consulta a Vercel Support.
2. **Ignored Build Step `exit 0`:** la documentación sugiere que se ejecuta en cualquier build remoto. No está documentado si bloquea el CLI sin `--prebuilt` ni los deploy hooks. Solo el redeploy del dashboard tiene una casilla documentada para omitirlo. Hay que probar `vercel build` + `vercel deploy --prebuilt` antes de adoptarlo. Además, los pushes cancelados consumen cuota diaria. `git.deploymentEnabled: false` es la alternativa documentada para desactivar los deploys desde Git.
3. **`.env` no excluido por defecto** en subidas por CLI: hace falta un `.vercelignore` explícito.
4. **Supabase Free:** pausa tras 7 días de baja actividad, sin backups automáticos y con 500 MB de base de datos. Hay que planificar `db dump` periódicos y actividad mínima, o aceptar la reanudación manual.
5. **Región:** configurar `cle1` (us-east-2) para coincidir con Supabase. El default `iad1` es otra región AWS.
