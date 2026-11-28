# Investigación: hosting gratuito para la siguiente PoC (tras el NO-GO de Workers Free)

> **HISTÓRICO — decisión tomada.** Se eligió Render Free; ver [render-evaluacion.md](render-evaluacion.md).

Fecha de consulta: 2026-10-31. Solo documentación pública y foros; no se abrió ninguna cuenta ni panel, ni se desplegó nada. Etiquetas: **[V]** confirmado en documentación oficial, **[I]** inferencia, **[PV]** por verificar (fuentes no oficiales, contradictorias o ausentes).

## 1. Restricciones de la decisión (responsable del proyecto, 2026-10-31)

- Presupuesto de infraestructura: **0 MXN**. Nada que active facturación (Workers Paid descartado).
- Se conservan Supabase (PostgreSQL y Auth) como servicios de evaluación: proyecto `supabase-project-placeholder`, `us-east-2`.
- Prioridades: Next.js 16 con Node.js sin reescritura, despliegue desde GitHub, mínima complejidad operativa.
- Máximo tres alternativas de hosting más la opción de Docker en infraestructura existente (sin suponer que exista un servidor).
- Vercel Hobby no se vuelve a evaluar: su uso es solo «non-commercial personal», e incluye expresamente el código escrito por un empleado o consultor pagado ([investigación del 2026-10-26](investigacion-hosting-evaluacion.md#v1-uso-comercial-en-hobby)).

## 2. Lo que el proyecto ya tiene y condiciona la elección

- **Imagen Docker** (`Dockerfile`, Node 24, `output: standalone`, `node server.js`, healthcheck `/api/health`), validada el 2026-10-31: `auth-e2e.sh docker` 19/19, `compose-smoke` y `pooler-smoke` PASS, `poc-verify-real.sh` 12/12 ([registro](poc-cloudflare-workers.md#fase-6--docker-equivalente-despliegue-alternativo-base-local)).
- **PostgreSQL de Supabase:** la conexión directa es solo IPv6 en Free; desde plataformas con salida IPv4 se usa el pooler compartido (Supavisor): **sesión 5432** para un proceso Node persistente, **transacción 6543** con `DB_PREPARE=false` para serverless ([S1](investigacion-hosting-evaluacion.md#s1-cadenas-de-conexión-pooler-y-prepared-statements)). Ambos modos ya están probados (Hyperdrive usa la sesión 5432 como `crm_poc_app`; `pooler-smoke` prueba el modo transacción).
- **Correo:** lo envía Supabase Auth, no la app; un bloqueo de puertos SMTP en el hosting no afecta [I].

## 3. Alternativas

### A. Render — Free web service con la imagen Docker actual

| Aspecto | Hallazgo |
|---|---|
| Ejecución | Proceso Node persistente en contenedor: la misma imagen que la PoC Docker, sin adaptador [I] |
| Despliegue | Servicio conectado a GitHub con build desde `Dockerfile` [PV: la documentación no dice explícitamente que el tipo Free admita Docker; se valida en el paso 1]. Builds en máquina de 2 CPU / 8 GB, 500 min/mes en Hobby, límite de 120 min por build [V]; sin método de pago, al agotarlos se detienen las builds del mes [V] |
| Límites gratuitos | 750 horas de instancia por workspace y mes; un servicio encendido todo el mes usa ≈ 744 h [V]. Ancho de banda de salida en Hobby: 5 GB/mes [V]; sin método de pago, al agotarlo se detienen los servicios hasta el mes siguiente [V]. Instancia: 512 MB y 0,1 CPU según el panel y la comunidad [PV] |
| Suspensión por inactividad | **Se apaga tras 15 min sin tráfico HTTP entrante; reanudar tarda «about one minute»** [V]. Puede reiniciarse en cualquier momento [V]. Suspensión si el tráfico es «uncommonly high» [V] |
| Uso comercial | Sin prohibición explícita; la documentación pide «Do not use them for production applications» [V]. La evaluación interna no es producción [I] |
| Disponibilidad | Sin SLA en Free [I] |
| PostgreSQL | Salida a Internet sin restricción salvo los puertos 25, 465 y 587 [V]: el pooler de sesión 5432 o el de transacción 6543 son alcanzables [I]; salida IPv4 → pooler, no conexión directa [I] |
| Tarjeta | Posible verificación antifraude según la comunidad [PV] |

### B. Netlify — Free (créditos) con su adaptador de Next.js

| Aspecto | Hallazgo |
|---|---|
| Ejecución | Adaptador oficial basado en OpenNext (`@netlify/plugin-nextjs`): SSR, rutas y Server Actions en funciones serverless de Node; el middleware en Edge Functions [V]. Next.js ≥ 13.5 soportado, sin mención explícita de Next 16 [V/PV]. Limitaciones del middleware de Node: sin `fs` ni addons nativos [V]. Impacto en `proxy.ts` de Next 16: **[PV]** |
| Despliegue | Desde GitHub [V] |
| Límites gratuitos | 300 créditos/mes con límite estricto, sin recarga (no hay cargos) [V]. Costos: despliegue de producción 15; 1 GB-hora de funciones 10; 10 000 peticiones 2; 1 GB de transferencia 20 [V]. Deploy previews y branch deploys no consumen [V]. **Solo caben unos 20 despliegues de producción al mes si no hay más consumo** [I] |
| Suspensión | No se duerme por inactividad (serverless) [I]. Al agotar créditos: la página oficial no lo aclara; guías de terceros dicen que el sitio se pausa hasta el siguiente ciclo y el aviso actual del panel dice que los sitios siguen activos pero se bloquean los despliegues de producción; hay informes de bloqueos que no se liberan al renovar créditos [PV] |
| Uso comercial | Permitido en Free según el anuncio oficial del plan y una respuesta del personal de Netlify [V, blog oficial] |
| PostgreSQL | Serverless: pooler de transacción 6543 con `DB_PREPARE=false`; región de funciones frente a `us-east-2` [PV] |

### C. Koyeb — Free Instance

| Aspecto | Hallazgo |
|---|---|
| Ejecución | Contenedor Docker o build desde GitHub [V: «Deploy on GitHub push», «Build from Docker»] |
| Límites | Una instancia gratuita por organización: 512 MB, **0,1 vCPU**, 2 GB SSD; solo Fráncfort o Washington D. C. [V] |
| Suspensión | Escala a cero tras 1 hora sin tráfico [V]; tiempo de arranque no documentado |
| Disponibilidad del plan | **Dudosa:** la página de precios no muestra cómputo gratuito; la FAQ exige tarjeta antifraude; tras la compra por Mistral AI (feb. 2026) hay informes de que ya no se aceptan altas gratuitas [PV] |
| Uso comercial | No documentado [PV] |

### D. Docker en infraestructura existente (si la hubiera)

- **Ventaja:** es el despliegue alternativo ya validado (ADR-001). Sin límites de plataforma, sin apagado por inactividad y con costo marginal cero si el servidor ya existe y está pagado [I].
- **Requisitos:** un host Linux con Docker siempre encendido (≥ 1 GB de RAM recomendable para Next.js [I]), HTTPS (proxy inverso con certificado o túnel) y salida IPv4 hacia el pooler de Supabase.
- **Bloqueos:** **no consta que exista tal servidor**. Si es infraestructura del sistema de origen, usarla toca sistemas de la empresa y requiere autorización de responsable del producto; el despliegue desde GitHub exigiría un runner o un *pull* programado, con más operación que A o B.

## 4. Comparación con la carga prevista (5 usuarios internos, ~33 000 peticiones/mes, supuesto del [dictamen A-19](poc-a19-cpu-workers.md#5-free-frente-a-paid-para-la-carga-del-mini-crm))

| Criterio | A. Render Free | B. Netlify Free | C. Koyeb Free | D. Docker propio |
|---|---|---|---|---|
| Node.js sin reescritura | **Sí, la misma imagen** | Sí, con adaptador OpenNext distinto | Sí, la misma imagen | **Sí, la misma imagen** |
| Despliegue desde GitHub | Sí | Sí | Sí | Requiere montaje |
| Complejidad operativa | **Baja** | Baja, con vigilancia de créditos | Baja | Alta |
| Límite crítico | Apagado a los 15 min (≈ 1 min de reanudación) | ~20 despliegues de producción/mes | 0,1 vCPU; disponibilidad del plan | Que exista el servidor |
| Uso comercial | No prohibido; «no production» | Permitido | No documentado | Propio |
| 0 MXN garantizado | Sí, sin método de pago (se suspende en vez de cobrar) [I] | Sí, límite estricto [V] | Tarjeta en garantía [PV] | Depende del servidor |
| Conexión a Supabase | Pooler de sesión 5432 (como Hyperdrive) | Pooler de transacción 6543 | Pooler de sesión 5432 | Pooler de sesión 5432 |

## 5. Recomendación para la siguiente PoC: **A. Render Free con la imagen Docker actual**

Aceptada por responsable del proyecto el 2026-10-31. Prevalidación: [poc-render-prevalidacion.md](poc-render-prevalidacion.md).

**Motivo.** Es la única opción gratuita que ejecuta exactamente el artefacto ya validado (19/19 E2E en Docker): no añade adaptador, ni runtime serverless, ni un modo de base de datos nuevo. Además, una sola imagen cubre el hosting de evaluación y la portabilidad de ADR-001. Netlify queda como alternativa si el apagado por inactividad resulta inaceptable.

**Riesgos.**
1. **Apagado por inactividad:** la primera petición tras 15 min tarda unos 60 s. Afecta a la demo de responsable del producto y a los webhooks de n8n/Crisp (tiempos de espera y reintentos de n8n: [PV]). Mantenerlo despierto con *pings* externos no consta como prohibido, pero tampoco como permitido [PV]; no se adopta sin revisar los términos.
2. **0,1 CPU y 512 MB [PV]:** el SSR puede ser lento y la memoria justa para Next.js. Se mide en la PoC.
3. **Plan sin garantías:** «no production», sin SLA y con posibles reinicios o cambios de condiciones. Ya hubo un recorte de ancho de banda a 5 GB.
4. **Soporte de Docker en Free [PV]:** si no se admite, el paso 1 falla de inmediato y se pasa a Netlify.
5. **Supabase Free se pausa tras 7 días de baja actividad** (común a todas las opciones).

**Pasos mínimos de validación** (cada uno requiere autorización expresa; no tocan la base salvo lecturas):
1. Crear una cuenta en Render sin método de pago; comprobar que el tipo Free admite un *web service* desde `Dockerfile` conectado al repositorio de GitHub y que no se exige tarjeta. Si alguna falla: NO-GO y evaluar B.
2. Configurar las variables sin secretos en el repositorio (`DATABASE_URL` del pooler de sesión como `crm_poc_app`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `APP_URL` = URL `onrender.com`). Añadir `…/auth/confirm` de Render a las *Redirect URLs* de Supabase Auth (cambio de configuración que requiere autorización).
3. Despliegue desde la rama de la PoC, con `scripts/poc-verify-real.sh https://<servicio>.onrender.com` → 12/12.
4. Prueba manual: login con la cuenta existente → `/app` → logout, y contraseña incorrecta rechazada (sin altas ni cambios en la allowlist). Después, A-17 por MCP de solo lectura: `auth_users = 1`.
5. Medir el arranque tras 15 min sin tráfico (tiempo hasta el 200 de `/login`), la latencia en caliente y la memoria del panel.
6. Criterio GO: los pasos 1–4 en verde, arranque en frío ≤ 90 s sin errores y memoria estable por debajo de 512 MB. Registrar en `docs/operations/` y en ADR-001 (este último, con aprobación).

## 6. Fuentes

- Render: [Free instances](https://render.com/docs/free), [Outbound bandwidth](https://render.com/docs/outbound-bandwidth), [Build pipeline](https://render.com/docs/build-pipeline), [Deploying an image](https://render.com/docs/deploying-an-image); especificaciones de la instancia: [comunidad de Render](https://community.render.com/t/render-free-services/17619) [PV].
- Netlify: [Precios](https://www.netlify.com/pricing/), [Planes de créditos](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/), [Next.js en Netlify](https://docs.netlify.com/build/frameworks/framework-setup-guides/nextjs/overview/), [Anuncio del plan Free](https://www.netlify.com/blog/introducing-netlify-free-plan), [Foro: uso comercial](https://answers.netlify.com/t/can-we-use-netlify-free-plan-for-commercial-purposes/41545), [Foro: créditos agotados](https://answers.netlify.com/t/free-plan-renewed-to-300-300-credits-but-team-site-remains-paused/170585) [PV].
- Koyeb: [Instances](https://www.koyeb.com/docs/reference/instances), [Precios](https://www.koyeb.com/pricing), [FAQ de precios](https://www.koyeb.com/docs/faqs/pricing).
- Vercel y Supabase: [investigación del 2026-10-26](investigacion-hosting-evaluacion.md).
