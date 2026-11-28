# Sprint 014 — Integración de Signup y Compra reales

**Estado:** planificación revisada; sin ejecutar. El Sprint 014 es posterior al MVP 001–013. Este plan no autoriza cambios en n8n productivo, Render, Supabase alojado, secretos ni sistemas del sistema de origen. No se modifican ni activan workflow de signup y compra de origen, workflow de compra normal, workflow de suscripción, workflow de revisión de compra, workflow de registro de cuenta de origen, router de eventos de Crisp de origen o ruta alternativa de signup sin las autorizaciones correspondientes.

**Base:** `main` @ `d4ac112` (2026-11-12).
**Objetivo:** conectar Signup (workflow de signup de origen) y Purchase (workflow de compra de origen) con los receptores existentes del Mini CRM mediante W2/W3 versionados, con aislamiento de datos, idempotencia, revisión de compras y rollback seguro.

## 1. Objetivos y límites

- Integrar altas reales de workflow de signup de origen con `POST /api/webhooks/signup`.
- Integrar compras procesadas por el workflow de compra de origen con `POST /api/webhooks/purchase`.
- Diferenciar créditos/mensajes y suscripciones.
- Registrar compras sospechosas o con revisión manual como pendientes; permitir su confirmación posterior sin duplicar la transacción.
- Reutilizar identidad, atribución, indicadores y reglas de oportunidades existentes.
- Evitar que fallos o latencia del CRM bloqueen los workflows del sistema de origen.

Fuera de alcance: cambios en cobros/saldos/productos, reembolsos/contracargos, conciliación de ventas sin evento, conversión de monedas, cambios en workflow de registro de cuenta de origen/router de eventos de Crisp de origen/ruta alternativa de signup, un módulo financiero nuevo y envío de datos reales de clientes a evaluación.

## 2. Fuentes y hechos disponibles

### 2.1 Topología conocida

| Workflow | Función | Tratamiento |
|---|---|---|
| workflow de signup de origen | Signup / alta | Origen previsto para W2 |
| Workflow de compra de origen | Flujo de compra | Origen previsto para W3; clasifica y enruta compras |
| workflow de compra normal | Compra exitosa de mensajes/créditos | Rama de compra normal |
| workflow de suscripción | Venta exitosa de suscripción | Rama de suscripción |
| workflow de revisión de compra | Flujo de compra sospechosa/revisión | No modificar; conservar su comportamiento |

W3 debe engancharse en el workflow de compra de origen después del filtro sandbox y antes del ruteo a workflow de compra normal/workflow de suscripción/workflow de revisión de compra para observar tanto compras normales como pendientes. La ubicación exacta requiere inspección de la exportación actual. Para Signup se debe verificar si ruta alternativa de signup desemboca en workflow de signup de origen o constituye otra vía.

### 2.2 Ejemplos reales compartidos

Los ejemplos de ejecución compartidos por responsable del proyecto muestran:
- Créditos: `sale = Outbound`, categoría `Credits`.
- Suscripción: `sale = Inbound`, categoría `Suscriptions`.
- Un ejemplo con `success = true` y `suspiciousSale = true`.

Campos observados: `saleId`, `ticket`, `user.id`, `user.email`, `user.name`, `user.phone`, `sale`, `itemsProduct`, `subtotal`, `tax`, `total`, `discount`, `paymentMethod`, `success`, `sandbox`, `suspiciousSale`, `manualReviewSale`, `isAutocharge`.

Los ejemplos no cierran formalmente:
- semántica/formato fiscal de `total` (la moneda MXN fija ya está decidida);
- timestamp efectivo de compra;
- unicidad y estabilidad global de `saleId`;
- semántica de `success` y banderas de riesgo;
- correspondencia entre `user_id` de Signup y `user.id` de Purchase.

No convertir monedas ni fabricar timestamps con la hora de ejecución. El dominio de este CRM es México: el backend asigna/valida MXN como moneda fija.

### 2.3 Reglas de responsable del producto ya implementadas: reutilizar

- **Oportunidad vencida:** su próxima fecha de contacto ya pasó.
- **Oportunidad abandonada:** sin seguimiento registrado en 14 días.
- **Venta atribuible:** compra de un contacto que tenía una oportunidad registrada antes de la fecha de compra.

Vencimiento/abandono se calculan en SQL en el módulo existente (Sprint 004; modelo de datos §5). Atribución utiliza DC-12/DC-13 y el flujo transaccional existente (Sprint 007/009; modelo de datos §6). No reimplementar ni cambiar su semántica en 014.

## 3. Decisiones funcionales aprobadas por responsable del proyecto

| ID | Decisión | Regla |
|---|---|---|
| D-014-01 | Compra confirmada atribuible | Registrar venta y cerrar como Ganada la oportunidad abierta elegible según DC-12/DC-13. |
| D-014-02 | Compra confirmada sin oportunidad elegible | Registrar venta sin crear oportunidad artificial. |
| D-014-03 | Compra sospechosa o con revisión manual | Registrar como pendiente de validación; excluir de ventas confirmadas e indicadores; no cerrar oportunidad. |
| D-014-04 | Pendiente posteriormente confirmada | Actualizar la misma transacción; no crear otra venta ni duplicar actividades/atribución. |
| D-014-05 | Oportunidad perdida | La compra puede quedar visible/atribuida según reglas actuales, pero no reabre ni cambia la etapa (AC-PUR-06). |
| D-014-06 | Sandbox | Sin efectos comerciales reales ni impacto en indicadores (detalle operativo en D-014-10). |
| D-014-07 | Duplicados | No duplicar ventas, atribuciones ni cambios de etapa. |
| D-014-08 | Confirmación administrativa | Un administrador puede confirmar manualmente una compra pendiente desde el CRM; la operación exige los datos obligatorios verificados y ejecuta la atribución de forma atómica. |
| D-014-09 | Rechazo administrativo | Un administrador puede rechazar manualmente una compra pendiente, con motivo obligatorio, actor y fecha. El rechazo no genera venta confirmada, atribución ni actividad comercial de cierre. |
| D-014-10 | Sandbox de compra | Descartar antes de resolver/crear contacto o venta; responder de forma idempotente sin efectos comerciales ni métricas. |
| D-014-11 | `success=false` | Ignorar como resultado comercial: no crear ni actualizar ventas, contactos, atribuciones ni actividades comerciales. Aceptar/idempotentizar el evento para evitar reintentos inútiles y conservar solo la traza técnica mínima, sin payload sensible. |
| D-014-12 | Reparación de fecha efectiva | Si una venta confirmada quedó registrada sin `occurred_at`, un reenvío de la misma `sale_id` con fecha válida puede completar ese campo y ejecutar atribución una sola vez sobre la misma venta. Nunca sustituirlo por hora de recepción.

Una compra pendiente no es una venta confirmada. El estado de compra y el estado de oportunidad son conceptos distintos.

### 3.1 Reglas operativas derivadas de D-014-08 a D-014-12

- La revisión manual se limita a usuarios con `requireAdmin`. La API debe rechazar roles user y registrar actor/fecha.
- Confirmar exige importe y fecha efectiva válidos. Si faltan, el admin puede capturarlos solo con evidencia verificable y registrar su procedencia en `review_note`; no puede estimarlos. La moneda es MXN fija por D-014-14: no se captura manualmente.
- Rechazar exige motivo no vacío. La compra rechazada queda en estado terminal para la automatización ordinaria; un evento posterior del origen que intente confirmarla no la reactiva silenciosamente y debe quedar en revisión técnica para resolución administrativa.
- Las acciones de confirmar/rechazar usan actualización condicional (`WHERE status = 'pending_review'`) dentro de una transacción. Si otra acción ganó la carrera, devolver conflicto explícito sin duplicar atribución.
- Confirmación manual reutiliza la misma función de atribución DC-12/DC-13 y la misma venta; no crea una oportunidad artificial ni reabre una perdida.
- Registrar `reviewed_by`, `reviewed_at` y `review_note` en columnas de `sales` (D-014-15). El MVP permite una resolución terminal por compra; no implementar una tabla `sale_reviews` ni historial multi-revisión.
- Sandbox se filtra en backend antes de resolver identidad; responder `ignored` sin persistir ni siquiera una fila de evento (D-014-16). La repetición sigue siendo inocua porque no produce efectos.
- `success=false` es un no-op comercial reconocido e idempotentizado con traza técnica mínima (D-014-11); no crear contacto ni venta. Si `success` está ausente, conservar temporalmente el comportamiento legacy, sin relajar las demás validaciones (D-014-17).
- Reparación de fecha: solo completar `occurred_at` nulo de la misma venta cuando la nueva entrega corresponde al mismo `sale_id`, está confirmada, y no contradice importe/moneda/identidad. La reparación y atribución son atómicas. Si la venta ya fue rechazada, si hay conflicto de datos o ya fue atribuida, no modificar silenciosamente: enviar a revisión.
- La clave de evento puede seguir distinguiendo estados; la unicidad de `sales.external_sale_id` protege la transacción. La reparación no debe quedar bloqueada como `duplicate` antes de evaluar si la venta existente necesita completar la fecha.

## 4. Contrato y procesamiento

### 4.1 Envoltura

Reutilizar el contrato común existente en `docs/specs/03-contratos-integracion.md`: `schema_version`, `event_type`, `event_id`, `occurred_at`, `source`, `data`. No crear envoltura paralela ni cambiar endpoint sin demostrar incompatibilidad.

### 4.2 Signup

W2 adapta la forma real de workflow de signup de origen al contrato existente de `POST /api/webhooks/signup`. Campos observados: `user_id`, `fullname`, `company`, `email`, `phone`, confirmaciones, UTM y `sandbox`.

Bloqueos: S-1 fecha efectiva; S-2 sandbox; S-3 cobertura de ruta alternativa de signup; S-4 punto seguro de enganche en workflow de signup de origen. No usar la hora de ejecución como fecha de alta sin decisión formal.

### 4.3 Compra

W3 adapta el evento del workflow de compra de origen a `POST /api/webhooks/purchase`.

| Concepto | Campo candidato |
|---|---|
| ID externo de transacción | `saleId` (unicidad por confirmar) |
| Referencia secundaria | `ticket` |
| ID externo de cliente | `user.id` (correspondencia por confirmar) |
| Identidad | `user.email`, `user.phone`, `user.name` |
| Tipo/categoría | `sale` + `itemsProduct[].category` |
| Producto | `itemsProduct[]` |
| Importe | `subtotal`, `tax`, `total`, `discount` |
| Pago | `paymentMethod`, `isAutocharge` |
| Riesgo | `suspiciousSale`, `manualReviewSale` |
| Ambiente/resultado | `sandbox`, `success` |

El dominio de negocio es México y la moneda es MXN fija (D-014-14): W3 no necesita solicitar/enviar una moneda variable y la UI no repite la etiqueta de moneda en cada importe. El backend mantiene el campo de moneda existente por compatibilidad de datos y lo fija/valida como MXN; si llega una moneda explícita distinta, se envía a revisión, sin conversión. C-2/C-3 siguen bloqueando compras confirmadas hasta verificar formato/semántica de `total` y fecha efectiva.

### 4.4 Clasificación

El backend valida las banderas y campos, no confía solo en n8n:
- sandbox: sin efectos comerciales;
- sospechosa o revisión manual: `pending_review`;
- confirmada: solo con semántica de origen verificada, sin `success=false`, sin banderas de riesgo/revisión y con importe y fecha efectiva válidos; `success` ausente conserva temporalmente el comportamiento legacy; MXN es fijo por dominio;
- `success=false`: no-op comercial reconocido e idempotentizado; sin venta ni efectos de CRM;
- payload contradictorio/incompleto: error explícito, sin efectos parciales;
- transición posterior `pending_review → confirmed`: actualizar la venta existente de forma transaccional.

La revisión manual debe registrar quién y cuándo resolvió la compra. Primero auditar si Administración y el modelo actual ya permiten esa operación; ampliar solo si hay brecha demostrada.

### 4.5 Idempotencia e identidad

- Confirmar que `saleId` es estable y único antes de usarlo como clave de transacción; `ticket` es referencia secundaria.
- Separar identidad de transacción de identidad de evento: una misma venta puede emitir eventos distintos al cambiar de pendiente a confirmada.
- Revisar `sales.external_sale_id` y el contrato actual: una clave por estado que permita duplicar ventas no es aceptable; una clave por evento que impida la transición tampoco.
- Repetir el mismo evento devuelve `duplicate`; transición legítima actualiza la misma venta.
- Resolver primero con ID externo verificado. Correo/teléfono siguen reglas de identidad actuales; no fusionar contactos ambiguos.

### 4.6 Atomicidad

Confirmación, vínculo con contacto, atribución, cierre de oportunidad abierta y actividades deben ejecutarse atómicamente en PostgreSQL, reutilizando DC-12/DC-13 y servicios existentes.

## 5. UX/UI, administración de compras y estados de carga

El sprint debe incluir diseño y validación de la experiencia de revisión de compras, pero no asumir que la vista actual de Administración de eventos ya resuelve la revisión de ventas. Son conceptos distintos:

- `integration_events.status = needs_review`: evento de integración que requiere diagnóstico/seguimiento técnico.
- `sales.status = pending_review`: compra registrada que aún no está confirmada comercialmente.

### 5.1 Auditoría UX/UI antes de implementar

1. Revisar `docs/architecture/design-system.md` y `docs/architecture/ux-ui-language.md` como fuentes de diseño obligatorias.
2. Inspeccionar las vistas actuales de Administración, detalle de venta/contacto/oportunidad y componentes reutilizables.
3. Determinar si ya existe una acción segura para aprobar/rechazar una compra pendiente, con permisos y auditoría. No duplicar la pantalla de fallos de integración.
4. Proponer flujo y prototipo de la lista/detalle de compras pendientes, acciones permitidas, confirmación y estados de resultado. responsable del proyecto revisa el UX/UI antes de implementar cambios de interfaz.

### 5.2 Requisitos de interfaz

- Mostrar importe, tipo de compra, fecha efectiva, referencia externa y motivo/indicadores de revisión cuando estén disponibles. No mostrar selector ni etiqueta repetida de moneda: el CRM opera exclusivamente en MXN.
- Separar visualmente estado de la compra y etapa de la oportunidad. Una compra pendiente no debe parecer una venta ganada.
- Las acciones de confirmar/rechazar deben tener permisos explícitos, confirmación de acción, registro de actor/fecha y protección contra doble envío/concurrencia.
- No permitir que una acción de revisión cambie manualmente la etapa de una oportunidad fuera de DC-12/DC-13.
- La vista debe contemplar carga, vacío, error, sin permisos y operación exitosa.

### 5.3 Skeleton loading

Usar skeletons solo para contenido que realmente está cargando y cuya estructura ya se conoce: filas de tabla, tarjetas métricas y paneles/listas. Mantener dimensiones aproximadas para evitar layout shift; no mostrar skeleton en acciones individuales cuando basta un estado loading en el botón. Respetar movimiento reducido, contraste y semántica accesible; el skeleton no debe anunciar datos ni cifras ficticias. No añadir colores, sombras, radios o tokens nuevos: reutilizar el design system existente. Documentar una propuesta de patrón en el PR de implementación y solicitar revisión de responsable del proyecto antes de estandarizarlo globalmente.

## 6. Arquitectura n8n y seguridad

- W2 `CRM - Signup → CRM` y W3 `CRM - Compra → CRM` se versionan en `integrations/n8n/`.
- Construcción y pruebas iniciales en n8n local con fixtures sintéticos y PostgreSQL efímero.
- Enganche propuesto: un nodo Execute Workflow por origen, sin esperar al subworkflow; validar en la versión instalada que el fallo al iniciar no bloquea el origen.
- Conservar `enabled`, `allowed_user_ids` y filtro sandbox. Por defecto, deshabilitado o limitado a cuentas internas.
- W3 se engancha después de sandbox y antes del ruteo para captar confirmadas y pendientes.
- Secretos por ambiente, nunca en JSON versionados/logs.
- No versionar exportaciones completas de los workflows de signup y compra de origen: pueden contener tokens. Guardarlas fuera del repo y documentar solo nodo, posición, configuración no secreta y SHA-256 del archivo sanitizado.
- No enviar datos reales a evaluación. El destino de evaluación queda autorizado solo para datos sintéticos. No conectar datos reales; cualquier activación productiva requiere decisión y autorización separadas de responsable del producto.

## 7. Bloqueos y decisiones externas

| ID | Pendiente | Evidencia/decisión | Bloquea |
|---|---|---|---|
| S-1 | Fecha efectiva Signup | Campo real de workflow de signup de origen o decisión formal alternativa | Signup real |
| S-2 | Sandbox Signup | Confirmar semántica/filtro | Signup real |
| S-3 | Ruta alternativa de signup | Confirmar si desemboca en workflow de signup de origen o es vía adicional | Cobertura Signup |
| S-4 | Punto de enganche workflow de signup de origen | Exportación actual, solo lectura | Conexión workflow de signup de origen |
| C-1 | Moneda | Cerrado por D-014-14: MXN fija; no hay conversión ni captura manual. Si el origen declara otra moneda, revisión técnica. | Cerrado |
| C-2 | Importe | Tipo/formato, impuestos incluidos, precisión | Compra confirmada |
| C-3 | Fecha efectiva compra | Timestamp real del workflow de compra de origen | Atribución |
| C-4 | Estado | Semántica de success y banderas | Clasificación |
| C-5 | Recargas automáticas | Cerrado: `isAutocharge=true` cuenta como venta cuando la operación esté confirmada/exitosa; conserva tipo de operación para segmentar métricas y aplica idempotencia/atribución normal. | Cerrado |
| C-6 | Sandbox compra | Verificar filtro/valor | Conexión del workflow de compra de origen |
| C-7 | Punto de enganche del workflow de compra de origen | Exportación actual y posición | Conexión del workflow de compra de origen |
| G-1 | Destino inicial de pruebas | Evaluación solo con datos sintéticos; prohibido enviar datos reales. Producción requiere autorización separada de responsable del producto y destino aprobado. | Cerrado para pruebas sintéticas; producción bloqueada |
| G-2 | Autorización responsable del producto | Aprobación explícita para modificar workflows de signup y compra de origen | Cambios productivos |
| G-3 | Exportaciones W2/W3 | Reexportar y comparar con JSON versionado | Importación |
| G-4 | Credenciales destino | Definir por ambiente, sin secretos en repo | Conexión |

Los ejemplos reducen incertidumbre sobre la forma de los payloads. C-1 queda cerrado por D-014-14. Siguen abiertos C-2 (semántica/formato de `total`), C-3 (timestamp efectivo) y la semántica positiva de confirmación de C-4. `success=false` y la ausencia temporal de `success` quedan definidos por D-014-11 y D-014-17. `isAutocharge=true` cuenta como venta (C-5 cerrado). La autorización de responsable del producto sigue siendo un bloqueo independiente para tocar workflows de signup y compra de origen productivos.

## 8. Fases y tareas para Claude Code

### Fase 0 — Auditoría de solo lectura

1. Leer `CLAUDE.md`, política de autonomía, contratos, ADR-003, modelo de datos y planes/evidencias 007, 009, 010 y 013.
2. Inspeccionar endpoint purchase, servicios, esquema Drizzle, migraciones, identidad, atribución, actividades e indicadores.
3. Demostrar si el mismo `external_sale_id` puede pasar de `pending_review` a `confirmed` sin violar unicidad ni duplicar venta/atribución/actividad.
4. Inspeccionar W2/W3 y fixtures existentes; no editar workflows de signup y compra de origen/workflow de compra normal/workflow de suscripción/workflow de revisión de compra.
5. Entregar matriz capacidad/archivo/prueba/brecha/riesgo/propuesta mínima. Sin cambios funcionales.

### Fase 1 — Cerrar contrato

Resolver S-1–S-4, C-2–C-4, C-7 y correspondencia de IDs de cliente. C-1 y C-5 están cerrados. Evaluación solo sintética; G-2 bloquea producción. Actualizar contratos y fixtures sanitizados. Mantener G-2 como bloqueo para cambios productivos.

### Fase 2 — UX/UI de revisión (prototipo y aprobación)

1. Definir flujo de revisión de compras pendientes, estados y permisos.
2. Prototipar lista/detalle y estados carga/vacío/error/sin permisos/éxito.
3. Incorporar skeletons donde haya carga estructural; evitar placeholders que parezcan datos reales.
4. Validación de responsable del proyecto antes de implementar la UI.

### Fase 3 — Backend (tras aprobar auditoría y contrato)

Implementar solo brechas demostradas:
1. Filtrado backend de sandbox antes de resolver identidad.
2. No-op idempotente para `success=false`.
3. Reparación segura de `occurred_at` nulo sobre la misma venta.
4. Acciones admin para confirmar/rechazar `pending_review`, con motivo, actor, fecha, control de concurrencia y auditoría.
5. Atomicidad, pruebas de idempotencia/concurrencia y reutilización de DC-12/DC-13.

La migración para rechazo/revisión será aditiva y probada localmente. No desplegar ni aplicar migraciones alojadas sin autorización explícita.

### Fase 4 — W2/W3 locales

Adaptar payloads verificados; conservar interruptor, compuerta y filtro sandbox; no esperar al CRM; retry solo en 5xx/red, máximo 3 intentos con espera ≥5 s; probar estados, duplicados, reintentos e importación local.

### Fase 5 — Preparar enganche y rollback

Reexportar workflows de signup y compra de origen en solo lectura; documentar nodo y posición exactos; preparar cambio mínimo y rollback; verificar destino de datos y secretos; obtener autorización de responsable del producto.

### Fase 6 — Activación controlada (requiere autorizaciones)

Importar W2/W3 deshabilitados/compuerta interna; enganchar solo con autorización; probar cuentas internas; observar al menos un día; abrir compuerta únicamente con destino aprobado.

## 9. Criterios de aceptación

| ID | Criterio |
|---|---|
| AC-014-01 | Signup normalizado con fecha efectiva verificada |
| AC-014-02 | Compra de créditos con datos financieros verificados |
| AC-014-03 | Suscripción diferenciada de créditos |
| AC-014-04 | Sospechosa/revisión manual queda pendiente y fuera de métricas confirmadas |
| AC-014-05 | Pendiente → confirmada actualiza la misma venta |
| AC-014-06 | Repetición del mismo evento no duplica efectos |
| AC-014-07 | DC-12/DC-13 atribuye solo a oportunidad creada antes de compra |
| AC-014-08 | Oportunidad abierta atribuible pasa a Ganada atómicamente |
| AC-014-09 | Oportunidad perdida conserva etapa (AC-PUR-06) |
| AC-014-10 | Sin oportunidad elegible: venta sin oportunidad artificial |
| AC-014-11 | Sandbox no afecta métricas comerciales |
| AC-014-12 | Fallo del CRM no detiene origen y el reintento no duplica |
| AC-014-13 | Dashboard cuenta solo ventas confirmadas |
| AC-014-14 | No se envían datos reales a evaluación |
| AC-014-15 | Importación/rollback W2/W3 documentados y probados localmente |
| AC-014-16 | La revisión de `sales.pending_review` está diferenciada de `integration_events.needs_review` |
| AC-014-17 | El flujo UX/UI de revisión tiene permisos, auditoría, estados y aprobación de responsable del proyecto |
| AC-014-18 | Skeleton loading evita layout shift y no simula datos reales; respeta accesibilidad y movimiento reducido |
| AC-014-19 | Solo admin puede confirmar/rechazar compras pendientes; cada acción registra actor y fecha |
| AC-014-20 | Rechazo exige motivo y no genera atribución ni venta confirmada |
| AC-014-21 | Sandbox de compra se descarta en backend sin resolver/crear contacto ni afectar métricas |
| AC-014-22 | `success=false` se reconoce idempotentemente sin efectos comerciales |
| AC-014-23 | Reenvío con fecha completa una venta existente sin fecha y atribuye como máximo una vez |
| AC-014-24 | Rechazada no se reactiva silenciosamente por un evento posterior de confirmación |
| AC-014-25 | Admin puede completar importe/fecha faltantes solo con evidencia y deja constancia |
| AC-014-26 | MXN es la única moneda; no se pide ni muestra moneda repetida en UI |
| AC-014-27 | Auditoría usa columnas reviewed_by/reviewed_at/review_note; una resolución terminal |
| AC-014-28 | Sandbox se responde ignored sin persistir ninguna fila |
| AC-014-29 | success ausente mantiene compatibilidad legacy temporal; false no produce efectos comerciales |
| AC-014-30 | `isAutocharge=true` confirmado cuenta como venta y se atribuye con DC-12/DC-13 sin duplicar; el tipo de operación queda distinguible para métricas |

## 10. Matriz de pruebas

Créditos; suscripción; recarga automática exitosa (`isAutocharge=true`); recarga automática fallida/no confirmada; sospechosa; revisión manual; pendiente→confirmada por origen y admin; pendiente→rechazada por admin; reintento de confirmación tras rechazo; duplicado secuencial/concurrente; mismo saleId con estados distintos; sin oportunidad; oportunidad abierta; oportunidad perdida; sandbox; importe/fecha ausentes y captura admin con evidencia; moneda distinta de MXN; success ausente/false; sandbox sin persistencia; reparación de fecha en la misma venta; conflicto de identidad; CRM no disponible/reintento; origen no bloqueado.

Todas las pruebas usan datos sintéticos y PostgreSQL efímero. No ejecutar contra Supabase alojado ni workflows productivos.

## 11. Estimación

Estimación preliminar, a recalcular tras Fase 0:
- Auditoría y contratos: 2–3 h de supervisión.
- Backend y pruebas: agente M–L; 1–2 h de revisión.
- W2/W3 locales: agente M; 1–2 h de supervisión.
- Preparación de enganche/rollback: ~1 h de supervisión.
- Activación productiva: depende de responsable del producto y destino aprobado; no se estima como trabajo autónomo.

No comprometer fecha hasta cerrar contratos y destino. La documentación no cuenta como avance funcional.

## 12. Restricciones y definición de terminado

- PR de planificación: documentación solamente.
- No fusionar PR sin autorización expresa de responsable del proyecto.
- No tocar Supabase alojado, migraciones alojadas, Render, secretos ni n8n productivo durante planificación.
- No importar, activar, ejecutar ni modificar workflows productivos.
- No usar datos reales de clientes en evaluación.
- Cambios productivos requieren autorización explícita de responsable del producto y destino de datos aprobado.
- E2E con sesión se ejecuta localmente antes de fusionar cambios Auth/UI; `auth-e2e` no está en GitHub Actions por decisión de responsable del proyecto.
- Cerrar solo con criterios probados y resultado verificable en entorno autorizado.

## 13. Estado al 2026-11-18

- **En `main` (`393027f` antes del bloque 5):** backend de revisión de compras y W2/W3 fail-closed (#60, #69), «Compras por validar» (#70)
  y el pulido final de interfaz: T1–T2 (#71), T3–T4 (#72), T6 y T9 (#73), T7, T8 y T10 (#74). El bloque 5 (T11
  elevación y T5 documentación) está en su propio PR.
- **Pruebas del bloque 5:** 359 unitarias, 252 de integración + 1 todo, E2E Docker PASS con 62 pruebas, typecheck,
  lint y build. Detalle en el [checkpoint](../../project-state/checkpoint.md#pruebas).
- **Render:** `live` = `0887fe9` (hasta #70). El resto se despliega manualmente con autorización.
- **Sin cambios:** workflows de signup y compra de origen (pendientes de la autorización de responsable del producto) y configuración de Supabase; solo datos sintéticos.
- **Pendiente:** despliegue consolidado, acceso de responsable del producto (D-3) y demo D15 (2026-11-23). Fuera de alcance:
  `identity_conflict` y fechas estrictas en los webhooks.
