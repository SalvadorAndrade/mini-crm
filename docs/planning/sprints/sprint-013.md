# Sprint 013 — Demo final y portabilidad

**Estado:** **completado, pendiente de la revisión de responsable del proyecto (2026-11-12).** T-1 y el ensayo T-7 registrados en la
[hoja de validación](../../testing/sprint-013-validacion.md); faltan la demo con responsable del producto (D15) y lo indicado en §10.
**Alcance:** aprobado por responsable del proyecto el 2026-11-10 (decisiones D-1 a D-7, §4). Implementación por fases en PR
pequeños; los PR de implementación se fusionan solo tras la revisión de responsable del proyecto. Seguimiento del tiempo real en §5.
**Actualización 2026-11-11 (D-8, §4):**
- Se mantiene Supabase Auth y se pospone el Auth autoalojado (T-3).
- La portabilidad que cubre este sprint es la del CRM sin la autenticación. La limitación queda documentada.
- T-6 se ejecutó en dos VM limpias ([evidencia](../../testing/sprint-013-evidence.md)).
**Base:** `main` @ `2598120`. En evaluación está `live` `362739d`; entre ambos solo cambia documentación.
**Hito:** D15, 2026-11-23: CRM completo, indicadores funcionando y demo de principio a fin en la URL (PRD-PLA-006).
**Restricciones de este sprint:**
- Sin funcionalidades nuevas ni migraciones de esquema.
- Sin operaciones en Supabase alojado salvo lecturas.
- Sin cambios en workflow de signup de origen/17 ni en el alcance del 014.
- Solo datos sintéticos.

## 1. Objetivo y alcance

**Objetivo:** que responsable del producto recorra la demo en la URL desplegada y que un tercero instale el CRM en un servidor ajeno a Render
y a Supabase siguiendo el README, con respaldo y restauración comprobados.

| Bloque | Incluye | Trazabilidad |
|---|---|---|
| A. Demo | Guion reproducible de 10 pasos (§9), datos sintéticos y ensayo completo en la URL | PRD-DEM-001–007, AC-DSH-02, AC-OPS-03/04 |
| B. Validaciones | Lista única de comprobaciones con sesión pendientes de 009, 011 y 012 (§7.2), sin repetir lo aprobado | Evidencias 009, 011, 012 |
| C. Portabilidad | Compose autosuficiente (PostgreSQL y Auth propios); respaldo y restauración; reinicio; rollback; prueba en un servidor limpio | DC-01, ADR-001 (criterios 2–3), P-18, AC-OPS-01/02 |
| D. Seguridad y operación | Secretos, rol de aplicación con mínimo privilegio, puertos, volúmenes, migraciones, riesgos de datos, límites de Render/Supabase Free y recursos de un VPS | ADR-001, modelo de datos §7–9 |
| README | Reescritura: arranque, variables, modelo de datos, decisiones y operación | PRD-RNF-002, AC-OPS-02 |

**Fuera de alcance:**
- Conexión de workflow de signup de origen/17 (Sprint 014).
- Funcionalidades nuevas del backlog del 011 («próximas», «sin contacto en 7 días»…).
- Cambio de rol desde la interfaz.
- Producción, monitoreo externo y alta disponibilidad.
- Limpieza del entorno de evaluación (P-20).

## 2. Diagnóstico de partida (verificado el 2026-11-10)

| Tema | Implementado | Comprobado | Pendiente |
|---|---|---|---|
| Imagen Docker | `Dockerfile` multi-etapa (`runtime`, `migrate`), usuario `node`, `HEALTHCHECK` | Se construye en CI; corre en Render | — |
| `compose.yaml` | `db` (PostgreSQL 17, volumen `db-data`, sin puerto publicado), `app`, `migrate` (perfil `tools`), `pgbouncer` (pruebas) | `compose-smoke.sh` en CI: build, salud, migraciones, base congelada o recreada, persistencia | **Sin servicio de Auth:** `SUPABASE_URL` debe apuntar a un Supabase externo. Sin `restart:`. La app conecta como **superusuario** `crm`. Publica `3000` en todas las interfaces |
| Auth portable (P-18) | GoTrue solo vía `supabase start` (CLI) en E2E local/CI | `auth-e2e.sh docker`: app en Docker contra el stack local de la CLI | **No demostrado** en Compose (diferido desde el 002; `poc-cloudflare-workers.md` A-21 fase 2) |
| Migraciones | `scripts/migrate.mjs` (Drizzle, transacción, registro en `drizzle.__drizzle_migrations`) | Desde cero en CI y en Compose; 7 aplicadas en Supabase | Ninguna nueva en el 013 |
| Hook de allowlist | `crm_before_user_created` en `docs/operations/sql/poc-auth-hook.sql`, fuera de Drizzle | Supabase alojado y local | Aplicarlo en Compose con GoTrue propio |
| Respaldo y restauración | Solo procedimiento descrito (modelo de datos §7, autonomía §4) | **Nunca ejecutado** | Scripts y prueba (ADR-001 criterio 3) |
| Datos de demo | `seed-demo.mjs`/`purge-demo.mjs` (solo loopback, conjunto de seguimientos del 004) | Pruebas de integración | En la URL los datos se crean por la interfaz y los simuladores (§9.1) |
| README | Desactualizado: dice que el pipeline y los seguimientos no están implementados | — | Reescribir (PRD-RNF-002) |
| Evaluación | Render Free + Supabase Free; 9 oportunidades abiertas, 2 usuarios activos | Health 200 hoy | responsable del producto sin registro completado (P-17) |

**Conclusión:** la base de datos y el código ya son portables y están probados en Compose. Lo que impide declarar la
portabilidad es la **autenticación** (sin GoTrue propio, Compose necesita un Supabase externo) y la **recuperación** (no
existe un respaldo ni una restauración ejecutados). Un Compose que arranca contra el PostgreSQL de Supabase alojado
**no** cuenta como portabilidad.

### 2.1 Contradicciones y huecos detectados

| # | Hallazgo | Recomendación |
|---|---|---|
| H-1 | ADR-001 dice «Solo se usa su PostgreSQL» de Supabase; DC-05 rev. 2 adoptó Supabase Auth (el modelo de datos sí lo recoge como excepción con P-18) | Actualizar ADR-001 al cerrar P-18 (T-9) |
| H-2 | El plan maestro estima el 013 en 3–4,5 h, pero no incluía P-18 ni los scripts de respaldo, que no existen | Reestimar a 12–16,5 h (§5); no recortar portabilidad ni restauración (plan maestro §1) |
| H-3 | El README contradice el estado real (pipeline y seguimientos «no implementados») | Reescritura en T-8 |
| H-4 | En Compose la app usa el superusuario: puede desactivar los disparadores de inmutabilidad de `activities`, que en evaluación protege `crm_poc_app` | Rol de aplicación con mínimo privilegio en Compose (T-2) |
| H-5 | Sin `restart:`, la app no vuelve tras reiniciar el servidor (PRD-RNF-005, AC-OPS-01) | `restart: unless-stopped` (T-2) |
| H-6 | **responsable del producto no puede completar su registro:** el SMTP por defecto de Supabase solo entrega a miembros del equipo del proyecto y 2 correos por hora (P-17). El checkpoint supone que responsable del producto lo completará | D-3: riesgo de acceso para la demo, no bloqueo de implementación (§12) |
| H-7 | Los simuladores usan una cuenta fija (`syn-n8n-0001`), ya registrada: en la demo el signup solo daría `duplicate` | Decisión D-5 |
| H-8 | El plan maestro §3.6 y la fila del 010 hablan de «n8n local», sustituido por ADR-005 | Corregir el texto del plan maestro en T-8 (solo documentación) |

## 3. Tareas

| ID | Tarea | Responsable | Horas |
|---|---|---|---|
| T-1 | **Checklist de validación con sesión** (§7.2) y registro de resultados en las evidencias de 009, 011 y 012 | responsable del proyecto ejecuta; agente prepara y registra | 0,5 + 1 de responsable del proyecto |
| T-2 | **Compose endurecido.** Ver el detalle bajo la tabla | Agente | 1,5–2 |
| T-3 | **Auth autoalojado (P-18). Pospuesto por D-8 (2026-11-11).** Ver el detalle bajo la tabla | — | 0 en el 013 (3–4 al retomarlo) |
| T-4 | **Respaldo y restauración.** Ver el detalle bajo la tabla | Agente | 1,5–2 |
| T-5 | **Migraciones y rollback de versión.** Ver el detalle bajo la tabla | Agente | 0,5 |
| T-6 | **Prueba en servidor limpio (D-2).** Ver el detalle bajo la tabla. **Hecha el 2026-11-11** por el agente en dos VM Lima, sin el login (D-8) | Agente | 1,5–2,5 |
| T-7 | **Demo.** Ver el detalle bajo la tabla | Agente prepara; responsable del proyecto ejecuta en la URL | 1,5–2 |
| T-8 | **README y documentación de operación.** Ver el detalle bajo la tabla | Agente | 1–1,5 |
| T-9 | **Cierre:** ADR-001 (H-1), evidencia `sprint-013-evidence.md`, checkpoint y registro de P-18 | Agente | 0,5 |

**Detalle de las tareas**

- **T-2 — Compose endurecido**
  - `restart: unless-stopped` en `db` y `app`.
  - `app` publicado solo en `127.0.0.1` (configurable).
  - Rol de aplicación con mínimo privilegio, con los grants portables de `test/app-test-role.ts` sin los roles de la Data API de Supabase, creado por un script de inicialización.
  - Propietario de las tablas separado, usado por `migrate`.
  - `.env.example` completo.
  - Sin cambios de esquema.
- **T-3 — Auth autoalojado (P-18)**
  - En `compose.yaml`:
    - **GoTrue** (`supabase/auth`, versión fijada, la misma familia que usa la CLI) sobre el mismo PostgreSQL, en el esquema `auth`.
    - **Caddy** como único punto de entrada: TLS y `/auth/v1/*` → GoTrue, el resto → `app`.
    - **Mailpit** para pruebas, y SMTP externo por variables para un servidor real.
  - Hook `crm_before_user_created` aplicado al inicializar.
  - Clave pública firmada con el secreto JWT del servidor.
  - E2E de registro, login, revocación y allowlist contra este Compose (reutilizando `auth-e2e.sh` con un modo nuevo).
- **T-4 — Respaldo y restauración**
  - `scripts/backup.sh`:
    - `pg_dump -Fc` de la base completa, incluido `auth`, vía `docker compose exec`.
    - Comprobaciones: código de salida, SHA-256 y `pg_restore --list` (solo el índice; no es una restauración: la evidencia es restaurar en otra instancia y comparar huellas).
    - Archivo con permisos `600`, fuera del repositorio.
  - `scripts/restore.sh`: **solo hacia un proyecto Compose nuevo y vacío**; se niega a restaurar sobre una base con datos.
  - Comprobación posterior:
    - conteos y huella por tabla, reutilizando `sprint-004-row-digest.sql`;
    - disparadores activos;
    - login con una cuenta restaurada.
  - Ida y vuelta añadida a `compose-smoke.sh` (CI).
- **T-5 — Migraciones y rollback de versión**
  - Procedimiento de actualización: respaldo → `migrate` → `app` nueva (imagen etiquetada con `APP_VERSION`).
  - Rollback: volver a la etiqueta anterior. El esquema se corrige hacia adelante, y la restauración solo se usa con autorización (modelo de datos §7).
  - Ensayado en T-6.
- **T-6 — Prueba en servidor limpio (D-2)**
  - Clonar `main`, crear el `.env` desde `.env.example`, `up`, `migrate` y allowlist.
  - Registro y login reales (Mailpit o SMTP).
  - Flujo crítico: contacto → oportunidad → seguimiento → webhook sintético de signup y compra con `commerce-webhook-check.mjs` contra el servidor.
  - `docker compose restart`, `down`/`up` sin `-v` y **reinicio del servidor**.
  - Respaldo → restauración en una segunda instancia → verificación.
  - Rollback de versión.
- **T-7 — Demo**
  - Guion (§9) y preparación de datos en la URL (§9.1).
  - Ensayo completo cronometrado.
  - Hoja de contingencias: arranque en frío, simulador, Crisp.
  - **Simuladores parametrizados (D-5):**
    - La cuenta sintética deja de ser una constante: ambos simuladores la derivan de la **fecha de ejecución** (`syn-n8n-<AAAAMMDD>`, correo `@example.test`). El signup y la compra del mismo día comparten contacto, y un ensayo y la demo en días distintos parten de una cuenta nueva sin tocar el JSON.
    - Un campo opcional `account_suffix` en «Datos sintéticos» permite repetir en el mismo día; vacío por defecto.
    - Cambio en `src/simuladores/`, pruebas y JSON regenerados.
    - responsable del proyecto los reimporta una vez (son workflows de prueba, no productivos).
- **T-8 — README y documentación de operación**
  - README nuevo: propósito, estado real, arquitectura, arranque local y en servidor, variables, modelo de datos, decisiones clave, operación (respaldo, restauración, actualización, rollback) y límites.
  - Runbook `docs/operations/servidor-docker.md`.
  - Correcciones H-8.

## 4. Decisiones (aprobadas por responsable del proyecto el 2026-11-10)

| ID | Decisión aprobada |
|---|---|
| D-1 | **GoTrue autoalojado en Compose**, condicionado a una prueba inicial de compatibilidad (esquema `auth`, JWT, registro, login y allowlist). Si aparecen incompatibilidades importantes, se detiene esa parte y se informa antes de ampliar la arquitectura |
| D-2 | **VM Linux limpia**; no se contrata VPS |
| D-3 | El registro de responsable del producto y el SMTP (P-17) quedan pendientes y **no bloquean** la implementación del 013. No se modifica Supabase Auth ni se agregan usuarios. Se trata como **riesgo de acceso para la demo** (§12) |
| D-4 | Solo datos sintéticos en pruebas y demo (opción a) |
| D-5 | **Parametrizar los identificadores de los simuladores** para no editar sus JSON en cada ensayo (diseño en T-7) |
| D-6 | Rol de aplicación de mínimo privilegio, **separado del rol de migraciones** |
| D-7 | Reestimación provisional de 12–16,5 h, con seguimiento del tiempo real (§5) |
| D-8 | **2026-11-11 (sustituye a D-1 en este sprint).** Ver el detalle bajo la tabla |

**Detalle de D-8:**
- **Se mantiene Supabase Auth** para el entorno de evaluación actual.
- **Se posponen** GoTrue autoalojado, Caddy y Mailpit. T-3 queda fuera del 013; no se implementa autenticación
  autoalojada en esta iteración.
- **No se invierte tiempo en SMTP** hasta conocer el resultado de la prueba de registro del segundo usuario.
- **La limitación de portabilidad de la autenticación queda documentada:**
  - en el runbook, en la sección «Límite de portabilidad»;
  - en ADR-001;
  - en el README;
  - en P-18, que sigue abierto.

  La prueba de compatibilidad de GoTrue de la fase 1 se conserva como base para retomarlo.

Opciones evaluadas antes de la aprobación:

| ID | Decisión | Opciones | Recomendación |
|---|---|---|---|
| D-1 | Autenticación en el despliegue portable | (a) GoTrue autoalojado en Compose sobre el mismo PostgreSQL; el correo (SMTP) sigue siendo un servicio externo. (b) Mantener Supabase Auth alojado como dependencia externa y portar solo app y base | **(a).** En (b) el hook de allowlist y `auth.users` viven en la base de Supabase y no en la portable: el respaldo no incluiría las cuentas y el alta sin allowlist dejaría cuentas huérfanas en Supabase. (a) es lo que piden P-18 y ADR-001 |
| D-2 | Servidor de prueba | (a) VM Linux limpia (Ubuntu 24.04) en el equipo de responsable del proyecto, accesible por túnel SSH a `localhost`. (b) VPS de pago con dominio y TLS público | **(a)** para el D15: demuestra la instalación desde cero sin coste ni datos expuestos. (b) cuando haya un destino productivo; es una decisión de coste |
| D-3 | Acceso de responsable del producto a la URL (H-6) | (a) SMTP propio en Supabase (P-17: proveedor, remitente y DNS). (b) Añadir a responsable del producto como miembro del equipo de Supabase, solo para recibir el correo. (c) Demo guiada con la cuenta de responsable del proyecto | **(a)** si da tiempo antes del 2026-11-20. (b) da a responsable del producto acceso al panel de Supabase: no recomendada. (c) no cumple «responsable del producto lo prueba en la URL» |
| D-4 | Datos de la demo en la URL | (a) Se crean durante el ensayo y la demo por la interfaz, Crisp y los simuladores, todos `[syn]`. (b) Reconstruir la evaluación (P-20) | **(a).** (b) son operaciones en Supabase alojado fuera del alcance |
| D-5 | Cuenta del simulador de signup (H-7) | (a) Antes del ensayo, responsable del proyecto cambia `ACCOUNT` en «Datos sintéticos» de los dos simuladores por una cuenta nueva `syn-n8n-demo-…`; son workflows de prueba y se registra en el CHANGELOG. (b) Mostrar solo `duplicate` | **(a)**, con el mismo valor en los dos simuladores y el correo `@example.test` de esa cuenta usado también en la conversación de Crisp sintética (§9) |
| D-6 | Rol de aplicación con mínimo privilegio en Compose (H-4) | Sí / No | **Sí:** es configuración de despliegue, sin cambios de esquema |
| D-7 | Reestimación (H-2) | Aceptar 12–16,5 h o recortar | Aceptar. Si hay que recortar, primero el E2E completo de T-3 (dejar registro y login manuales en T-6), nunca la restauración |

## 5. Estimación (horas de supervisión)

| Bloque | Horas |
|---|---|
| T-1, T-7: validación y demo | 2–2,5 (+ ~1 h de sesión de responsable del proyecto) |
| T-2, T-3: Compose y Auth | 5–7 |
| T-4, T-5: respaldo, restauración y rollback | 2–2,5 |
| T-6: servidor limpio | 1,5–2,5 |
| T-8, T-9: README y cierre | 1,5–2 |
| **Total** | **~12–16,5 h** (estimación oficial aprobada, D-7; la previa del plan maestro era 3–4,5 h) |

Calendario: hay 9 días hábiles entre el 2026-11-11 y el 2026-11-23 (el 16 no es laborable). D-3 no condiciona el
calendario de implementación (§12).

**Tiempo real (seguimiento D-7):**

| Fecha | Fase | Horas reales | Nota |
|---|---|---|---|
| 2026-11-10 | Planificación (propuesta, revisión y cierre) | ~1 | — |
| 2026-11-10 | Fase 1: T-2, T-4 y prueba de GoTrue (PR de implementación) | ~1 (16:50–17:50 UTC, agente) | Estimado para T-2 + T-4 + prueba: 3–4 h. Más rápido de lo previsto; queda la revisión de responsable del proyecto |
| 2026-11-10 | Ajustes de la revisión del pull request | ~0,7 | Contraseñas obligatorias, roles antes de restaurar, límites documentados |
| 2026-11-11 | Merge del #53; D-5 (pull request); T-6 en dos VM; runbook, README, ADR-001 y demo (PR de documentación) | ~1,5 (16:13–17:45 UTC, agente) | T-6 estimado en 1,5–2,5 h. Lo ejecutó el agente con Lima, sin necesitar a responsable del proyecto |

**Estimación restante tras D-8 (2026-11-11):**

| Tarea | Quién | Horas |
|---|---|---|
| T-1: checklist §7.2 con sesión | responsable del proyecto; el agente registra | ~1 + 0,25 |
| T-7: reimportar los simuladores (D-5) y ensayo cronometrado de §9 en la URL | responsable del proyecto; el agente prepara y registra | ~1–1,5 + 0,25 |
| D-3: acceso de responsable del producto, según la prueba del segundo usuario | responsable del proyecto | Por definir |
| Correcciones del ensayo (reserva) | Agente | 0–1 |
| T-9: cierre (evidencia, checkpoint, plan maestro) | Agente | 0,5 |
| **Total restante** | | **~3–4,5 h**, de ellas ~2–2,5 de responsable del proyecto |

Real acumulado del agente: ~4,2 h. Con lo restante, el 013 queda en ~7–9 h, frente a las 12–16,5 aprobadas. T-3 (3–4 h)
sale del sprint por D-8.

## 6. Secuencia

| Día | Trabajo | Puerta |
|---|---|---|
| 11-10 | Decisiones aprobadas (§4); inicio de la fase 1 | — |
| 11-11 | T-1 en paralelo (responsable del proyecto) | — |
| 11-10–12 | T-2, T-4 y prueba de compatibilidad de GoTrue (PR 1) | `compose-smoke` con respaldo y restauración en verde |
| 12–14 | T-3 (PR 2) | E2E de Auth contra Compose en verde |
| 17–18 | T-5 y T-6 en el servidor limpio | Evidencia de §8 completa |
| 18–19 | T-8 (PR 3) | Un tercero puede seguir el README (lo comprueba T-6) |
| 19–20 | T-7: ensayo completo en la URL | Ensayo sin intervenciones fuera del guion |
| 20–21 | Reserva: correcciones y segundo ensayo | — |
| 23 | Demo con responsable del producto. T-9 | DoD (§10) |

Cada PR se fusiona con CI verde (autonomía 005–013). Ninguno lleva migraciones ni cambios en Render, Supabase o n8n. El
único despliegue posible del sprint, si un PR cambia la imagen, es el de evaluación por el mecanismo habitual, y
**con la autorización previa de responsable del proyecto**.

## 7. Plan de pruebas

### 7.1 Automatizadas (CI, en cada PR)
- Las existentes: lint, typecheck, unitarias, integración, E2E, `compose-smoke` y `auth-e2e (docker)`.
- `compose-smoke` ampliado:
  - `restart` de la app;
  - respaldo → restauración en un proyecto nuevo → huellas iguales;
  - `restore.sh` rechaza una base con datos.
- ~~E2E de Auth contra el Compose con GoTrue propio~~: pospuesto con T-3 (D-8).
- Prueba de que la app en Compose no puede desactivar disparadores ni hacer `TRUNCATE` (rol de mínimo privilegio).

### 7.2 Con sesión de responsable del proyecto en la URL (checklist T-1; solo lo que falta)

| # | Origen | Comprobación | Ya aprobado, no se repite |
|---|---|---|---|
| 1 | 009 | Ficha de la oportunidad ganada: etapa `ganada`, venta y fecha | Atribución y concurrencia (CI); compra repetida (simuladores, 2026-11-10) |
| 2 | 009 | Ficha del contacto: alta, cuenta del sistema de origen y venta MXN | — |
| 3 | 009 | «Ganadas recientes» incluye la oportunidad ganada del 2026-11-10 | — |
| 4 | 011 | Inicio: los indicadores cuadran con los conteos de la base (el agente aporta los conteos de solo lectura) | Cálculos en PostgreSQL (CI) |
| 5 | 012 | Como `admin`: enlace «Administración», lista de usuarios, eventos (0 pendientes, fallos visibles) | Reglas de último admin, carrera y 403 (CI) |
| 6 | 012 | Como `user`: sin enlace; `/app/admin/usuarios` y `/app/admin/eventos` → «Sin permiso» | — |
| 7 | 003/004 | Vista móvil (375 px) de pipeline y detalle de contacto, incluida la corrección de `362739d` | Axe y desbordes (CI) |

`commerce-webhook-check.mjs` contra la URL **no** se ejecuta: sus casos de éxito y duplicado los cubrieron los
simuladores el 2026-11-10 y los de error (400/401/415/422) están en CI. Requeriría sacar los secretos de Render.

### 7.3 En el servidor limpio (T-6)
Los pasos de T-6, cada uno con el resultado esperado escrito antes de ejecutarlo, y la evidencia de §8.

## 8. Evidencias requeridas (`docs/testing/sprint-013-evidence.md`)

- CI de cada PR (enlaces) y resultado de `compose-smoke` ampliado.
- Servidor limpio:
  - sistema operativo y versiones de Docker y Compose;
  - CPU y RAM; memoria medida por contenedor (`docker stats`);
  - salida de `http-check.sh` local;
  - registro y login (solo estados);
  - flujo crítico con IDs sintéticos;
  - reinicio del servidor con `uptime` y salud sin intervención;
  - respaldo (tamaño, SHA-256, índice legible) y, como evidencia definitiva, restauración en otra instancia (huellas iguales, login con la cuenta restaurada);
  - rollback de versión.
- Demo: guion ejecutado, hora de cada paso y resultado. Capturas solo con datos `[syn]`.
- Checklist §7.2 con fecha y resultado.
- Sin secretos, `.env`, volcados ni datos personales en el repositorio: los volcados se quedan en el servidor.

## 9. Procedimiento de demo (en `https://crm.example.test`)

**Preparación (una vez, antes del ensayo):**
- responsable del proyecto reimporta los dos simuladores de `main` con la cuenta por fecha (D-5, pull request) y conserva en «Ejecutar …» el
  ID de W2/W3 (README de n8n §6.2).
- **Cuenta del día:**
  - el día de la demo los simuladores usan `syn-n8n-<AAAAMMDD>` (fecha de la Ciudad de México), sin editar nada;
  - en el paso 6, la conversación sintética de Crisp debe usar el correo `syn-n8n-<AAAAMMDD>@example.test`, para que
    el alta y la compra se unan a ese contacto;
  - para repetir el mismo día, se pone el mismo `ACCOUNT_SUFFIX` en los dos simuladores (por ejemplo `b`), y el correo
    pasa a ser `syn-n8n-<AAAAMMDD>-b@example.test`.
- **Ensayo cronometrado (antes del 2026-11-20):** recorrer los 10 pasos y anotar la hora y el resultado de cada uno en
  la evidencia. Los datos `[syn]` del ensayo se quedan en evaluación (§9.1).

**Antes (T-0, 10 min):**
- Despertar la URL: `./scripts/http-check.sh render` (o `/api/health`, ~1 min tras 15 min de inactividad). Tiene que
  responder `/api/health/db` 200.
- Sesión `admin` abierta y una segunda sesión `user` en otro navegador.
- n8n con los simuladores abiertos; el sufijo, vacío o el acordado.
- Conversación sintética de Crisp preparada con el correo de la cuenta del día.

| # | Paso | Cómo | Resultado esperado | Criterio |
|---|---|---|---|---|
| 1 | Acceso autenticado | Login con la cuenta de responsable del producto (D-3) o de responsable del proyecto; cerrar sesión y volver | Entra a Inicio; sin sesión → `/login` | PRD-RNF-001, AC-OPS-04 |
| 2 | Contactos | Crear `[syn] Demo <fecha>` con correo `@example.test`; buscarlo por nombre y por correo; intentar duplicarlo | Aparece; el duplicado se detecta | AC-CON-01–04 |
| 3 | Oportunidad | Crear oportunidad desde el contacto; asignar responsable | Visible en el pipeline y en el historial | AC-OPP-01–05 |
| 4 | Pipeline | Mover entre etapas; cerrar otra como perdida con motivo | Historial con cada cambio | AC-OPP-02–05 |
| 5 | Seguimientos | Registrar llamada; fijar próxima fecha pasada en una y futura en otra | Listados de vencidas y pendientes; abandonadas con datos de evaluación de más de 14 días (hay 9 oportunidades abiertas creadas antes del 2026-11-09) | AC-FUP-06 |
| 6 | Crisp | En la conversación sintética (correo de la cuenta de D-5), pulsar «Datos CRM»; pulsar otra vez | Oportunidad con «Conversación de Crisp»; la segunda pulsación no duplica | AC-CRP-01/02 |
| 7 | Alta (n8n) | Ejecutar «Simulador Signup» | `processed` y `duplicate`; el contacto de Crisp muestra el alta | AC-SGN-01/02 |
| 8 | Compra (n8n) | Ejecutar «Simulador Compra». **Requiere** que el contacto de la cuenta del día ya tenga una oportunidad (paso 6 o su contingencia); si no, la compra se registra con `none` y no se puede atribuir después (DC-12) | `pending_review` → `won` → `duplicate`; la oportunidad de Crisp queda `ganada` con una venta | AC-PUR-01–03 |
| 9 | Dashboard | Inicio, periodo 7 días | Una conversión y una venta más, sin doble conteo | AC-DSH-02 |
| 10 | Administración | Como `admin`: usuarios y eventos (fallos recientes). Como `user`: sin enlace y «Sin permiso» | Permisos correctos | AC-AUTH-03/04 |

**Contingencias:**
- **Arranque en frío o un 503 del webhook:** repetir; la operación es idempotente.
- **Crisp no responde:** crear a mano un contacto con el correo de la cuenta del día (`syn-n8n-<AAAAMMDD>[-sufijo]@example.test`)
  y una oportunidad en él; continuar desde el paso 7. El paso 6 se ensayó en el 008.
- **La compra devolvió `none` (no había oportunidad):** esa venta queda sin atribuir y no se toca. Repetir 6–8 con un
  sufijo nuevo en los dos simuladores; cada ejecución del simulador de compra genera otra venta, nunca la duplica.
- **Simulador falla:** ejecutar de nuevo, porque la idempotencia lo permite. Si persiste, mostrar la ejecución del ensayo.

### 9.1 Datos
Solo `[syn]` y `@example.test`. No se ejecuta ningún script contra Supabase alojado (`seed-demo.mjs` lo rechaza por diseño). Los
datos del ensayo se quedan en evaluación (P-20). En el servidor limpio sí se usa `seed-demo.mjs` (loopback).

## 10. Definición de terminado

- [ ] Los 10 pasos de §9 ensayados en la URL sin intervención fuera del guion, y ejecutados con responsable del producto el 2026-11-23 (o
      su ejecución registrada si responsable del producto la hace por su cuenta).
  - [x] Ensayo T-7 en la URL, 2026-11-12 ([evidencia](../../testing/sprint-013-evidence.md)). Hubo que repetir 6–8 con
        sufijo `b` por una compra sin oportunidad previa (el guion ya lo prevé), y el paso 6 se hizo con la contingencia
        manual, no con Crisp.
  - [ ] Demo con responsable del producto (D15).
- [x] Checklist §7.2 completa y registrada (2026-11-12). Fuera de §7.2, el registro del segundo usuario (T-1 #1) se
      superó con observación: el acceso se completó con recuperación de contraseña.
- [ ] En un servidor sin Render ni Supabase:
  - [x] instalación desde el runbook (VM limpia, 2026-11-11);
  - [ ] ~~login real con GoTrue propio~~: pospuesto (D-8). La limitación está documentada;
  - [x] flujo crítico por webhooks (12/12, en ambas VM);
  - [x] persistencia tras reiniciar los contenedores y el servidor;
  - [x] respaldo y restauración verificados en una instancia nueva (otra VM);
  - [x] rollback de versión.
- [x] ADR-001 actualizado. P-18 queda abierto, solo para la autenticación (D-8).
- [x] README nuevo (AC-OPS-02) y runbook de servidor (#55).
- [x] CI verde en `main` (`50e0443`); sin migraciones (7, igual que el journal); sin secretos ni datos personales en Git.
- [ ] Dependencias externas que permanecen, documentadas (README y runbook aún no las enumeran juntas): SMTP para el correo de Auth; Crisp, n8n y OpenAI para las
      integraciones. Ninguna es necesaria para arrancar, iniciar sesión con cuentas existentes ni operar el CRM.
- [x] Evidencia y checkpoint actualizados.

## 11. Seguridad y operación

| Tema | Estado y medida |
|---|---|
| **Secretos** | `.env` en el servidor con permisos `600`, nunca en Git. Secretos nuevos: `POSTGRES_PASSWORD`, contraseñas de los roles de app y Auth, `GOTRUE_JWT_SECRET` (≥ 32 bytes) y credenciales SMTP. Webhooks como hoy. La clave pública se deriva del secreto JWT de cada servidor. Rotación: cambiar en `.env` y `up -d` |
| **PostgreSQL** | Propietario (migraciones), rol de app (DML por grants, sin `TRUNCATE` ni DDL) y rol de Auth (solo esquema `auth`). El superusuario solo para inicializar. RLS se mantiene, como defensa |
| **Puertos** | Expuestos solo `80/443` (Caddy). `app`, `auth`, `db` y Mailpit, solo en la red interna de Compose o en `127.0.0.1`. En el VPS, cortafuegos con SSH, 80 y 443 |
| **Volúmenes** | `db-data` (persistencia), `caddy-data` (certificados). Nunca `down -v` fuera de pruebas (el runbook lo advierte) |
| **Migraciones** | Explícitas (`compose run --rm migrate`) antes de levantar una versión nueva; idempotentes; corrección hacia adelante |
| **Riesgos de pérdida de datos** | `down -v`, disco lleno, restaurar sobre una base viva (el script lo impide), un volcado sin probar (se prueba siempre) y respaldos solo en el mismo disco (copia fuera del servidor: decisión de quien lo opere) |
| **Render y Supabase Free** | Render se suspende tras 15 min sin tráfico y tarda ~1 min en volver; sin SLA; 750 h/mes. Supabase se pausa tras 7 días de inactividad, sin respaldos automáticos y con 500 MB. Válidos para la demo, **no** para el uso real |
| **VPS mínimo recomendado** | 1 vCPU, 2 GB de RAM, 20 GB de SSD, Ubuntu 24.04 LTS, Docker Engine y el plugin Compose. Con 1 GB, construir la imagen fuera del servidor. Inferencia, medida en T-6 con `docker stats`; Render Free funciona hoy con 512 MB y la app usa ~79 MiB |

No se añaden orquestadores, réplicas, gestores de secretos ni monitoreo externo: es un CRM interno de pocos usuarios.

## 12. Riesgos

| Riesgo | Impacto | Tratamiento |
|---|---|---|
| **Acceso de responsable del producto a la demo (D-3, P-17).** Sin SMTP propio, responsable del producto no recibe el correo de confirmación de Supabase Auth (solo llega a miembros del equipo; 2 correos/h) | responsable del producto no podría probar la demo con su propia cuenta (PRD-DEM-007, AC-OPS-04). **No bloquea la implementación** | Pendiente de responsable del proyecto. Si no se resuelve antes del ensayo (2026-11-19), la demo usa la cuenta de responsable del proyecto y queda registrado que responsable del producto no la probó con su cuenta. No se modifica Supabase Auth ni se agregan usuarios |
| **Portabilidad incompleta: la autenticación sigue en Supabase (D-8)** | Un servidor propio sin Supabase no permite iniciar sesión; el respaldo no incluye las cuentas | Documentado en el runbook, ADR-001 y el README. La compatibilidad de GoTrue ya está probada (3–4 h al retomarlo, §5.2 del runbook) |
| Desvío del tiempo (D-7) | D15 | Tiempo real en §5; recortar primero el E2E completo de T-3, nunca la restauración |
| Free tiers de Render y Supabase | Arranque en frío o pausa durante la demo | Despertar la URL antes (§9) |
