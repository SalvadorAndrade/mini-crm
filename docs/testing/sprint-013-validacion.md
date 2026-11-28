# Validación funcional del MVP — Sprint 013 (T-1 y T-7)

Hoja de ejecución para cerrar el MVP. Reúne en un solo lugar:
- qué está cubierto y con qué tipo de prueba (§1);
- qué falta comprobar con sesión en la URL (§2, checklist T-1);
- el registro del ensayo cronometrado de la demo (§3, T-7).

El guion de la demo, sus contingencias y las reglas de datos están en el
[plan del 013 §9](../planning/sprints/sprint-013.md); aquí no se repiten. Los resultados de T-6 (VM limpia) están en la
[evidencia del 013](sprint-013-evidence.md).

Datos: solo `[syn]` y `@example.test`. Ningún script se ejecuta contra Supabase alojado. El agente aporta conteos de
solo lectura cuando un paso los pide.

## 1. Cobertura por área

Tipos de prueba:
- **CI:** GitHub Actions en cada PR y en `main` (`app`: unitarias, integración contra PostgreSQL, build y E2E públicos;
  `compose-smoke`).
- **Local:** se ejecuta a mano en el Mac.
  - `scripts/auth-e2e.sh docker` lanza la batería E2E con sesión: Supabase local, `auth-supabase`, `crm`,
    `followups`, `crisp-panel`, `conversion`, `dashboard`, `admin` y `shell`. **Desde el pull request no corre en CI**; hay
    que ejecutarla antes de fusionar cambios en Auth o en la interfaz con sesión.
  - VM limpia: T-6.
- **Evaluación:** en `https://crm.example.test`, con sesión real.

**Última ejecución verde de la batería local:** `auth-e2e (docker)` en el pull request
([job](https://github.com/SalvadorAndrade/mini-crm/actions/runs/43069917920/job/130694789478)). Desde
entonces no hay cambios en `src/`, `e2e/` ni en las dependencias (`5ec2356..bdf6174`), así que sigue vigente.

| Área | CI | Local | Evaluación (URL) |
|---|---|---|---|
| Registro y autenticación | `auth/*.test.ts`, `users.int`, `app-user.int`; `ui.spec` (login, enlace de correo → `/auth/confirm`); `exposure.spec` | `auth-supabase.spec`: allowlist, registro, login, revocación y sesión tras reinicio | Login de responsable del proyecto: OK. Registro de un segundo usuario (`user`): OK el 2026-11-11, con observación (§2 #1) |
| Contactos | `contacts.int`, `normalize.test` | `crm.spec`: alta, duplicado, edición y conflicto | Demo paso 2 |
| Oportunidades y asignación | `opportunities.int`, `rules.test` | `crm.spec`: crear, mover, asignar y editar; historial | Demo paso 3 |
| Seguimientos y actividades | `followups.int`, `followup-rules.int` | `followups.spec`: llamada, fecha pasada rechazada, vencidas y abandonadas | Demo paso 5 |
| Cambios de etapa | `opportunities.int`, `rules.test` | `crm.spec`, `followups.spec`: perdida con motivo y reapertura con nota | Demo paso 4 |
| Compras y atribución | `purchase.int`, `signup.int`, `commerce-*.test`, `commerce-n8n.int`, `n8n-*.test` | VM: `commerce-webhook-check.mjs` 12/12 (T-6) | Simuladores en n8n, 2026-11-10: OK. §2 #2–#3; demo pasos 7–8 |
| Perdida con compra (AC-PUR-06) | `conversion.int`, `purchase.int`: la perdida **conserva su etapa** y muestra la compra; no se reabre | `conversion.spec` | §2 #8 (opcional) |
| Dashboard | `dashboard.int`: cálculos en PostgreSQL | `dashboard.spec`: una conversión mueve el indicador exactamente en uno | §2 #4; demo paso 9 |
| Administración y permisos | `users.int`, `integration-review.int` | `admin.spec`: 403, alta en la allowlist, desactivación y reactivación | §2 #5–#6; demo paso 10 |
| Persistencia tras reinicios | `compose-smoke`: `restart`, `down`/`up` y restauración | VM: reinicio del servidor, sin pérdida de datos (T-6); `auth-supabase.spec` fase `after-restart` | Redespliegue `SERVICE_OR_DEPLOYMENT_ID_REDACTED` (2026-11-11 20:15 UTC): eventos (16) y ventas (3) iguales antes y después. §2 #7 |

## 2. Checklist con sesión en la URL (T-1)

Lo ejecuta responsable del proyecto; el agente prepara los datos de contraste y registra el resultado. **Ya probado, no se repite:**
- cálculos, reglas y concurrencia (CI);
- flujo con sesión completo (batería local vigente);
- compra repetida y signup duplicado (simuladores, 2026-11-10).

**Condición previa para #1:** que la URL Configuration de Supabase esté aplicada
([runbook](../operations/render-evaluacion.md)). Sin ella, el enlace del correo vuelve a la raíz (el fix del #56 lo
reenvía a `/auth/confirm`, desplegado y verificado), pero Supabase puede rechazar el `redirect_to`.

**Estado de partida** (2026-11-12 15:12 UTC, solo lectura; todos los datos son sintéticos):
- **Aplicación:**
  - Render `live` = `bdf6174` (`SERVICE_OR_DEPLOYMENT_ID_REDACTED`).
  - `main` @ `39031e1` no cambia código de ejecución respecto de `bdf6174`, así que no hace falta redesplegar.
  - `/api/health/db` responde 200, y `/?code=probe` → 307 a `/auth/confirm`.
- **Base:**
  - 7 migraciones;
  - `integration_events`: 16 `processed`, 0 en revisión;
  - `integration_failures`: **6 entregas rechazadas históricas**, de pruebas negativas deliberadas con datos sintéticos:
    - 2026-11-05 21:19 UTC, Crisp: 400, 415 y 422 (`crisp-webhook-check.mjs`, Sprint 005);
    - 2026-11-06 22:22 UTC: compra 400, alta 415 y alta 422 (`commerce-webhook-check.mjs`, [evidencia del 007](sprint-007-evidence.md));
    - ninguna posterior al 2026-11-06;
  - 8 contactos;
  - `public.users` 5, de ellos 2 `admin`; `auth.users` 2.
- **Para #2:** la oportunidad ganada el 2026-11-10 es `/app/oportunidades/[UUID_OMITIDO]`
  (manual, venta de 1500,00 MXN). La otra ganada, `fd710ae6-…`, viene de Crisp y es del 2026-11-06.
- **Para #4, dashboard en el periodo «Todo»:**
  - oportunidades generadas: 11 (Crisp 9, manuales 2);
  - convertidas 2 y ganadas 2; perdidas con compra 0;
  - compras confirmadas: 3, por 4500,00 MXN (2 atribuidas, 1 sin atribución);
  - Operación: 9 abiertas, 8 sin responsable.

  Si los datos cambian antes de revisarlo, el agente vuelve a tomar los conteos.

| # | Área | Pasos | Resultado esperado | Fecha | Resultado |
|---|---|---|---|---|---|
| 1 | Registro | Como `admin`, añadir un segundo correo de prueba en Administración → Usuarios. Desde otro navegador, `/signup` con ese correo; abrir el enlace del correo; fijar contraseña; entrar | El correo llega; el enlace lleva a `https://crm.example.test/auth/confirm`, nunca a `localhost`; entra a Inicio como `user`. Un correo fuera de la allowlist se rechaza | 2026-11-11/12 | **Superado, con observación.** Cuenta nueva: autorizada a las 15:37 UTC, creada en Auth a las 17:13:53 tras pasar el hook de la allowlist, correo confirmado a las 17:14:05. El primer enlace llevó a `localhost` (antes de la URL Configuration). El acceso se completó con recuperación de contraseña tras configurar las URL, y entra como `user` (responsable del proyecto lo comprobó; último acceso 2026-11-12 17:37 UTC). Rechazo de un correo fuera de la allowlist: cubierto en CI/local, no repetido ([evidencia](sprint-013-evidence.md)) |
| 2 | Compras | Ficha de la oportunidad ganada el 2026-11-10 | Etapa `ganada`, venta y fecha de la venta | 2026-11-12 | Aprobado (responsable del proyecto): pruebas funcionales y visuales de T-1 |
| 3 | Compras | Ficha de su contacto; pipeline → «Ganadas recientes» | Alta, cuenta del sistema de origen y venta en MXN; aparece en «Ganadas recientes» | 2026-11-12 | Aprobado (responsable del proyecto): pruebas funcionales y visuales de T-1 |
| 4 | Dashboard | Inicio, periodos 7 y 30 días. El agente aporta los conteos de solo lectura en ese momento | Los indicadores cuadran con los conteos | 2026-11-12 | Aprobado (responsable del proyecto): pruebas funcionales y visuales de T-1; en T-7, los indicadores cuadran con la base ([evidencia](sprint-013-evidence.md)) |
| 5 | Admin | Como `admin`: enlace «Administración», usuarios y eventos | Lista correcta; 0 pendientes de revisión; «Entregas fallidas» muestra las 6 históricas del 5 y 6 de noviembre (2 × 400, 2 × 415 y 2 × 422) y ninguna nueva | 2026-11-12 | Aprobado (responsable del proyecto): pruebas funcionales y visuales de T-1 |
| 6 | Permisos | Como `user` (la cuenta de #1): `/app/admin/usuarios` y `/app/admin/eventos` | Sin enlace a Administración; «Sin permiso» en ambas | 2026-11-12 | Aprobado (responsable del proyecto): pruebas funcionales y visuales de T-1; repetido en T-7, paso 10 |
| 7 | Persistencia | Tras #1–#6, el agente lanza un redespliegue (reinicio del servicio); volver a entrar y abrir las fichas de #2 | Sesión o login correctos; mismos datos | 2026-11-12 | **Superado (agente):** `bdf6174` → `39031e1`; health 200 sin cortes; huellas de las 7 tablas idénticas ([evidencia](sprint-013-evidence.md)). Sesión correcta después, en el ensayo T-7 |
| 8 | Perdida con compra (opcional; requiere el pull request reimportado) | Simulador Signup con `ACCOUNT_SUFFIX = p`; en ese contacto, crear una oportunidad y cerrarla como perdida; Simulador Compra con el mismo sufijo | La oportunidad sigue `perdida`, con la compra visible; el contacto muestra la venta | — | No ejecutado (opcional) |
| 9 | Móvil | A 375 px: pipeline y detalle de contacto | Sin desbordes (incluida la corrección de `362739d`) | 2026-11-12 | Aprobado (responsable del proyecto): pruebas funcionales y visuales de T-1 |

## 3. Ensayo cronometrado de la demo (T-7)

**Requisitos:**
- el pull request fusionado y los dos simuladores reimportados;
- la URL Configuration aplicada, para el paso 1 con la cuenta de responsable del producto (D-3);
- las VM de Lima paradas si se ensaya algo en local (`limactl stop crm-vm crm-vm2`).

Cuenta del día: `syn-n8n-<AAAAMMDD>`. Correo de la conversación de Crisp: `syn-n8n-<AAAAMMDD>@example.test`.

**Orden obligatorio:** el paso 6, o su contingencia (contacto manual con ese correo y una oportunidad), va **antes** del
8. La compra solo gana una oportunidad del contacto creada antes de la compra; sin ella responde `attribution: none` y esa
venta ya no se atribuye ([plan §9](../planning/sprints/sprint-013.md), contingencias).

Fecha del ensayo: 2026-11-12 · Inicio (T-0): no registrado · Duración total: no registrada. Las horas son marcas de la
base (UTC); detalle en la [evidencia](sprint-013-evidence.md).

| # | Paso (§9) | Hora | Resultado | ID sintético o nota |
|---|---|---|---|---|
| T-0 | `./scripts/http-check.sh render`; sesiones `admin` y `user` abiertas | — | Sesiones `admin` y `user` correctas | |
| 1 | Acceso autenticado | — | OK | `admin` y la cuenta `user` registrada en T-1 #1 |
| 2 | Contactos | 17:56 | OK | `[syn] oscar` `[identificador sintético omitido]` |
| 3 | Oportunidad | 17:57 | OK: con responsable y visible en el pipeline | `[identificador sintético omitido]` |
| 4 | Pipeline | 18:00 | OK: a Contactada, con historial | `[identificador sintético omitido]` |
| 5 | Seguimientos | 17:59 | OK: llamada y próximo contacto | 1 pendiente (2026-11-13) |
| 6 | Crisp (dos pulsaciones) | 18:08 | No ensayado; contingencia: contacto y oportunidad manuales | `[syn] Demo T-7 b` `[identificador sintético omitido]`, oportunidad `[identificador sintético omitido]` |
| 7 | Alta (simulador) | 18:09 | OK: `processed` → `duplicate` | Sufijo `b`; evento `[identificador sintético omitido]` |
| 8 | Compra (simulador) | 18:10 | OK en el segundo intento: `pending_review` → `won` → `duplicate`; una venta | Venta `[identificador sintético omitido]`. **Incidencia** 18:02: sin oportunidad previa → `none`; venta `[identificador sintético omitido]` sin atribuir, se conserva |
| 9 | Dashboard | — | OK: 13 generadas, 3 convertidas (23,1 %), 5 compras por 7500 MXN (3 atribuidas, 2 sin atribución) | Cuadra con la base |
| 10 | Administración y permisos | — | OK: `user` → «Sin permiso» en usuarios y eventos | |

Al terminar: el agente comprueba en Supabase (solo lectura) que no hay eventos `failed` ni duplicados de venta, y
registra aquí los conteos. **2026-11-12:** 22 eventos `processed`, ninguno `failed` ni en revisión; 5 ventas, sin
duplicados; 3 atribuciones. Una incidencia se anota con su contingencia de §9; si obliga a cambiar código, abre un PR.
