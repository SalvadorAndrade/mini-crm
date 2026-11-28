# Sprint 009 — Conversión visible

**Estado:** plan de ejecución del alcance aprobado en el plan maestro; ejecución autónoma conforme a la
[política de autonomía](../../operations/autonomia-operativa.md).
**Base:** `main` @ `ca668a5`. **Objetivo:** que la compra atribuida y la conversión que ya registra el receptor del
Sprint 007 se vean en la ficha de la oportunidad, en la del contacto y en el pipeline, y que responsable del producto pueda comprobar en la URL
el paso 5 de la demo final («una compra repetida cuenta como una conversión y la oportunidad queda `ganada`»).

## 1. Alcance y trazabilidad

- Requisitos: PRD-RB-003, PRD-DEM-005. Decisiones: DC-12, DC-13; D-007-1 (el núcleo de atribución ya está en el 007).
- Criterios: AC-PUR-01 y AC-PUR-02 en su verificación de demo (D); AC-PUR-04, 06, 07, 08 y 11 visibles en la interfaz
  (venta sin atribución, `perdida` con compra, pendiente de revisión). Su lógica ya está probada en el 007 (I).
- Sin migraciones: todo se lee de `sales`, `attributions`, `contacts.external_account_id` y `contacts.signed_up_at`.

## 2. Entregables

| ID | Pantalla | Qué muestra |
|---|---|---|
| S009-1 | Ficha de oportunidad | Sección «Compra atribuida» si tiene una: importe y moneda, fecha de compra, ID externo de venta y, en una `perdida`, que la compra cuenta como conversión sin cambiar la etapa (AC-PUR-06). |
| S009-2 | Ficha de contacto | Sección «Alta y compras»: fecha de alta y cuenta del sistema de origen, y cada venta con fecha, importe, estado (`confirmada` / `pendiente de revisión`) y la oportunidad a la que se atribuyó o «Sin atribución». |
| S009-3 | Pipeline | Bloque «Ganadas recientes» bajo las columnas: las 10 últimas `ganada` (con el filtro de responsable), con fecha y monto de la compra, enlazadas a su ficha. Las columnas siguen siendo solo las etapas abiertas (R-01). |

## 3. Decisiones de implementación

| ID | Decisión |
|---|---|
| D-009-1 | Las cantidades se muestran con `Intl.NumberFormat("es-MX", { style: "currency", currency })` sobre la cadena decimal, sin conversión de moneda (D-007-6, P-07). |
| D-009-2 | El ID externo de venta se muestra (es un identificador de negocio, no un dato personal); `external_account_id` se muestra como «Cuenta del sistema de origen». |
| D-009-3 | Una venta sin `occurred_at` se muestra como «Sin fecha de compra · pendiente de revisión» (AC-PUR-11). |
| D-009-4 | «Ganadas recientes» se ordena por `won_at` descendente (empate: ID) y no pagina: es un indicio de la conversión, no un listado; el dashboard (011) da los totales. |
| D-009-5 | Datos de demo: el script `commerce-webhook-check.mjs` del 007 ya crea contra la URL un contacto sintético `[syn]` con una conversación de Crisp, una compra repetida y la oportunidad `ganada`; sirve para comprobar estas pantallas. Los datos de demo completos se cargan en el 013. |

## 4. Pruebas

- Integración (PostgreSQL real): `getOpportunity` con y sin compra, `getContact` con ventas atribuida, sin atribuir y
  pendiente, y «Ganadas recientes» con el filtro de responsable.
- Unitaria del formato de importe.
- E2E: una oportunidad ganada por compra muestra la sección en su ficha, el contacto lista la venta y el pipeline la
  incluye en «Ganadas recientes»; accesibilidad con axe como el resto de pantallas.

## 5. Publicación

Merge con CI verde, despliegue manual del SHA en Render, health y comprobación en la URL con
`commerce-webhook-check.mjs` y revisión visual de las tres pantallas. Evidencia en `docs/testing/sprint-009-evidence.md`.

## 6. Fuera de alcance

Dashboard e indicadores de conversión (011); edición manual de ventas o atribuciones; vista de `needs_review` (012);
W2/W3 (010); datos de demo completos (013).
