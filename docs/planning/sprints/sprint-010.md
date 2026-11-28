# Sprint 010 — Workflows W2 y W3 de signup y compra (local)

**Estado:** plan de ejecución del alcance aprobado en el plan maestro; ejecución autónoma conforme a la
[política de autonomía](../../operations/autonomia-operativa.md). Autorizado por responsable del proyecto el 2026-11-08, sin
activaciones ni eventos en producción.
**Base:** `main` @ `1b7d4e4`. **Objetivo:** `CRM - Signup → CRM` y `CRM - Compra → CRM` como JSON importables y
versionados, probados localmente contra los receptores reales del Sprint 007.

## 1. Alcance y trazabilidad

- Requisitos: PRD-RF-008, PRD-INT-004, PRD-RST-001. Decisiones: DC-06, DC-14; ADR-003, ADR-005.
- Criterios: AC-SGN-01, 02 y AC-PUR-01–03 **vía los workflows** (la lógica del receptor ya está probada en el 007).
- Diseño: [plan maestro §3.2, §3.4 y §3.5](../plan-maestro-sprints.md#34-w2--crm---signup--crm-sprint-010-conexión-productiva-en-014);
  contratos [§0, §2 y §3](../../specs/03-contratos-integracion.md).
- Reutilización: W1 (`datos-crm.json`) ya existe y no se toca. W2/W3 no existían; se construyen con el mismo método
  (fuentes en `integrations/n8n/src/`, `scripts/n8n-build.mjs`, revisor `n8n-json-check.mjs` y el harness de nodos Code).

## 2. Entregables

| ID | Archivo | Contenido |
|---|---|---|
| S010-1 | `integrations/n8n/workflows/crm-signup.json` | Execute Workflow Trigger (passthrough) → Configuración → Armar evento → `POST /api/webhooks/signup` → Resultado |
| S010-2 | `integrations/n8n/workflows/crm-compra.json` | La misma forma hacia `POST /api/webhooks/purchase` |
| S010-3 | `integrations/n8n/README.md` | Lista de importación, credenciales y propuesta **no ejecutada** del nodo de enganche en los workflows de signup y compra de origen |
| S010-4 | Pruebas | Unitarias de los nodos Code y de integración workflow → receptor real (PostgreSQL con RLS) |
| S010-5 | `integrations/n8n/test/simulador-signup.json`, `simulador-compra.json` | Ajuste pedido por responsable del proyecto (2026-11-08): `CRM - Pruebas \| Simulador …`, Manual Trigger → datos sintéticos → Execute Sub-workflow de W2/W3, para probarlos dentro de n8n sin conectar con los workflows de signup ni compra de origen (D-010-11) |

## 3. Decisiones de implementación

| ID | Decisión |
|---|---|
| D-010-1 | **Método de prueba (ADR-005):** los nodos Code se ejecutan sin n8n con el harness y su salida se envía a las rutas reales. No se levanta n8n: el agente no opera n8n y la instancia real es de responsable del proyecto. Lo que el harness no cubre (importación, trigger, nodo HTTP, reintentos) se comprueba en la importación inactiva (§5). |
| D-010-2 | **Entrada:** el elemento tal como lo producen workflow de signup de origen (signup) y workflow de compra de origen (compra), plano o bajo `body`. Se construye el evento por lista blanca: `utm_*`, `ip`, `useragent`, `fb`, `affil`, `ticket`, `paymentMethod` y el resto del usuario nunca salen de n8n. |
| D-010-3 | **Fechas no inventadas (DC-12, P-06, P-07):** la fecha se toma solo de un campo explícito del origen (`signed_up_at` / `occurred_at`, nombre configurable en «Configuración»), ISO-8601 con zona o epoch. Nunca la hora de ejecución. Signup sin fecha: **no se envía** y la ejecución falla con el nombre del campo (el CRM la exige). Compra sin fecha: se envía sin `occurred_at` y el CRM la registra sin atribución y `needs_review`. |
| D-010-4 | **Moneda (P-07):** `currency` del origen si es ISO 4217; si no, la de «Configuración», que llega vacía. Una compra confirmada sin moneda **no se envía** (el CRM respondería 400) y la ejecución falla indicándolo. |
| D-010-5 | **Estado (P-07):** `confirmed` solo si `suspiciousSale` y `manualReviewSale` son explícitamente falsos; cualquier otro caso, `pending_review`. `total` → `amount` en cadena con dos decimales como máximo; un total con más decimales o negativo se rechaza, no se redondea. |
| D-010-6 | **`sandbox` (P-13 abierto):** se transmite como booleano (D-007-3); los valores `0`/`1` se convierten. |
| D-010-7 | **Autenticación (DC-14, P-15):** variante B, credencial Header Auth por origen (`CRM - Webhook Signup (<ambiente>)`, `CRM - Webhook Compra (<ambiente>)`). La variante A (HMAC) no se adopta: firmar el cuerpo exacto en el nodo HTTP no está verificado en la instancia. |
| D-010-8 | **Errores y reintentos:** igual que W1. «Retry On Fail» del nodo HTTP: 3 intentos y 5 s de espera. n8n reintenta también ante 4xx; es inocuo, porque el CRM no aplica efectos en un 4xx y la repetición de un 2xx es `duplicate`. Los datos ausentes fallan antes del envío, con nombres de campo y sin valores. |
| D-010-9 | **Datos en n8n:** `saveDataSuccessExecution: "none"` en los ajustes: las ejecuciones correctas no guardan la entrada con datos personales. Las fallidas se conservan para reenviarlas (reenvío seguro por idempotencia). «Resultado» devuelve solo estado e IDs. |
| D-010-11 | **Simuladores (responsable del proyecto, 2026-11-08):** W2/W3 ya eran subworkflows con «When Executed by Another Workflow» (*passthrough*) y no se reconstruyen. Los simuladores envían elementos con el contrato de entrada (README de n8n §6.1), fechas explícitas y, en compras, `currency: "MXN"` **solo en el simulador**: W3 sigue sin moneda predeterminada hasta confirmar el contrato del backend (P-07). Execute Sub-workflow v1.2, modo *each*, esperando el resultado; el ID de W2/W3 se configura al importar. Solo pruebas: inactivos, sin credenciales, nunca conectados a eventos reales. |
| D-010-10 | **Idempotencia:** la decide el CRM (`signup:<external_account_id>`, `purchase:<sale_id>:<status>`). El evento no lleva `event_id`, porque el origen no tiene un ID de evento estable. |

## 4. Pruebas

- Unitarias (`test/n8n-commerce.test.ts`): JSON = fuentes; solo un `POST` al CRM; sin credenciales, `pinData` ni
  datos reales; mapeo, minimización, estados, importes, fechas, `sandbox` y fallos sin valores en el mensaje; cada
  evento pasa por el parser del CRM.
- Integración (`src/integrations/commerce-n8n.int.test.ts`): workflow → receptor real, con los casos del contrato que
  dependen del emisor (§2: 1–3, 5 y 6; §3: 1–5, 11–13). La concurrencia y el resto ya están cubiertos en el 007.
- `n8n-json-check.mjs` sobre ambos JSON.

## 5. Publicación y pruebas reales (fuera de este sprint)

- Se fusiona a `main` (los JSON solo se versionan; no hay despliegue del CRM).
- **Etapa 1 (responsable del proyecto):** importar ambos workflows **inactivos** en n8n, asignar credenciales y ejecutarlos a mano con
  un elemento sintético contra el CRM de evaluación. Requiere los secretos de signup y compra que ya están en Render.
- **Conexión con los workflows de signup y compra de origen:** Sprint 014, con autorización de responsable del producto; además hay que resolver P-06, P-07 y P-13.

## 6. Fuera de alcance

Modificar workflows de origen; activar workflows; enviar eventos reales; conciliación de ventas sin evento (#5040);
reembolsos; HMAC (P-15).
