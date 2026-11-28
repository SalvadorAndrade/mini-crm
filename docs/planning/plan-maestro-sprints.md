# Plan maestro de sprints del Mini CRM

**Estado:** estructura general aprobada por responsable del proyecto (Sprints 001–013; 008 flexible; 014 reservado). La ejecución autónoma de los Sprints 005–013 se rige por [política de autonomía](../operations/autonomia-operativa.md); cada sprint mantiene un plan trazable, sin aprobación manual repetitiva. La política no autoriza cambios productivos ni operaciones destructivas.
**Base:** `main` @ `55e7cd8`. **Fuentes:** [requisitos](../requirements/01-product-directives.md), [especificación](../specs/01-especificacion-funcional.md), [criterios](../specs/02-criterios-aceptacion.md), [contratos](../specs/03-contratos-integracion.md), [registro de decisiones](../specs/00-registro-decisiones.md), ADR-001 a ADR-004, [impacto en el plan](impacto-especificacion-plan.md) y la [auditoría de n8n](../integrations/research/n8n/README.md) (solo referencia).

## 0. Bases de la planificación

### Calendario de hitos (PRD-PLA-001–006)

El plazo formal de 15 días hábiles comienza el **2026-11-02**. El 2026-11-16 es día no laborable.

| Hito | Día hábil | Fecha | Requisito |
|---|---|---|---|
| D1 | 1 | lunes 2026-11-02 | PRD-PLA-002 |
| D3 | 3 | miércoles 2026-11-04 | PRD-PLA-003 |
| D7 | 7 | martes 2026-11-10 | PRD-PLA-004 |
| D11 | 11 | martes 2026-11-17 | PRD-PLA-005 |
| D15 | 15 | lunes 2026-11-23 | PRD-PLA-006 |

### Política de ejecución anticipada

- Los hitos D1, D3, D7, D11 y D15 son **fechas objetivo de seguimiento**, no fechas de inicio obligatorias. Los hitos oficiales y el día no laborable del 2026-11-16 se mantienen.
- Cualquier sprint puede comenzar antes de su fecha prevista cuando cumpla las tres condiciones:
  1. Sus dependencias (§1) están resueltas.
  2. Su plan (`sprints/sprint-NNN.md`) está aprobado explícitamente.
  3. Cuenta con los permisos y autorizaciones que requiere (§4).
- No se introducen esperas artificiales entre sprints: al cerrarse uno, el siguiente puede planificarse e iniciarse en cuanto cumpla esas condiciones.
- Las estimaciones se actualizan conforme al avance real. El seguimiento (§8) distingue la **fecha objetivo** del hito de la **fecha de finalización** real, registrada solo con evidencia.
- Un adelanto no amplía el alcance ni las autorizaciones externas. En el entorno de evaluación, merges, migraciones aditivas y despliegues siguen la política de autonomía aprobada; producción y operaciones destructivas conservan sus restricciones.

### Capacidad y estimaciones

- Capacidad de desarrollo estimada: 3 a 4 horas diarias con interrupciones operativas; se calculan unas **2.5–3 h efectivas por día**.
- Cada sprint se estima en dos dimensiones: **supervisión** (horas de responsable del proyecto: aprobar plan, revisar, validar manualmente, configurar sistemas externos y ejecutar despliegues autorizados) y **agente** (tamaño del trabajo de Claude Code: S/M/L).
- **Las estimaciones son orientativas, no garantías.** Se recalculan al cerrar cada sprint y cualquier desviación que comprometa un hito se comunica a responsable del producto con datos concretos (PRD-OPE-005).

### Reglas transversales

- **Un sprint solo se cierra cuando responsable del producto puede comprobar su resultado en la URL desplegada** (PRD-OPE-003); los documentos no cuentan como avance funcional (PRD-OPE-004).
- **Despliegues en Render de evaluación:** el agente integra cambios con CI verde, despliega el SHA fusionado y verifica salud; autodeploy permanece apagado. Seguir `docs/operations/autonomia-operativa.md`.
- **Migraciones en Supabase de evaluación:** el agente las aplica tras pruebas locales, respaldo verificable, revisión de compatibilidad y postchecks. Operaciones destructivas/restauraciones requieren autorización expresa.
- **Recomendaciones `R-*`:** se aprueban solo mediante decisión explícita, en el plan del sprint que las necesita (§5).
- **Datos sintéticos aislados**, sin vaciar ninguna base de datos:
  - Cada conjunto usa su propio espacio de nombres: correos en el dominio reservado `example.test`, `crisp_session_id` con prefijo `syn-<run>-`, `sale_id` con prefijo `SYN-<run>-`.
  - Los scripts de carga son explícitos, idempotentes y reproducibles; nunca se ejecutan en el despliegue (AC-OPS-03).
  - Las pruebas de integración usan PostgreSQL efímero (local o CI), nunca la base de evaluación.
- **Webhooks:** las pruebas iniciales usan scripts y solicitudes HTTP reproducibles; no se añade una interfaz administrativa de simulación.
- **Seguridad, integridad de datos y control de acceso** son requisitos obligatorios en todos los sprints.
- **Portabilidad (DC-01):** el smoke de Docker Compose se mantiene en CI en cada sprint; la prueba en servidor con respaldo y restauración se verifica en el Sprint 013 y no se recorta.

## 1. Secuencia de sprints

| # | Sprint | Resultado comprobable en la web | Supervisión | Agente | Días | Hito |
|---|---|---|---|---|---|---|
| 000 | Bootstrap técnico | Cerrado ([evidencias](../testing/sprint-000-evidence.md)) | — | — | — | — |
| **001** | Infraestructura de evaluación | URL pública con página inicial, `/api/health` y `/api/health/db` sin información interna | 2–3 h | S–M | ~1 | **D1** |
| **002** | Acceso y estructura visual | Login con correo y contraseña (Supabase Auth) y registro restringido a la allowlist; rechazo de cuentas no autorizadas; estructura con logo oficial y tokens | 3.5–5 h | L | ~2 | **D3** |
| 003 | Contactos y oportunidades | Alta, edición y consulta; etapas; responsable | 2.5–3.5 h | L | 1–1.5 | |
| 004 | Seguimientos y alertas | Actividades, próxima fecha, perdida y reapertura, listados de vencidas, abandonadas y pendientes | 2.5–3 h | M | 1–1.5 | **D7** |
| 005 | Bandeja idempotente y receptor de Crisp | `POST /api/webhooks/crisp` verificado con scripts reproducibles | 2.5–3.5 h | M–L | 1–1.5 | En curso tras 004 |
| 006 | Workflow W1 de Crisp (local) | JSON `CRM - Crisp \| Datos CRM → CRM` probado en n8n local contra la API de evaluación | 2.5–4 h | M | ~1 | |
| 007 | Receptores de signup y compra | `POST /api/webhooks/signup` y `/purchase` con estados y deduplicación | 2–2.5 h | M | ~1 | **D11** (webhooks de prueba) |
| 008 | Activación controlada de Crisp (flexible) | El botón «Datos CRM» de una conversación interna de prueba crea la oportunidad en evaluación | 2–4 h + espera | S | ~1 | **D11** (Crisp) |
| 009 | Atribución y ganada automática | Una compra repetida produce una sola conversión y la oportunidad queda `ganada` | 2.5–3 h | M | ~1 | |
| 010 | Workflows W2 y W3 de signup y compra (local) | JSON `CRM - Signup → CRM` y `CRM - Compra → CRM` probados en n8n local contra evaluación | 2–3 h | M | ~1 | |
| 011 | Dashboard | Indicadores calculados sobre los eventos procesados | 2.5–3 h | M | ~1 | |
| 012 | Administración | Alta y desactivación de usuarios; vista de eventos `needs_review` y fallos | 1.5–2 h | S | 0.5–1 | |
| 013 | Demo y portabilidad | Datos de demo, README, Docker Compose en servidor de prueba con respaldo y restauración verificados, ensayo de la demo | **12–16,5 h** ([aprobada 2026-11-10](sprints/sprint-013.md), D-7; antes 3–4.5 h). Tras D-8 (2026-11-11, Auth autoalojado pospuesto): ~7–9 h previstas. **Completado, pendiente de revisión (2026-11-12):** T-1 y ensayo T-7 registrados | M | ~1.5 | **D15** |
| 014 | Integración real de Signup y Compra | Fase 0 auditada; D-014-01–18 cerradas; `isAutocharge=true` cuenta como venta; evaluación autorizada solo con datos sintéticos. Pendientes: contratos Signup/Compra (C-2/C-3/C-4/C-7), pull request seguro, UX/UI, backend y W2/W3 locales. Producción bloqueada por autorización de responsable del producto. | Por estimar tras diseño | M–L | — | En planificación |

**Total MVP (001–013):** ~39.5–56 h de supervisión (actualizado el 2026-11-10 con la reestimación del 013, +8.5–12 h;
antes ~31–44 h, equivalentes a ~11–16 días efectivos). Las cifras de 001–012 son las estimaciones originales, no el
tiempo real. El margen frente al D15 depende de completar 001–002 antes del 2026-11-02. Si el avance real compromete un hito, se reduce primero el alcance de interfaz del Sprint 012; no se recortan seguridad, integridad, portabilidad ni la restauración.

### Dependencias

```
001 ─► 002 ─► 003 ─► 004 ─► 005 ─┬─► 006 ─► 008 (P-04, P-05) ─┐
                                 └─► 007 ─► 009 ─► 010 ─────────┼─► 011 ─► 012 ─► 013
                                                                └─────────────────────►
```

- **008 es flexible:** se ejecuta cuando exista la autorización de responsable del producto (P-05) y no bloquea 009–013. Sin esa autorización, Crisp solo puede mostrarse en D11 con eventos sintéticos, lo que **no satisface plenamente PRD-DEM-001** y debe comunicarse.
- 012 puede adelantarse después de 004 si fuera necesario.

### Trazabilidad por sprint

| Sprint | Requisitos | Decisiones | Criterios |
|---|---|---|---|
| 001 | PRD-PLA-002, PRD-PLA-003 (BD), PRD-RNF-005 | DC-01, DC-02 | AC-OPS-01 (parcial) |
| 002 | PRD-RNF-001, PRD-PLA-003 | DC-05, DC-08, DC-15 | AC-AUTH-01–05 |
| 003 | PRD-RF-001, PRD-RF-002, PRD-RF-004, PRD-RF-015 | DC-10, DC-13 | AC-OPP-01, 02, 05, 06; AC-CON-01, 04 |
| 004 | PRD-RF-002 (cierre y reapertura), PRD-RF-005–007, PRD-RB-001, PRD-RB-002, PRD-PLA-004, PRD-RNF-003 | DC-13 | AC-OPP-03 (sin la cláusula de compra atribuida, Sprint 008), 04; AC-FUP-01–06; AC-OPS-03 (parcial) |
| 005 | PRD-RF-003, PRD-RF-004, PRD-RF-009, PRD-RNF-004 | DC-03, DC-09, DC-11, DC-14 | AC-CRP-01–06; AC-CON-02, 03 |
| 006 | PRD-RF-003, PRD-INT-001–003, PRD-RST-001 | DC-03, DC-04, DC-14 | AC-CRP-01–06 (vía n8n local) |
| 007 | PRD-RF-008, PRD-RF-009, PRD-RNF-004, PRD-PLA-005 | DC-06, DC-12, DC-14 | AC-SGN-01, 02; AC-PUR-02, 03, 09 |
| 008 | PRD-RF-003, PRD-DEM-001, PRD-RST-002, PRD-RST-003 | DC-03, DC-04 | AC-CRP-01 (D) |
| 009 | PRD-RB-003, PRD-DEM-005 | DC-12, DC-13 | AC-PUR-01, 04–08, 10, 11 |
| 010 | PRD-RF-008, PRD-INT-004, PRD-RST-001 | DC-06, DC-14 | AC-SGN-01, 02; AC-PUR-01–03 (vía n8n local) |
| 011 | PRD-RF-010–014, PRD-DEM-006 | DC-12, DC-13, DC-16 | AC-DSH-01, 03, 04 |
| 012 | PRD-RNF-001 | DC-05, DC-15 | AC-AUTH-03, 04 (interfaz) |
| 013 | PRD-RNF-002, PRD-RNF-003, PRD-RNF-005, PRD-DEM-001–007, PRD-PLA-006 | DC-01 | AC-OPS-01–04; AC-DSH-02; secuencia «Demo final» |

## 2. Hitos comprobables por responsable del producto

| Hito | Fecha | Qué comprueba responsable del producto en la URL | Sprints |
|---|---|---|---|
| D1 | 2026-11-02 | La URL abre; `/api/health` responde; tiene acceso al repositorio | 001 |
| D3 | 2026-11-04 | Entra con su cuenta autorizada; una cuenta no autorizada es rechazada; ve la estructura con la marca; `/api/health/db` confirma la base de datos | 002 |
| D7 | 2026-11-10 | Crea, edita y mueve oportunidades; registra seguimientos; ve vencidas y abandonadas (con datos sintéticos de fechas anteriores, cargados por script). **Desviación aprobada por responsable del proyecto (D-004-11, 2026-11-02):** validación parcial; vencidas en vivo con datos que crea responsable del producto; abandonadas acreditadas en D7 por pruebas de integración y E2E en CI y comprobadas en la URL en D11; sin datos cargados por script en Supabase alojado ([sprint-004 §12](sprints/sprint-004.md#12-d7-parcial-y-abandonadas-en-d11-d-004-11)) | 003–004 |
| D11 | 2026-11-17 | Un evento de Crisp (botón en conversación interna de prueba o script) crea la oportunidad; los webhooks de prueba de signup y compra repetidos no duplican efectos; además, abandonadas en la URL con las oportunidades de control del Sprint 004 (S004-AC-18) | 005–008 (+ 004) |
| D15 | 2026-11-23 | Los seis pasos de la demo final, incluida la atribución reflejada en el dashboard | 009–013 |

## 3. Integraciones y workflows de n8n

### 3.1 Decisiones aplicables

- W1, W2 y W3 se entregan como **archivos JSON importables** versionados en `integrations/n8n/` (aprobado).
- **W4 (workflow de errores) no se implementa inicialmente:** se usa el historial de ejecuciones de n8n y la idempotencia del CRM para reenviar con seguridad.
- La modificación de workflows productivos, incluida la importación o activación de workflows `CRM -` en la instancia productiva, sigue sujeta a autorización explícita (PRD-RST-002, PRD-RST-003, DC-04).
- **Pruebas reales controladas:** solo con cuentas y conversaciones **internas de prueba**. El CRM de evaluación no recibe datos reales de clientes.
- No se importan, activan, modifican ni ejecutan workflows reales durante la planificación.

### 3.2 Clasificación

| Tipo | Workflows | Tratamiento |
|---|---|---|
| **1. Nuevos del CRM** | W1 `CRM - Crisp \| Datos CRM → CRM`, W2 `CRM - Signup → CRM`, W3 `CRM - Compra → CRM` | Se construyen y prueban en **n8n local**. Su importación en la instancia productiva requiere autorización. |
| **2. Existente con excepción** | `workflow de Crisp existente (identificador omitido)` (workflow de plugin de Crisp para datos del CRM, vacío según la auditoría) | Modificación autorizada por responsable del proyecto (DC-04); su cambio y activación en producción, y las lecturas de la API del sistema de origen, requieren **P-05 (responsable del producto)**. Cambio propuesto: un solo nodo que delega en W1. |
| **3. Existentes de signup y compra** | workflows de signup y compra de origen; router de eventos de Crisp de origen | **No se modifican.** La conexión productiva se reserva al Sprint 014 con autorización. En el MVP solo se documenta, sin ejecutarla, la propuesta del nodo de enganche. |

**Diseño común:** W1–W3 se inician con un **Execute Workflow Trigger** que recibe el evento tal como lo produce el origen. Así, la futura conexión con un workflow existente se limita a un nodo «Execute Workflow» sin espera, y toda la lógica queda versionada en los workflows `CRM -`.

### 3.3 W1 — `CRM - Crisp | Datos CRM → CRM` (Sprints 006 y 008)

| Elemento | Definición |
|---|---|
| Evento | Invocación desde `workflow de integración de Crisp existente` con el `session_id` que entrega router de eventos de Crisp de origen al recibir el evento de plugin `crm_info`. Los demás campos del trigger están por inspeccionar (P-04). |
| Origen → destino | Crisp `GET …/conversation/{session}/meta` con la credencial de Crisp existente en n8n; enriquecimiento opcional con la API del sistema de origen (P-05, N-3) → `POST {CRM_BASE_URL}/api/webhooks/crisp`. |
| Transformaciones y validaciones | `nickname`, `email`, `phone` → `contact.*`; operador → `operator.*` (P-04); `external_account_id` solo si el correo devuelto coincide (riesgo L3); `enrichment.status` ∈ `found`/`not_found`/`error`/`skipped`; envoltura `schema_version: "1"` ([contratos §0–1](../specs/03-contratos-integracion.md)). No se envían mensajes de la conversación, datos fiscales ni campos no requeridos. Sin `session_id`, no se envía. |
| Autenticación | Variante B (token Bearer) por defecto; variante A (HMAC con nodo Crypto) si se verifica P-15 (DC-14). |
| Errores y reintentos | «Retry On Fail» solo ante 5xx o error de red, máximo 3 intentos con espera ≥ 5 s; los 4xx no se reintentan (configuración por verificar en la versión instalada, N-2). Un fallo de enriquecimiento no bloquea el envío (DC-09). Fallos persistentes: historial de ejecuciones y reenvío manual. |
| Idempotencia | En el CRM: `event_id` o `crisp:<session_id>:<occurred_at>` y `UNIQUE(crisp_session_id)` (ADR-003, DC-11). |
| Configuración y credenciales (sin valores) | `CRM_BASE_URL` por ambiente; credencial `CRM - Webhook Crisp (<ambiente>)`; credencial de Crisp existente referenciada por nombre; credencial de la API del sistema de origen solo con P-05. Disponibilidad de Variables o `$env` por verificar (N-1); alternativa: nodo de configuración. |
| Archivos | `integrations/n8n/workflows/crm-crisp-datos-crm.json`; para `workflow de integración de Crisp existente`: respaldo saneado previo, JSON resultante y nota del cambio en `exportación externa del workflow de Crisp (no incluida)`. |
| Importación y configuración | Importar inactivo → asignar credenciales → configurar `CRM_BASE_URL` → probar → añadir el nodo de delegación en `workflow de integración de Crisp existente` → reexportar y sanear. Rollback: restaurar el respaldo de `workflow de integración de Crisp existente`. Solo con autorización. |
| Pruebas sintéticas | n8n local con simuladores de la `meta` de Crisp y de la API del sistema de origen: los 8 casos del contrato §1. |
| Pruebas reales controladas | Conversación de Crisp interna de prueba y cuenta interna de prueba → CRM de evaluación (etapa 2–3, §3.7). |
| Evidencia y aceptación | IDs de ejecución, respuestas `processed`/`duplicate`, oportunidad visible en la URL; AC-CRP-01–06. Sin datos personales en la evidencia. |

### 3.4 W2 — `CRM - Signup → CRM` (Sprint 010; conexión productiva en 014)

| Elemento | Definición |
|---|---|
| Evento | Execute Workflow Trigger con el elemento de signup completo que produce workflow de signup de origen (`server_emitted`). En el MVP lo dispara el mecanismo de prueba local (§3.6). |
| Origen → destino | Evento lógico `signup` (flujo de registro → signup de origen) → `POST {CRM_BASE_URL}/api/webhooks/signup`. |
| Transformaciones y validaciones | `user_id` → `external_account_id`; `fullname` → `name`; `company`, `email`, `phone`. Se descartan `utm_*`, `ip`, `useragent`, `fb`, `affil`. Sin `user_id`, no se envía. La fuente de `signed_up_at` no está verificada (P-06) y no se inventa; tratamiento de `sandbox` según P-13. |
| Autenticación | Igual que W1, con la credencial `CRM - Webhook Signup (<ambiente>)`. |
| Errores, reintentos e idempotencia | Igual que W1. Clave en el CRM: `signup:<external_account_id>`. |
| Archivos | `integrations/n8n/workflows/crm-signup.json` y propuesta documentada, **no ejecutada**, del nodo de enganche en workflow de signup de origen. |
| Pruebas sintéticas | Los 7 casos del contrato §2. |
| Pruebas reales controladas | Sprint 014, con una cuenta interna de prueba y autorización. |
| Aceptación | AC-SGN-01, AC-SGN-02. |

### 3.5 W3 — `CRM - Compra → CRM` (Sprint 010; conexión productiva en 014)

| Elemento | Definición |
|---|---|
| Evento | Execute Workflow Trigger con el elemento `compra-exitosa` que recibe el workflow de compra de origen. |
| Origen → destino | Evento lógico `compra-exitosa` → `POST {CRM_BASE_URL}/api/webhooks/purchase`. |
| Transformaciones y validaciones | `saleId` → `sale_id`; `status` = `confirmed` si `suspiciousSale` y `manualReviewSale` son `false`, si no `pending_review` (regla por confirmar, P-07); `total` → `amount` como cadena; `user.id` → `external_account_id`; `user.email` → `email`. `currency` y `occurred_at` no están verificados (P-07) y no se inventan: el CRM aplica las reglas del contrato §3. |
| Autenticación | Igual que W1, con la credencial `CRM - Webhook Compra (<ambiente>)`. |
| Errores, reintentos e idempotencia | Igual que W1; un 400 por importe o moneda ausentes no se reintenta. Clave: `purchase:<sale_id>:<status>`. |
| Archivos | `integrations/n8n/workflows/crm-compra.json` y propuesta documentada, **no ejecutada**, del nodo de enganche en el workflow de compra de origen. |
| Pruebas sintéticas | Los 16 casos del contrato §3. |
| Pruebas reales controladas | Sprint 014, con una compra de una cuenta interna de prueba; verificar antes cómo trata el workflow de compra de origen `sandbox` (solo procesa `sandbox == false`). |
| Aceptación | AC-PUR-01–03 vía n8n; el resto de AC-PUR en los Sprints 007 y 009. |

### 3.6 Prueba independiente de workflows con Execute Workflow Trigger

Un workflow con Execute Workflow Trigger no se puede invocar por HTTP directamente. **El Sprint 006 debe verificar, antes de construir W1**, un mecanismo local y reproducible que no toque n8n productivo:

- n8n en Docker local, con la **misma versión** que la instancia productiva (N-1), definido en `integrations/n8n/test/`.
- Un workflow de prueba **solo local** (`CRM - Pruebas | Emisor <W>`) con trigger Webhook que reenvía el cuerpo al workflow probado mediante «Execute Workflow»; nunca se importa en producción.
- Simuladores locales de la `meta` de Crisp y de la API del sistema de origen, con fixtures sintéticos.
- Scripts que importan los JSON en el n8n local, ejecutan los casos del contrato y comparan las respuestas del CRM.
- Si el mecanismo no funciona en la versión instalada, el sprint se detiene y se propone una alternativa antes de continuar.

### 3.7 Estrategia de pruebas con datos reales

| Etapa | Entorno | Datos | Autorización |
|---|---|---|---|
| 0 | n8n local + simuladores + CRM local | Sintéticos | Ninguna |
| 1 | n8n local → CRM de evaluación | Sintéticos | Despliegue autorizado |
| 2 | Workflow `CRM -` importado **inactivo** en la instancia productiva y ejecutado manualmente → CRM de evaluación | Conversación y cuenta **internas de prueba** | responsable del producto (P-05) |
| 3 | `workflow de integración de Crisp existente` con delegación activa; el botón se pulsa solo en conversaciones internas de prueba | Conversaciones **internas de prueba** | responsable del producto (P-05) |

- El CRM de evaluación **no recibe datos reales de clientes**. Abrir el botón a conversaciones de clientes requiere una decisión posterior sobre el entorno productivo del CRM.
- La evidencia contiene solo IDs de ejecución, hashes de claves y capturas sin datos personales. Nada real se copia al repositorio, fixtures, prompts ni logs.

### 3.8 Controles sobre los archivos JSON

- Saneado obligatorio: sin `pinData`, `staticData` ni datos de ejecución; sin tokens, URLs firmadas ni valores de credenciales (solo referencias por nombre).
- Comprobación automática en CI: rechaza JSON con `pinData`, nombres sin el prefijo `CRM -` (salvo `existing/`) o patrones de secretos y correos.
- `integrations/n8n/README.md`: versión de n8n compatible, importación, configuración, pruebas, rollback y reexportación.

### 3.9 Investigaciones previas (solo lectura o local)

| ID | Pendiente | Sprint |
|---|---|---|
| P-04 | Payload real del trigger de `workflow de integración de Crisp existente` y de `crm_info` (operador, timestamp, ID de evento), sin copiar valores | Antes de 006 |
| N-1 | Versión de n8n de la instancia productiva y disponibilidad de Variables o `$env` | 006 |
| P-15 | Firma HMAC del cuerpo exacto con el nodo Crypto | 006 (local) |
| N-2 | Configuración de reintentos que excluya los 4xx | 006 |
| N-3 | Credencial y ruta para la API del sistema de origen: llamada directa (recomendada, para no depender de un workflow existente) o proxy de datos de origen; riesgo L2 | 008, con P-05 |
| P-06, P-07, P-13 | Fecha efectiva de signup y compra, moneda, semántica de `total`, `sandbox` | Antes de 014 |

## 4. Riesgos y autorizaciones externas

| ID | Pendiente | Responsable | Bloquea | Riesgo |
|---|---|---|---|---|
| P-10 | Autorización individual de cada despliegue. **Hosting resuelto (2026-10-31/11-01):** Render Free con Docker, despliegue manual y autodeploy desactivado ([runbook](../operations/render-evaluacion.md)); Vercel Hobby y Workers Free descartados | responsable del proyecto | Cada despliegue | Medio |
| P-11 | Acceso efectivo de responsable del producto al repositorio | responsable del proyecto | D1 | Medio |
| P-01, P-17 | Cinco correos y roles (definidos el 2026-10-28; se cargan fuera de Git); SMTP propio para confirmación y recuperación | responsable del proyecto / quien administre el DNS | 002 | Alto (ruta crítica) |
| P-18 | Supabase Auth autoalojado (GoTrue) en Docker Compose, demostrado. **Pospuesto (D-8 del 013, 2026-11-11):** compatibilidad probada; CRM sin Auth portable y probado en VM limpia | Agente | Posterior al MVP | Medio |
| P-05 | Modificar y activar `workflow de integración de Crisp existente`; importar workflows `CRM -` en la instancia productiva; lecturas de la API del sistema de origen (L2) | responsable del producto | 008 | Alto (D11) |
| P-04 | Payload real de `crm_info` | Inspección autorizada | 006 | Medio |
| P-15 | Variante HMAC o token | Agente | 005–006 | Bajo |
| P-09 | Retención de payloads minimizados | responsable del proyecto | 005 | Bajo |
| QA F-02, F-06, F-07 | Hallazgos del QA del pull request cuya descripción y evidencia **no están en el repositorio**. Permanecen pendientes hasta recuperar su evidencia; no se describen ni se marcan como resueltos. | responsable del proyecto | Ninguno (seguimiento) | Bajo |
| P-12 / diseño | Mockup aprobado del pipeline y del detalle de oportunidad (design-system §10); variantes del logo y tokens faltantes | responsable del proyecto / diseño | 003 | Medio |
| P-06, P-07, P-13 | Origen y semántica de signup y compra | responsable del proyecto / backend | 014 | Medio |
| Plazo | Margen reducido frente al D15 | responsable del proyecto | Todos | Medio |

**Consultas técnicas a responsable del producto:** 0 de 3 usadas (PRD-OPE-006). La solicitud de P-05 se redacta para aprobación de responsable del proyecto antes del Sprint 005; está pendiente determinar si cuenta como consulta técnica.

## 5. Recomendaciones `R-*` que requieren decisión por sprint

| Sprint | Recomendaciones |
|---|---|
| 002 | R-15 (duración de sesión), R-16 (tabla de permisos) |
| 003 | R-01 (etapas), R-02 (transiciones), R-06 (identidad), R-13 (sin borrado físico), R-19 (E.164) |
| 004 | R-03 (seguimiento registrado), R-04 (límites temporales), R-05 (solo abiertas), R-12 (actividades inmutables), R-17 (cálculo sin tareas programadas) |
| 005 | R-18 (rutas de webhooks); P-09 (retención) |
| 011 | R-09 (conversión), R-11 (primer contacto) |

## 6. Alcance detallado del Sprint 001 — Infraestructura de evaluación

> **Histórico:** las referencias a Vercel de esta sección se sustituyeron por Render Free ([runbook](../operations/render-evaluacion.md)). No ejecutar los pasos de Vercel.

**Objetivo:** primera versión web pública en Vercel, conectada a Supabase de evaluación, sin exponer información interna.

**Trazabilidad:** PRD-PLA-002, PRD-PLA-003 (base de datos), PRD-RNF-005; DC-01, DC-02; AC-OPS-01 (parcial); ADR-001.

### A. Preparar (agente, rama `feature/001-infra-evaluacion`)

1. **F-03:** `scripts/migrate.mjs` resuelve rutas desde la raíz del proyecto y termina con código distinto de cero si no encuentra el journal esperado; prueba de regresión.
2. **F-01:** la prueba de persistencia del smoke de Compose recrea el contenedor de base de datos (`down` sin `-v` y `up`) en lugar de solo reiniciarlo.
3. **F-02, F-06, F-07:** se mantienen pendientes de recuperar evidencia; no se tratan en este sprint salvo que se aporte su descripción verificable.
4. **Cliente de base de datos para el pooler de Supabase:** opción por variable de entorno para `prepare: false` y `max` reducido en serverless; prueba de integración contra pgbouncer local en modo transacción (Compose), sin tocar Supabase.
5. **`GET /api/health/db`:** `SELECT 1` con timeout corto.
6. **Exposición mínima en la URL pública:**
   - `/api/health` y `/api/health/db` responden solo un estado genérico (`ok` / `unavailable`); sin host, nombre de base de datos, versión de PostgreSQL, variables de entorno, rutas, trazas ni mensajes de error internos.
   - Se revisa si `APP_VERSION` debe seguir expuesto; si no aporta a la operación, se retira de la respuesta pública.
   - Sin datos de negocio ni credenciales en páginas, respuestas, cabeceras o mapas de código fuente públicos; se desactiva la cabecera `X-Powered-By`.
   - Pruebas automatizadas que verifican la forma exacta de las respuestas y la ausencia de datos internos, incluido el caso de base de datos caída.
7. **`docs/operations/despliegue-evaluacion.md`:** inventario de variables por ambiente (sin valores), soporte de Node 24 en Vercel por verificar, método de despliegue manual sin activar los automáticos, verificación posterior, rollback (promover el despliegue anterior), aplicación explícita de migraciones y registro de cuotas verificadas en la documentación oficial vigente (ADR-001, criterio 4).
8. **P-11:** verificación de solo lectura del permiso efectivo de responsable del producto en el repositorio.

### B. Ejecutar (responsable del proyecto, con autorización individual)

- Configurar variables en Vercel y ejecutar el despliegue manual autorizado.
- El agente verifica `/`, `/api/health` y `/api/health/db` en la URL y registra la evidencia, incluida la ausencia de información interna.
- No se cambia la configuración de Vercel salvo lo expresamente autorizado.

**Fuera de alcance:** autenticación, tablas de negocio, despliegues automáticos, migraciones en Supabase.

**Pruebas:** lint, typecheck, unitarias, integración con pgbouncer, build, E2E, smoke de Compose y CI.

**Criterios de cierre:** URL pública operativa; endpoints de salud sin información interna verificados; F-03 y F-01 corregidos con prueba; CI en verde; evidencia registrada.

**Decisiones necesarias:** P-10. No aplica ninguna `R-*`.

**Estimación:** supervisión 2–3 h; agente S–M; ~1 día.

## 7. Alcance detallado del Sprint 002 — Autenticación y estructura visual

**Objetivo:** solo las personas de la allowlist se registran y acceden (correo y contraseña con Supabase Auth, DC-05 rev. 2); sesiones revocables; rutas protegidas en servidor; interfaz base con la identidad del sistema de origen.

**Trazabilidad:** PRD-RNF-001, PRD-PLA-003; DC-05, DC-08, DC-15; ADR-004; AC-AUTH-01–05; pruebas negativas de [auth §9](../specs/auth-email-allowlist.md#9-pruebas-negativas-obligatorias). **Revisión del 2026-10-28:** los pasos 1–7 se sustituyen por las fases 1b, 1c y 2 de [la PoC](poc/cloudflare-workers-auth.md#decisión-de-arquitectura); el paso 8 (estructura visual) no cambia.

### Pasos (checkpoint entre autenticación y estructura visual)

1. **Prueba acotada de P-16 (máximo 1 h):** Auth.js con `@auth/drizzle-adapter` sobre Next 16.4 y drizzle-orm 0.45, incluido el primer login de un usuario preaprovisionado. Si falla, detenerse y decidir entre fijar versiones o un adaptador mínimo propio (ADR-004).
2. **Migración 0001:** `users`, `accounts`, `sessions`, `access_log`; SQL revisado en el PR; aplicada en local. En Supabase la aplica responsable del proyecto con autorización.
3. **Callback `signIn`:** `email_verified` → `hd corresponde al dominio administrado por la organización` → allowlist con usuario activo → vínculo o coincidencia de `google_sub`. Sin alta automática; página de acceso denegado genérica; motivo en `access_log`.
4. **Sesiones en base de datos** (duración según R-15), cierre de sesión y función de desactivación que borra las sesiones.
5. **Autorización en servidor:** `requireUser()`, `requireRole("admin")` y primera barrera en middleware/proxy según Next 16; 401 sin sesión, 403 sin rol u `Origin` ajeno; permisos según R-16.
6. **Script de aprovisionamiento:** primer `admin` desde variable de entorno; alta y desactivación de usuarios sin correos en el repositorio.
7. **Pruebas:** unitarias de claims con perfiles sintéticos (Gmail, otro Workspace, `hd` ausente, `email_verified=false`, fuera de allowlist, inactivo, `sub` distinto); integración (revocación, 401/403, `Origin`, `users` sin cambios al rechazar); E2E (redirección sin sesión); flujo con Google real manual por ambiente (D).
8. **Estructura visual:** tokens de [design-system](../architecture/design-system.md) en `@theme` de Tailwind 4; Outfit e Inter con `next/font` (autoalojadas en el build); logo oficial copiado a `public/brand/` sin modificar el original; cabecera con usuario, rol y cierre de sesión; navegación solo con lo existente; páginas de login y acceso denegado; checklist del design-system §9.
9. **Documentación:** variables `AUTH_*` sin valores en `.env.example` y configuración por ambiente.

### Ejecutar (responsable del proyecto, con autorización individual)

Histórico (Google OAuth y Vercel, sustituidos por DC-05 rev. 2 y Render): crear clientes OAuth, cargar variables en Vercel, aplicar la migración y desplegar. El procedimiento vigente lo definirá el plan del Sprint 002 (`sprints/sprint-002.md`), junto con el [runbook de Render](../operations/render-evaluacion.md).

**Fuera de alcance:** interfaz de administración de usuarios (Sprint 012) y funciones de negocio.

**Decisiones necesarias:** P-01, P-17, P-18, R-15, R-16 (P-02, P-03 y P-16 quedan obsoletos por DC-05 rev. 2).

**Estimación:** supervisión 3.5–5 h (incluye configuración de Supabase Auth y SMTP); agente L; ~2 días.

## 8. Mantenimiento de este plan

- Al cerrar cada sprint se actualizan aquí su estado, la evidencia enlazada y la reestimación de los siguientes.
- Tabla de seguimiento. La fecha de finalización se registra solo con evidencia: PR fusionado con autorización y resultado comprobable en la URL desplegada.

| Sprint | Hito asociado | Fecha objetivo | Fecha de finalización | Estado | Evidencia |
|---|---|---|---|---|---|
| 001 | D1 | 2026-11-02 | — | pull request fusionado; desplegado en Render Free; pendiente P-11 (acceso de responsable del producto) | [sprint-001.md](sprints/sprint-001.md), [evidencias](../testing/sprint-001-evidence.md) |
| 002 | D3 | 2026-11-04 | — | Plan aprobado; pull request fusionado (`0bab896`, CI en verde); desplegado LIVE en Render (`0bab896`, confirmado); validación visual manual pendiente; D3 con la cuenta de responsable del producto pendiente de P-01, P-11 y P-17 | [sprint-002.md](sprints/sprint-002.md), [evidencias](../testing/sprint-002-evidence.md) |
| 003 | D7 | 2026-11-10 | 2026-11-02 | pull request fusionado (`c11df8e`, CI 4/4); `0002` y permisos aplicados en Supabase (`supabase-project-placeholder`, check OK); desplegado en Render (`c11df8e`, live); S003-AC-14 validado por responsable del proyecto y comprobado en PostgreSQL. Pendiente: S003-AC-15 y D7 con la cuenta de responsable del producto (Sprint 004, P-01, P-11, P-17) | [sprint-003.md](sprints/sprint-003.md), [evidencias](../testing/sprint-003-evidence.md) |
| 004 | D7 (parcial) y D11 (abandonadas en la URL) | 2026-11-10 / 2026-11-17 | — | Plan aprobado (pull request, `0a42fce`); implementación en PR desde `feature/004-seguimientos`, pendiente de revisión, merge y fase B (`0003` y despliegue con autorización) | [sprint-004.md](sprints/sprint-004.md), [evidencias](../testing/sprint-004-evidence.md) |
| 005 | D11 | 2026-11-17 | — | Plan creado; receptor idempotente de Crisp en preparación/ejecución autónoma | [sprint-005.md](sprints/sprint-005.md) |
| 006–008 | D11 | 2026-11-17 | — | Pendientes; W1 local y activación controlada de Crisp según P-05 | —
| 009–013 | D15 | 2026-11-23 | — | Sprint 013 cerrado; evidencia y cierre registrados en main. | [sprint-013-evidence.md](../testing/sprint-013-evidence.md) |
| 014 | Integración Signup/Purchase y D15 | 2026-11-23 | — | Implementado en `main` (2026-11-18): backend de revisión de compras y W2/W3 fail-closed (#60, #69), «Compras por validar» (#70), pulido de interfaz T1–T10 (#71–#74) y bloque 5 (T11 + T5, PR pendiente). Render `live` = `0887fe9` (hasta #70); falta el despliegue consolidado autorizado. Solo datos sintéticos; workflows de signup y compra de origen sin conectar, pendientes de la autorización de responsable del producto. | [sprint-014.md](sprints/sprint-014.md), [checkpoint](../project-state/checkpoint.md) |

- Los planes detallados de cada sprint se guardan en `docs/planning/sprints/sprint-NNN.md`; se ejecutan autónomamente cuando el alcance está cubierto por este plan y la política de autonomía.
- Un cambio de alcance o de secuencia requiere aprobación explícita de responsable del proyecto.
