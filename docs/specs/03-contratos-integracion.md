# Contratos lógicos de integración

**Estado:** contratos lógicos propuestos, **no son payloads definitivos**. Las rutas son propuestas (R-18, P-06). Los campos marcados «por inspeccionar» no se han verificado contra datos reales. La única fuente factual es la [auditoría de n8n](../integrations/research/n8n/README.md) (solo referencia).

## Restricciones de producción

- No se modifican workflows existentes de n8n, salvo `workflow de Crisp existente (identificador omitido)` (DC-04), y su cambio o activación en producción requiere autorización operativa de responsable del producto (P-05).
- Signup y compra **no** se conectan ni se activan contra workflows productivos (workflows de registro y signup de origen). Los receptores forman parte del alcance inicial y se prueban con datos sintéticos; la conexión productiva es una fase avanzada (P-06).
- Todo workflow nuevo se llama `CRM - …` (PRD-RST-001).
- Cualquier cambio productivo requiere la autorización correspondiente (PRD-RST-003).

## 0. Reglas comunes

**Transporte:** `POST`, `Content-Type: application/json`, UTF-8, cuerpo de 64 KB como máximo y HTTPS fuera de local.

**Autenticación del emisor (DC-14, [ADR-003](../architecture/adr-003-idempotencia-webhooks.md)):** se implementa **una** de dos variantes, según el resultado de P-15. No se afirma que nuestra instalación de n8n soporte la variante A hasta verificarlo.

- **Variante A, preferida: HMAC-SHA256.**
  - `X-CRM-Timestamp` (segundos Unix) y `X-CRM-Signature: v1=<hex>`, donde `hex = HMAC-SHA256(secreto_origen, "<timestamp>.<cuerpo crudo>")`.
  - Tolerancia de ±300 s.
  - Exige que n8n envíe exactamente los bytes que firmó.
- **Variante B, alternativa para el MVP si la A es desproporcionada: token en header.**
  - `Authorization: Bearer <token>` con un token aleatorio de al menos 32 bytes (por ejemplo, 64 caracteres hexadecimales), uno por origen.
  - Solo sobre HTTPS.
  - Sin timestamp: la repetición está cubierta por la idempotencia.

**En ambas variantes:**
- Comparación en tiempo constante.
- Secretos en variables de entorno, nunca en el repositorio ni en logs: `CRM_WEBHOOK_SECRET_CRISP`, `CRM_WEBHOOK_SECRET_SIGNUP`, `CRM_WEBHOOK_SECRET_PURCHASE`.
- Rotación posible sustituyendo la variable.
- Rechazo con 401 sin efectos.
- Estos endpoints no usan sesión ni CSRF.

**Envoltura común:**

```json
{
  "schema_version": "1",
  "event_type": "crisp.crm_info | signup | purchase",
  "event_id": "opcional: ID estable del origen si existe",
  "occurred_at": "2000-01-01T00:00:00Z",
  "source": "n8n",
  "data": { }
}
```

**Validación:** esquema estricto por `event_type`. Los campos desconocidos se ignoran y no se persisten. Fechas ISO-8601 con zona; importes como cadena decimal.

**Respuestas:**

| HTTP | `status` | Significado | ¿n8n reintenta? |
|---|---|---|---|
| 200 | `processed` | Efectos aplicados; devuelve IDs (`event`, `contact`, `opportunity`, `sale`, según el caso). | No |
| 200 | `duplicate` | Ya procesado; devuelve los mismos IDs que la primera vez y no aplica efectos. | No |
| 200 | `needs_review` | Procesado, pero requiere revisión: conflicto de identidad (Esp. §6) o, en compras, datos incompletos o contradictorios (§3). | No |
| 200 | `ignored` | Solo compras: reconocido sin efectos comerciales (`reason`: `sandbox` \| `unsuccessful`, §3). | No |
| 400 | `invalid_payload` | JSON inválido o campos ausentes; lista **los nombres** de los campos, nunca sus valores. | No |
| 401 | `unauthorized` / `stale_timestamp` | Credencial ausente o inválida, o timestamp fuera de tolerancia (solo en la variante A); sin efectos. | No |
| 413 / 415 | `payload_too_large` / `unsupported_media_type` | Transporte inválido. | No |
| 422 | `unsupported_schema_version` / `unsupported_event_type` | Contrato no soportado. | No |
| 500 / 503 | `internal_error` / `unavailable` | Error transitorio; sin efectos parciales (transacción). | Sí |

**Reintentos:**
- En el workflow `CRM -` emisor: «Retry On Fail» solo con 5xx o error de red, 3 intentos como máximo y espera ≥ 5 s. Los parámetros exactos se verifican en n8n.
- Si el fallo persiste, se registra en el propio workflow para reenviarlo a mano. Reenviar es seguro gracias a la idempotencia.

**Idempotencia:**
- Clave por evento, única en `integration_events`, insertada en la misma transacción que los efectos.
- Además, los efectos de negocio son idempotentes por restricciones únicas: una oportunidad por conversación (`crisp_session_id`), una venta por `sale_id`, una atribución por venta y una por oportunidad.

## 1. Crisp — «Datos CRM»

**Ruta propuesta:** `POST /api/webhooks/crisp`.
**Emisor:** n8n, workflow `workflow de Crisp existente (identificador omitido)` (DC-04), lanzado por el router de eventos de Crisp de origen con el evento de plugin `crm_info`.
**Hechos de la auditoría:** el trigger de `workflow de integración de Crisp existente` recibe `session_id`; el workflow está vacío; el router de eventos de Crisp de origen lee la `meta` de Crisp y resuelve el cuenta del sistema de origen.

| Campo `data.*` | Req. | Semántica | Estado |
|---|---|---|---|
| `crisp.session_id` | Sí | ID estable de la conversación. | Confirmado en la auditoría (trigger de `workflow de integración de Crisp existente`) |
| `crisp.website_id` | No | Sitio de Crisp; se usa para construir el enlace a la conversación. | Por inspeccionar |
| `operator.email` / `operator.crisp_user_id` | No | Agente que pulsó el botón; se usa para asignar responsable. | Por inspeccionar (P-04) |
| `contact.name`, `contact.email`, `contact.phone`, `contact.company` | No | Datos de la `meta` de Crisp. | Campos `nickname`, `email` y `phone` observados en la `meta`; mapeo por confirmar |
| `enrichment.status` | Sí | `found` \| `not_found` \| `error` \| `skipped`. | Propuesto |
| `enrichment.external_account_id` | No | Solo si `found` y el correo devuelto coincide (riesgo L3). | Propuesto |
| `occurred_at` | Sí | Momento de la pulsación. | Por inspeccionar (fuente del timestamp) |

- **No se envían** los mensajes de la conversación, ni datos fiscales, ni campos que devuelva la API del sistema de origen y el CRM no necesite.
- **Clave de idempotencia:** `event_id` si existe. Si no: `crisp:<session_id>:<occurred_at>`. Una pulsación repetida con otro timestamp queda cubierta por la referencia externa: una oportunidad por `crisp_session_id`, con restricción única (DC-11).
- **Efectos (DC-11):**
  - Conversación ya vinculada: se reutiliza su oportunidad en cualquier etapa y se responde `duplicate` con `opportunity` y `stage`.
  - Conversación no vinculada: se crea la oportunidad.
  - El detalle está en Esp. [§7](01-especificacion-funcional.md#7-alta-desde-crisp).
  - Un fallo de enriquecimiento no bloquea el alta.

**Pruebas sintéticas:**
1. Conversación nueva.
2. El mismo evento 3 veces, y en paralelo.
3. Conversación ya vinculada a una oportunidad `perdida`, que debe reutilizarse.
4. Otra conversación del mismo contacto, que debe crear otra oportunidad.
5. `enrichment.status = error`.
6. Sin `session_id`, que debe devolver 400.
7. Credencial inválida, que debe devolver 401 sin efectos.
8. Operador desconocido, que debe dejar la oportunidad sin asignar.

## 2. Signup — `POST /api/webhooks/signup` (ruta propuesta)

**Emisor previsto:** un workflow `CRM -` que defina responsable del proyecto (P-06). Hecho de la auditoría: el evento lógico `signup` (flujo de alta emitido por el sistema de origen) trae `user_id`, `fullname`, `company`, `email`, `phone`, `email_confirmed`, `phone_confirmed`, `utm_*`, `sandbox` y otros, **sin ID de evento ni marca de tiempo propia visible**.

| Campo `data.*` | Req. | Semántica | Estado |
|---|---|---|---|
| `external_account_id` | Sí | ID de la cuenta creada. | Observado (`user_id`) |
| `signed_up_at` | Sí | Momento del alta efectiva. | **Por inspeccionar**: no se vio un campo de fecha |
| `email`, `phone`, `name`, `company` | No | Datos para identificar o crear el contacto. | Observados; normalización por confirmar |
| `sandbox` | No | Evento de prueba del origen. | Observado; tratamiento pendiente (P-13) |

- Los campos `utm_*`, `ip`, `useragent`, `fb` y `affil` **no se persisten** (minimización).
- **Clave de idempotencia:** `signup:<external_account_id>`. Un signup posterior del mismo usuario es `duplicate`; el MVP no actualiza el perfil con esos datos.
- **Efectos:**
  - Se identifica el contacto (Esp. §6) o se crea uno de tipo `registrado`.
  - Se fija `signed_up_at` (se conserva la fecha más antigua) y se añade una actividad de sistema en sus oportunidades abiertas.
  - **No** se crea una oportunidad.

**Pruebas sintéticas:**
1. Contacto existente identificado por correo.
2. Contacto nuevo.
3. Repetición 3 veces.
4. Repetición en paralelo.
5. Conflicto entre correo y teléfono, que debe devolver `needs_review`.
6. Falta `external_account_id`, que debe devolver 400.
7. Firma inválida.

## 3. Compra — `POST /api/webhooks/purchase` (ruta propuesta)

**Emisor previsto:** un workflow `CRM -` que defina responsable del proyecto (P-06). Hecho de la auditoría: el evento lógico `compra-exitosa` del workflow de compra de origen trae `saleId` (`VentaUsuarioId`), `ticket`, `total`, `category`, `paymentMethod`, `isAutocharge`, `suspiciousSale`, `manualReviewSale`, `sandbox` y `user{id, email, …}`.
- Una misma venta puede emitir un evento de retención o revisión y luego otro de confirmación.
- Algunas compras no emiten evento (#5040).
- No se vio deduplicación en los workflows existentes.

| Campo `data.*` | Req. | Semántica | Estado |
|---|---|---|---|
| `sale_id` | Sí | ID estable de la venta. | Observado (`saleId`) |
| `status` | Sí | Estado **del origen**: `confirmed` \| `pending_review`. No es el estado comercial de la venta, que decide el backend (ver «Clasificación»). | Derivado: `confirmed` si `suspiciousSale = false` y `manualReviewSale = false`; regla por confirmar (P-07) |
| `occurred_at` | No | Fecha efectiva de la compra. Si falta, la venta queda `pending_review` (`missing_occurred_at`), **sin atribución** (DC-12). Nunca la hora de recepción ni de ejecución. | **Por inspeccionar**: no se vio un campo de fecha |
| `amount` | No | Total como decimal en cadena. Si falta en una `confirmed`, la venta queda `pending_review` (`missing_amount`); el admin lo captura con evidencia verificada. Mal formado → 400. | Observado (`total`); tipo, impuestos, precisión y semántica por confirmar |
| `currency` | No | MXN fijo por regla de dominio D-014-14: si falta, el backend asigna MXN; `mxn` se normaliza. Otra moneda declarada deja la venta `pending_review` (`unsupported_currency`) sin conversión ni reetiquetado. W3 no tiene moneda configurable; solo propaga la que declare el origen. | Decisión de negocio aprobada; el payload observado del workflow de compra de origen no trae moneda |
| `success` | No | Resultado del pago en el origen. `false` → `ignored` sin efectos comerciales (D-014-11). Ausente → compatibilidad legacy temporal (D-014-17). W3 lo propaga solo si el origen lo trae. | **Por confirmar**: la investigación de `sendWebhookSale` no lo lista; los ejemplos compartidos sí (C-4) |
| `external_account_id` | Sí | Cuenta compradora. | Observado (`user.id`) |
| `email` | No | Respaldo de identificación. | Observado (`user.email`) |
| `is_autocharge`, `category` | No | Clasificación. `is_autocharge=true` identifica una recarga automática, con independencia del resultado de la operación; una recarga automática exitosa cuenta como venta y una fallida/no confirmada no cuenta (C-5). | Observados |
| `sandbox` | No | Evento de prueba. `true` → `ignored` antes de resolver identidad y sin ninguna fila (D-014-10/16). | Observado; P-13 |

- **Se rechaza con 400, sin efectos:** sin `sale_id` (no hay idempotencia posible), sin `external_account_id` (no hay identidad inequívoca; no se crea una venta huérfana) o con un valor mal formado.
- **Clave de idempotencia:** `purchase:<sale_id>:<status>`, con el estado del origen. Restricción única de venta: `sale_id`. `success=false` usa su propia clave `purchase:<sale_id>:unsuccessful`.
- **Clasificación (Sprint 014, A1.2):** tres identidades separadas: la transacción (`sales.external_sale_id`, que se bloquea primero), el evento (la clave) y el estado comercial (`sales.status`).

  | Entrega del origen | `sales.status` | Evento | Atribución |
  |---|---|---|---|
  | `confirmed` con importe, MXN y fecha | `confirmed` | `processed` (o `needs_review` por conflicto de identidad) | DC-12/DC-13 |
  | `confirmed` sin fecha | `pending_review` | `needs_review`, `missing_occurred_at`; el evento conserva `status=confirmed` | No |
  | `confirmed` sin importe | `pending_review` | `needs_review`, `missing_amount` | No |
  | `confirmed` en otra moneda | `pending_review` | `needs_review`, `unsupported_currency` | No |
  | `pending_review` (sospechosa o revisión manual), con o sin fecha | `pending_review` | `processed` | No |
  | `sandbox=true` | — | ninguno | — |
  | `success=false` | — | `processed` con traza mínima, sin contacto ni venta | — |

- **Respuesta `ignored`:** `{ "status": "ignored", "reason": "sandbox" | "unsuccessful" }`, HTTP 200, idempotente.
- **Decisiones D-014 aprobadas por responsable del proyecto:**
  - Solo un administrador del CRM puede confirmar manualmente una venta pendiente.
  - Un administrador puede rechazarla manualmente; el motivo es obligatorio.
  - Sandbox se descarta sin efectos comerciales.
  - `success=false` se ignora comercialmente y se reconoce/idempotentiza sin crear venta ni efectos CRM.
  - Una venta confirmada sin fecha efectiva puede repararse mediante reenvío posterior de la misma venta.
  - Los datos faltantes de importe/fecha pueden ser capturados por admin con evidencia verificada; MXN es fijo y no se captura.
  - La revisión usa columnas `reviewed_by`, `reviewed_at`, `review_note`, con una resolución terminal en el MVP.
  - Sandbox se descarta sin persistir filas; `success` ausente mantiene compatibilidad legacy temporal.
- **Transiciones de la venta:**
  - `pending_review` → `confirmed`: actualiza la venta y solo entonces se atribuye. También puede hacerlo un administrador mediante acción protegida. Una confirmación del origen incompleta no la confirma: completa los datos que traiga y la deja `pending_review`.
  - Una venta `confirmed` (por el origen o por un admin) no la cambia el origen: una confirmación coherente es `duplicate`; con otro importe o moneda, `needs_review` (`amount_mismatch`) sin sobrescribir.
  - `pending_review` → `rejected`: acción manual admin, motivo obligatorio, actor y fecha auditados; no atribuye ni cuenta como venta confirmada.
  - `rejected` es terminal frente a reenvíos automáticos: una confirmación posterior del origen genera `needs_review` (`sale_rejected`); no reactiva ni modifica la venta, ni siquiera para reparar la fecha.
  - `confirmed` → `pending_review`: se ignora, sin degradar.
  - Una confirmación repetida con un importe distinto conserva la primera versión y queda como `needs_review`. MXN es fijo; si el origen declara explícitamente otra moneda, queda en `needs_review` sin conversión.
  - `sandbox=true`: se descarta antes de resolver contacto/crear venta; respuesta `ignored` sin persistir ninguna fila.
  - `success=false`: no-op comercial reconocido e idempotentizado con traza técnica mínima; no crea ni actualiza ventas, contactos, atribuciones ni actividades.
  - `success` ausente: compatibilidad temporal con el comportamiento legacy, sujeto a validaciones y banderas de riesgo; W3 debe enviarlo explícitamente.
- **Datos no inventados (DC-12):**
  - Una venta `confirmed` siempre tiene importe, MXN y fecha efectiva. MXN es moneda fija del dominio: el backend la asigna si falta y no solicita un campo variable al emisor ni al administrador. Si el origen declara otra moneda, la venta queda en revisión; nunca se convierte.
  - Sin `occurred_at`:
    - La venta queda `pending_review` sin atribución (`missing_occurred_at`) y fuera de las métricas confirmadas.
    - **No** se usa la hora de recepción ni de ejecución como sustituto.
    - Un reenvío de la misma `sale_id` con fecha válida comparte la clave `purchase:<sale_id>:confirmed`; aun así **no** es `duplicate`: completa la fecha sobre la misma venta y el mismo evento (que pasa a `processed` con la marca `repaired`) y atribuye una sola vez, en una transacción con la venta bloqueada. No inserta otra venta ni otro evento.
    - La reparación solo se acepta si la venta sigue `pending_review` únicamente por la fecha, con el mismo importe, MXN y la misma cuenta; cualquier discrepancia queda en revisión sin sobrescribir.
  - Un evento preliminar nunca se trata como compra confirmada.
- **Efectos, en una sola transacción:**
  1. Se identifica o crea el contacto. Las compras del mismo contacto se serializan con un bloqueo por contacto (modelo §6).
  2. Se registra la venta.
  3. Si la venta queda `confirmed` (importe, MXN y `occurred_at`) y el contacto es inequívoco, se aplica la atribución (DC-12):
     - Elegibles: oportunidades del contacto creadas antes de `occurred_at` y sin compra atribuida.
     - Primero la **abierta** más reciente; si no hay, la **cerrada** más reciente.
     - Sin elegibles, la venta queda sin atribución y **no** se crea una oportunidad.
  4. Según DC-13: si la elegida estaba abierta, pasa a `ganada`; si estaba cerrada, conserva su etapa.
- **Respuesta `processed`:** incluye `sale`, `opportunity` (nulo si no hay atribución) y `attribution`: `won` \| `closed_kept` \| `none` \| `pending_review`.
- **Fuera de este contrato:** reembolsos y contracargos, conciliación de ventas sin evento, atribución múltiple por oportunidad y conversión de moneda (fase avanzada, P-07).

**Revisión manual y seguridad:**
- Confirmar/rechazar requiere rol admin. Rechazo exige motivo no vacío.
- La operación es condicional sobre `status = 'pending_review'`, dentro de una transacción; dos administradores concurrentes no pueden resolver dos veces.
- Guardar actor, timestamp y motivo (`reviewed_by`, `reviewed_at`, `review_note`), siempre desde el servidor; el cliente no los envía. Una sola resolución terminal: la segunda recibe conflicto explícito.
- La confirmación manual exige importe y fecha efectiva válidos (de la venta o capturados). Capturar cualquiera de los dos exige evidencia verificable en `review_note`; un importe en otra moneda nunca se reetiqueta como MXN y debe capturarse. MXN se fija, no se captura. Reutiliza la misma función de atribución DC-12/DC-13 en la misma transacción.
- Implementación (A1.2): `confirmPendingSale` / `rejectPendingSale` (`src/crm/sale-review.ts`) y las server actions de `src/app/app/admin/compras/actions.ts`. La pantalla de revisión está pendiente de aprobación de diseño (Tarea 4).
- Una venta rechazada no se reactiva por un webhook automático posterior.

**Pruebas sintéticas:**
1. Compra confirmada con una oportunidad abierta previa: `won`.
2. La misma compra 5 veces, y en paralelo.
3. Primero `pending_review` y después `confirmed`.
4. Primero `confirmed` y después `pending_review`.
5. Compra anterior a toda oportunidad: `none`.
6. Varias abiertas elegibles y una cerrada más reciente: gana la abierta más reciente.
7. Solo una `perdida` previa: `closed_kept`, la oportunidad sigue `perdida`.
8. Segunda compra con la única oportunidad ya atribuida: `none`.
9. Segunda compra con otra oportunidad elegible: se atribuye a esa.
10. Conflicto de identidad: `none` y `needs_review`.
11. Importe distinto en una confirmación repetida: `needs_review`.
12. Recarga automática `isAutocharge=true` con éxito: registra una venta de tipo `autocharge`, atribuye conforme a DC-12/DC-13 y no duplica ante reintentos. Una recarga automática fallida/no confirmada no se contabiliza.
13. Moneda MXN fija; no se requiere `currency` variable en W3 ni input en UI. Una moneda explícita distinta se deriva a revisión.
14. Confirmación sin `occurred_at`: venta `pending_review`, evento `needs_review` (`missing_occurred_at`), sin atribución.
15. Dos compras concurrentes del mismo contacto con una sola oportunidad elegible.
16. Credencial inválida.
17. Base de datos caída: 503; el reintento posterior se procesa una sola vez.
18. Sandbox: respuesta reconocida, cero contacto/venta/atribución/actividad.
19. `success=false`: respuesta reconocida/idempotente, cero efectos comerciales.
20. Admin confirma pendiente; user recibe 403.
21. Admin rechaza pendiente con motivo; rechazo sin motivo se rechaza.
22. Dos admins resuelven concurrentemente: solo una transición tiene éxito.
23. Reenvío con fecha repara misma venta sin duplicar y atribuye una sola vez.
24. Rechazada + webhook confirmed: no reactivar silenciosamente.

## 4. Lo que requiere inspección antes de cerrar los contratos

| Tema | Pendiente |
|---|---|
| Payload real de `crm_info` y del trigger de `workflow de integración de Crisp existente`, incluido el operador y el timestamp | P-04 |
| Fuente de `occurred_at` en signup y compra | P-06, P-07 |
| Semántica/formato de `total`, impuestos incluidos y precisión | P-07 |
| Semántica positiva de éxito, categoría/tipo de recarga automática y valores de `isAutocharge` | P-07 |
| Si las lecturas de la API del sistema de origen desde n8n (con escritura lateral en `datos de configuración de cuenta del sistema de origen`, riesgo L2) están autorizadas en producción | P-05 |
| Si nuestra instalación de n8n puede firmar con HMAC el cuerpo exacto enviado, sin módulos ni nodos adicionales; si no, se usa la variante B | P-15 |
