# Sprint 001 — Infraestructura de evaluación

**Estado:** APROBADO por responsable del proyecto (2026-10-26), con las precisiones del §5.1. A. Preparar: fusionado (pull request). B. Ejecutar: desplegado en **Render Free** en lugar de Vercel ([evidencias §B](../../testing/sprint-001-evidence.md#b-ejecutar)); cierre de D1 pendiente de P-11.

> Las referencias a Vercel de este plan son históricas: P-10 descartó Vercel Hobby (uso no comercial) y la PoC de Workers Free terminó en NO-GO. Entorno vigente: [render-evaluacion.md](../../operations/render-evaluacion.md).
**Base:** `main` @ `2c73bb4`. **Plan maestro:** [plan-maestro-sprints.md §6](../plan-maestro-sprints.md#6-alcance-detallado-del-sprint-001--infraestructura-de-evaluación).
**Hito asociado:** D1 (fecha objetivo 2026-11-02; puede adelantarse según la política de ejecución anticipada).
**Rama de implementación prevista:** `feature/001-infra-evaluacion`.

## 1. Objetivo

Dejar preparada una primera versión web desplegable en Vercel, conectada a la base de datos de Supabase de evaluación, sin exponer información interna, con los hallazgos F-03 y F-01 corregidos y la portabilidad con Docker Compose verificada en CI.

El sprint se divide en **A. Preparar** (agente, PR) y **B. Ejecutar** (responsable del proyecto, con autorización individual). El sprint se cierra cuando B se completa con evidencia en la URL.

## 2. Alcance y fuera de alcance

**Dentro:** F-03; F-01; opciones de conexión para el pooler; `GET /api/health/db`; exposición mínima de endpoints y página pública; documentación de despliegue, Supabase, variables y rollback; investigación de elegibilidad del plan de Vercel y del método de despliegue manual; Compose y CI.

**Fuera:** autenticación, tablas de negocio y migraciones en Supabase; cambios en la configuración de Vercel o Supabase; despliegues automáticos; F-02, F-06 y F-07 (pendientes de recuperar evidencia; no se describen ni se marcan como resueltos); cambios de tecnología.

## 3. Trazabilidad

| Elemento | IDs |
|---|---|
| Requisitos | PRD-PLA-002, PRD-PLA-003 (base de datos), PRD-RNF-005, PRD-OPE-003, PRD-RST-003 |
| Decisiones | DC-01, DC-02, DC-07 (sin cambios en dependencias de desarrollo), DC-10 |
| Criterios del producto | AC-OPS-01 (parcial: la app responde tras redeploy y reinicio) |
| ADR | ADR-001 (criterios 1 y 4), ADR-002 |
| Recomendaciones `R-*` | Ninguna |
| Pendientes | P-10 (ejecución), P-11 (acceso de responsable del producto) |

## 4. Hechos verificados al planificar

- `scripts/migrate.mjs` comprueba `./drizzle/meta/_journal.json` relativo al directorio de trabajo; desde otro directorio informa «none generated yet» y termina con código 0 (F-03).
- `scripts/compose-smoke.sh` usa `docker compose restart db`: reinicia el mismo contenedor sin recrearlo (F-01).
- `src/db/client.ts` crea postgres.js con `max: 5` y sentencias preparadas activas (valor por defecto).
- `GET /api/health` devuelve `status`, `version` (`APP_VERSION`) y `timestamp`. `next.config.ts` ya fija `poweredByHeader: false`.
- La página `/` menciona «Bootstrap técnico (Sprint 000)».
- P-11: existe una invitación pendiente de aceptar para la cuenta `servicio de origen` con permiso `write` (consulta de solo lectura a la API de GitHub, 2026-10-26). La cuenta todavía no figura como colaboradora.
- `README.md` conserva una frase sobre el cómputo del plazo que no refleja la fecha formal del plan maestro.

## 5. Decisiones del plan (aprobadas según la recomendación)

| ID | Decisión | Recomendación |
|---|---|---|
| D-001-1 | Respuesta pública de `/api/health` | **Solo `{"status":"ok"}`**: se retiran `version` y `timestamp`. La versión desplegada se verifica en el panel de Vercel o en la evidencia del despliegue. |
| D-001-2 | Página `/` | Sustituir el texto interno por un texto neutro («Mini CRM — el sistema de origen. Acceso restringido al equipo.»), sin enlaces a endpoints técnicos. Sin cambios visuales: la identidad visual llega en el Sprint 002. |
| D-001-3 | Indexación de la URL de evaluación | Añadir `robots: noindex, nofollow` en los metadatos y la cabecera `X-Robots-Tag: noindex` en las respuestas. |
| D-001-4 | Prueba con pooler local | Mantener la prueba con pgbouncer en modo transacción (plan maestro), en un perfil de Compose separado y con una imagen de versión fijada. Limitación: Supabase usa su propio pooler (Supavisor); la prueba local reproduce el modo transacción, no el servicio exacto. La verificación definitiva es `/api/health/db` en evaluación (paso B). |
| D-001-5 | Rol de base de datos en Supabase | Documentar como recomendación un rol de aplicación con privilegios mínimos, separado del rol que aplica migraciones. Su creación es una configuración de Supabase que requiere autorización y no se ejecuta en este sprint. Mientras no exista, la conexión de evaluación no tiene tablas de negocio. |

### 5.1 Precisiones incorporadas en la aprobación

1. **Elegibilidad de Vercel Hobby:** se verifican las condiciones vigentes para uso empresarial (tarea 8). Si Hobby no es elegible o no se puede confirmar, la decisión de despliegue se detiene y se presentan alternativas; no se asume que Hobby está autorizado.
2. **PgBouncer frente a Supavisor:** la prueba con PgBouncer local (tarea 6) no sustituye la validación posterior con Supavisor en Supabase (paso B, S001-AC-11).
3. **Timeout de `/api/health/db`:** se comprueba ante **consultas lentas** (conexión establecida que no responde) y **conexiones lentas** (servidor que no completa la conexión), en pruebas unitarias y en el smoke de Compose (`docker compose pause db`). Ningún error expone secretos ni detalles internos, ni en la respuesta ni en el registro del servidor.
4. **F-02, F-06 y F-07** siguen pendientes de recuperar su evidencia: no se describen, no se proponen soluciones y no se cierran.

## 6. Tareas (A. Preparar)

Pasos de 20–60 min con checkpoint en este documento al terminar cada uno. **Auto** = el agente puede completarlo sin intervención; **Revisión** = requiere decisión o revisión de responsable del proyecto.

| # | Tarea | Depende de | Tiempo | Modo |
|---|---|---|---|---|
| 1 | **F-03:** extraer la resolución de la carpeta de migraciones a un módulo (`scripts/lib/migrations.mjs`) que resuelve rutas desde la ubicación del script (`import.meta.url`); `migrate.mjs` termina con código ≠ 0 si el journal no existe (el repositorio siempre lo versiona). Prueba de regresión ejecutándolo desde otro directorio. Ampliar `vitest.config.mts` para incluir `scripts/**/*.test.mjs`. | — | 30–45 min | Auto |
| 2 | **F-01:** en el smoke, sustituir `restart db` por la recreación del contenedor sin borrar el volumen (`docker compose rm -sf db` y `up -d --wait db`), comprobando que el ID del contenedor cambia y el marcador persiste. Añadir al smoke la ejecución de `migrate.mjs` desde un directorio distinto (prueba de F-03 en el contenedor). | 1 | 30–45 min | Auto |
| 3 | **Opciones de conexión:** función pura `getDbOptions(env)` en `src/db/options.ts` que lee `DB_PREPARE` (`true` por defecto; `false` para el pooler en modo transacción), `DB_POOL_MAX` (por defecto 5 en Docker; se documenta un valor bajo para serverless) y `DB_CONNECT_TIMEOUT_S`. Validación estricta de valores; `getDb()` la usa. Pruebas unitarias. | — | 30–45 min | Auto |
| 4 | **`GET /api/health/db`:** `SELECT 1` con timeout total ≤ 2 s; respuestas `200 {"status":"ok"}` o `503 {"status":"unavailable"}`, siempre con `Cache-Control: no-store`; sin `DATABASE_URL` configurada responde 503 igual. En el servidor solo se registra un código de error genérico, sin URL, host ni mensaje del controlador. Pruebas unitarias con base de datos simulada (éxito, error, consulta lenta, conexión lenta, sin URL) que comprueban que el cuerpo y el registro no contienen datos internos (§5.1.3). | 3 | 45–60 min | Auto |
| 5 | **Exposición mínima:** aplicar D-001-1, D-001-2 y D-001-3; pruebas unitarias de forma exacta de `/api/health`; E2E que verifica en `/`, `/api/health` y `/api/health/db`: claves exactas, ausencia de `X-Powered-By`, ausencia de `postgres://`, nombres de variables, rutas de archivos o trazas, `X-Robots-Tag`, y que no se sirven mapas de código fuente de cliente. | 4, decisiones | 45–60 min | Revisión (decisiones) |
| 6 | **Pooler local (D-001-4):** servicio `pgbouncer` en el perfil `pooler` de `compose.yaml` (modo transacción, sin sentencias preparadas), y `scripts/pooler-smoke.sh` que levanta `db` + `pgbouncer` + `app` con `DB_PREPARE=false` y comprueba `/api/health/db` = 200. Caso negativo documentado: con `DB_PREPARE=true` se espera fallo. Paso nuevo en el job `compose-smoke` de CI. | 3, 4 | 45–60 min | Auto |
| 7 | **Smoke de Compose ampliado:** `/api/health/db` = 200 con la base activa; con `db` congelada (`pause`, conexiones y consultas que no responden) y con `db` detenida responde 503 en ≤ 3 s y `/api/health` sigue en 200; tras recrear `db`, vuelve a 200 sin reiniciar la app. | 2, 4 | 30 min | Auto |
| 8 | **Investigación de Vercel (solo documentación oficial, sin acceder al panel):** condiciones vigentes del plan Hobby para uso empresarial (si no es elegible o no se confirma, se detiene la decisión de despliegue y se presentan alternativas, §5.1.1); método de despliegue manual que no active los automáticos (CLI desde un clon limpio en un SHA concreto, deploy hook u otro) y si el Ignored Build Step afecta a cada método; soporte de Node 24; región de funciones frente a Supabase `us-east-2`. Resultado con enlaces y fecha de consulta; lo no confirmado se marca «por verificar». | — | 45–60 min | Auto (resultado a Revisión) |
| 9 | **Investigación de Supabase (solo documentación oficial):** cadena del pooler en modo transacción y límites de conexiones; pausa de proyectos inactivos y respaldos del plan gratuito (impacto en PRD-RNF-005 y ADR-001); cuotas relevantes. | — | 30–45 min | Auto (resultado a Revisión) |
| 10 | **`docs/operations/despliegue-evaluacion.md`:** prerrequisitos; variables por ambiente sin valores (`DATABASE_URL` del pooler, `DB_PREPARE`, `DB_POOL_MAX`, `DB_CONNECT_TIMEOUT_S`); método de despliegue recomendado (desde un clon limpio para no subir archivos locales como `.env`); checklist de autorización; verificación posterior (`/`, `/api/health`, `/api/health/db`, cabeceras); rollback (promover el despliegue anterior o volver a desplegar el SHA previo); aplicación explícita de migraciones (sin migraciones en este sprint); registro de cuotas verificadas (ADR-001, criterio 4); recomendación D-001-5. | 8, 9 | 45–60 min | Revisión |
| 11 | **Documentación relacionada:** `.env.example` (nuevas variables sin valores reales), `docs/operations/local-setup.md`, `docs/operations/README.md`, `README.md` (fechas formales de hitos según el plan maestro, sustituyendo la frase anterior sobre el cómputo del plazo), `docs/testing/sprint-001-evidence.md`. | 1–10 | 30–45 min | Auto |
| 12 | **Verificación completa y PR:** `npm ci`, lint, typecheck, test, `db:check`, build, E2E, `compose-smoke.sh`, `pooler-smoke.sh`; búsqueda de secretos en el diff; PR con plantilla y evidencias. Sin merge ni despliegue. | 1–11 | 30–45 min | Auto |

**Tiempo estimado del agente:** ~7–9 h de trabajo en incrementos (tamaño S–M). Estimación orientativa.

### Orden y dependencias

```
1 ─► 2 ─────────────┐
3 ─► 4 ─► 5         ├─► 7 ─┐
     └──► 6 ────────┘      ├─► 11 ─► 12
8 ─┬─► 10 ─────────────────┘
9 ─┘
```

Las investigaciones 8 y 9 pueden adelantarse en paralelo a las tareas de código.

## 7. B. Ejecutar (responsable del proyecto, con autorización individual)

Solo después del merge autorizado del PR:

1. Revisar el resultado de las tareas 8–9 y decidir el plan de Vercel y el método de despliegue (P-10).
2. Configurar en Vercel las variables del ambiente de evaluación (la cadena del pooler la introduce responsable del proyecto directamente; nunca pasa por el repositorio, prompts ni logs).
3. Ejecutar el despliegue manual autorizado del SHA de `main`, sin retirar el Ignored Build Step.
4. El agente verifica la URL con solicitudes HTTP de solo lectura y registra la evidencia en `docs/testing/sprint-001-evidence.md`; actualiza la tabla de seguimiento del plan maestro.
5. Confirmar que responsable del producto aceptó la invitación al repositorio (P-11).

## 8. Archivos previstos

| Archivo | Cambio |
|---|---|
| `scripts/migrate.mjs` | Rutas desde la ubicación del script; error si falta el journal |
| `scripts/lib/migrations.mjs` | Nuevo: resolución de la carpeta de migraciones |
| `scripts/lib/migrations.test.mjs` | Nuevo: prueba de regresión de F-03 |
| `scripts/compose-smoke.sh` | F-01, F-03 en contenedor, casos de `/api/health/db` |
| `scripts/pooler-smoke.sh` | Nuevo: prueba con pgbouncer |
| `compose.yaml` | Servicio `pgbouncer` en perfil `pooler`; variables `DB_*` |
| `src/db/options.ts`, `src/db/options.test.ts` | Nuevos: opciones de conexión |
| `src/db/client.ts` | Usa `getDbOptions` |
| `src/app/api/health/db/route.ts`, `route.test.ts` | Nuevos |
| `src/app/api/health/route.ts`, `route.test.ts` | Respuesta mínima (D-001-1) |
| `src/app/page.tsx`, `src/app/layout.tsx` | Texto neutro y `noindex` (D-001-2, D-001-3) |
| `next.config.ts` | Cabecera `X-Robots-Tag` (D-001-3) |
| `e2e/home.spec.ts`, `e2e/exposure.spec.ts` | E2E actualizado y nuevo de exposición |
| `vitest.config.mts` | Incluir pruebas de `scripts/` |
| `.github/workflows/ci.yml` | Paso `pooler-smoke` |
| `.env.example` | Variables `DB_*` sin valores reales |
| `docs/operations/despliegue-evaluacion.md` | Nuevo |
| `docs/operations/local-setup.md`, `docs/operations/README.md`, `README.md` | Actualizados |
| `docs/testing/sprint-001-evidence.md` | Nuevo |
| `docs/planning/sprints/sprint-001.md`, `docs/planning/plan-maestro-sprints.md` | Checkpoints y seguimiento |

Sin migraciones ni cambios de esquema.

## 9. Criterios de aceptación del sprint

| ID | Criterio | Verificación |
|---|---|---|
| S001-AC-01 | `migrate.mjs` ejecutado desde un directorio distinto de la raíz aplica (o confirma) las migraciones correctamente; si el journal no existe, termina con código ≠ 0 y nunca informa éxito. | Unitaria + smoke en contenedor |
| S001-AC-02 | La prueba de persistencia recrea el contenedor de PostgreSQL (ID distinto) sin borrar el volumen y el marcador persiste. | `compose-smoke.sh` en CI |
| S001-AC-03 | Con `DB_PREPARE=false`, la aplicación consulta la base a través de pgbouncer en modo transacción y `/api/health/db` responde 200. No sustituye la validación con Supavisor (S001-AC-11). | `pooler-smoke.sh` en CI |
| S001-AC-04 | `/api/health/db` responde `200 {"status":"ok"}` con base disponible y `503 {"status":"unavailable"}` con base caída, sin URL, consulta lenta o conexión lenta, en ≤ 3 s; el cuerpo solo contiene `status` y el registro del servidor no contiene URL, host, credenciales ni mensajes del controlador. | Unitarias + smoke |
| S001-AC-05 | `/`, `/api/health` y `/api/health/db` no exponen credenciales, cadenas de conexión, hosts, nombres de variables, rutas internas, trazas ni datos de negocio; no envían `X-Powered-By`; envían `noindex`; no se sirven mapas de código de cliente. | E2E de exposición + verificación en la URL (B) |
| S001-AC-06 | `/api/health` sigue respondiendo 200 con la base caída (liveness independiente). | Smoke |
| S001-AC-07 | Lint, typecheck, unitarias, `db:check`, build, E2E, `compose-smoke` y `pooler-smoke` pasan en CI. | Run de CI enlazado |
| S001-AC-08 | `despliegue-evaluacion.md` permite a un tercero desplegar, verificar y revertir sin intervención del desarrollador; incluye variables sin valores, método manual sin despliegues automáticos y cuotas verificadas con fuente y fecha. | Revisión documental |
| S001-AC-09 | La investigación de elegibilidad y del método de despliegue cita fuentes oficiales con fecha y separa lo confirmado de lo pendiente. | Revisión documental |
| S001-AC-10 | No hay secretos, cadenas de conexión reales ni datos personales en el diff. | Búsqueda de patrones + revisión |
| S001-AC-11 (B) | Tras el despliegue autorizado, responsable del producto puede abrir la URL; `/api/health` y `/api/health/db` responden 200 contra Supabase de evaluación; la app sigue respondiendo tras un nuevo despliegue (AC-OPS-01 parcial). | Evidencia en la URL |
| S001-AC-12 (B) | responsable del producto tiene acceso efectivo al repositorio (PRD-PLA-002). | API de GitHub, solo lectura |

## 10. Estrategia de pruebas

| Nivel | Qué cubre | Dónde |
|---|---|---|
| Unitarias (Vitest) | `getDbOptions`, resolución de migraciones, `/api/health` y `/api/health/db` (éxito, error, timeout, sin URL, forma exacta, ausencia de datos internos) | Local y CI |
| Integración (Compose) | Migraciones desde otro directorio, persistencia con contenedor recreado, `/api/health/db` con base activa y caída, recuperación sin reiniciar la app | `compose-smoke.sh`, CI |
| Integración (pooler) | Conexión en modo transacción con `DB_PREPARE=false` | `pooler-smoke.sh`, CI |
| E2E (Playwright) | Página inicial, endpoints de salud, cabeceras y exposición | Local y CI |
| Demostración (D) | URL desplegada contra Supabase de evaluación | Paso B, tras autorización |

Datos: ninguno de negocio. Las credenciales de Compose y pgbouncer son valores locales de prueba. La evaluación usa variables configuradas por responsable del proyecto fuera del repositorio.

## 11. Riesgos y bloqueos

| Riesgo o bloqueo | Impacto | Mitigación |
|---|---|---|
| **P-10: el plan Hobby podría no admitir el uso empresarial previsto** | Bloquea la ejecución (B) y el D1 | Tarea 8 temprana; alternativas documentadas (plan de pago o despliegue Docker en servidor, DC-01) para decisión de responsable del proyecto |
| El Ignored Build Step podría afectar también al método manual elegido | Bloquea B | Tarea 8 documenta el comportamiento; si no se confirma, se prueba en la ejecución autorizada sin retirar el Ignored Build Step |
| Pausa de proyectos gratuitos de Supabase por inactividad (por verificar) | La app dejaría de funcionar sin intervención (PRD-RNF-005) | Tarea 9; decisión de plan o medida operativa autorizada |
| Diferencias entre pgbouncer local y el pooler de Supabase | Falso positivo en CI | Verificación definitiva en evaluación (B); `DB_PREPARE` configurable |
| Conexiones agotadas en serverless | Errores 503 intermitentes | `DB_POOL_MAX` bajo documentado; verificación de límites en tarea 9 |
| Subir archivos locales (por ejemplo `.env`) al desplegar por CLI | Exposición de secretos | Despliegue desde un clon limpio en un SHA concreto |
| P-11: invitación de responsable del producto aún pendiente | D1 incompleto | Recordatorio a responsable del producto por responsable del proyecto; verificación en B |
| Imagen de pgbouncer y tiempo adicional de CI | Coste de CI y mantenimiento | Imagen con versión fijada; perfil separado; un solo job |
| F-02, F-06, F-07 sin evidencia | Riesgo residual desconocido | Se mantienen pendientes en el registro; no bloquean |

**Bloqueos para A:** decisiones D-001-1 a D-001-5. **Bloqueos para B:** P-10 y merge autorizado.

## 12. Rollback

- Código: revertir el merge del PR; no hay migraciones ni cambios de esquema.
- Despliegue: promover el despliegue anterior o volver a desplegar el SHA previo según `despliegue-evaluacion.md`.
- Configuración: las variables de Vercel se retiran o restauran manualmente por responsable del proyecto.

## 13. Evidencia esperada

PR y SHA; runs de CI; salidas sanitizadas de `compose-smoke` y `pooler-smoke`; resultados de pruebas; informe de investigación con fuentes; tras B: URL, respuestas de `/api/health` y `/api/health/db`, cabeceras observadas y confirmación del acceso de responsable del producto. Todo en `docs/testing/sprint-001-evidence.md`.

## 14. Supervisión estimada (responsable del proyecto)

| Actividad | Tiempo |
|---|---|
| Revisión y aprobación de este plan y decisiones D-001-* | 20–30 min |
| Revisión de las investigaciones de Vercel y Supabase (P-10) | 15–20 min |
| Revisión del PR y validación local opcional | 30–45 min |
| Ejecución B: variables, despliegue manual y verificación | 45–60 min |
| **Total** | **~2–2.5 h** (orientativo) |

## 15. Autorizaciones posteriores requeridas

1. Aprobación de este plan y de D-001-1 a D-001-5 (antes de `/implement-sprint 001`).
2. Merge del PR de implementación.
3. Decisión del plan de Vercel y del método de despliegue (P-10).
4. Configuración de variables de entorno en Vercel.
5. Ejecución del primer despliegue (y de cada despliegue posterior).
6. Cualquier cambio en Supabase (por ejemplo, el rol D-001-5) o en la configuración de Vercel (región, Ignored Build Step).

## 16. Checkpoints

| Fecha | Paso | Estado | Notas |
|---|---|---|---|
| 2026-10-26 | Plan | Aprobado | D-001-1 a D-001-5 según recomendación; precisiones §5.1 |
| 2026-10-26 | Tareas 1, 3, 4, 5 | Hecho | F-03 con prueba de regresión (falla con el código anterior); `getDbOptions`; `/api/health/db` con límite de 2 s; exposición mínima y E2E. Unitarias 26/26, E2E 7/7 |
| 2026-10-26 | Tareas 2, 6, 7 | Hecho | Smoke con contenedor recreado, migraciones desde `/tmp`, base congelada y eliminada; perfil `pooler` con pgbouncer `v1.25.2-p0`; paso en CI. El smoke detectó que `run migrate` reutilizaba una imagen antigua: se añade `--build` |
| 2026-10-26 | Tareas 8, 9 | Hecho, a revisión | Hobby restringido a uso no comercial: decisión de despliegue detenida (§5.1.1), alternativas en `despliegue-evaluacion.md` §1. Ignored Build Step frente a `--prebuilt`: por verificar |
| 2026-10-26 | Tareas 10, 11 | Hecho, a revisión | `despliegue-evaluacion.md`, investigación, `.vercelignore` (decisión menor: segunda barrera contra subir `.env` por CLI), `.env.example`, `local-setup.md`, README con fechas formales, evidencias |
| 2026-10-26 | Tarea 12 | PR abierto | Sin merge ni despliegue. Siguiente paso: `/review-sprint 001` |
| 2026-11-01 | B | Desplegado en Render | pull request fusionado; URL de Render con `/api/health` y `/api/health/db` en 200; P-11 (invitación de responsable del producto) pendiente |
