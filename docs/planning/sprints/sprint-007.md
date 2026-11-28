# Sprint 007 — Receptores de signup y compra

**Estado:** plan de ejecución del alcance aprobado en el plan maestro; ejecución autónoma conforme a la
[política de autonomía](../../operations/autonomia-operativa.md).
**Base:** `main` @ `a83ec99`. **Objetivo:** `POST /api/webhooks/signup` y `POST /api/webhooks/purchase` autenticados,
idempotentes y verificados en la URL de evaluación con scripts sintéticos (hito D11, 2026-11-17).

## 1. Alcance y trazabilidad

- Requisitos: PRD-RF-008, PRD-RF-009, PRD-RNF-004, PRD-PLA-005; PRD-RB-003 y PRD-DEM-005 (atribución).
- Decisiones: DC-06, DC-12, DC-13, DC-14; ADR-003. Contratos: [§0, §2 y §3](../../specs/03-contratos-integracion.md).
- Criterios: AC-SGN-01, 02; AC-PUR-01–11; AC-OPP-03 (cláusula de compra atribuida, D-004-3).

**Ajuste de secuencia (D-007-1):** el contrato §3 exige registrar la venta, atribuirla y marcar `ganada` en **una sola
transacción**. Implementar el receptor sin atribución obligaría a rehacerlo en el 009, así que el núcleo de atribución
(DC-12/DC-13, AC-PUR-01, 04–08, 10, 11) se adelanta aquí junto con el bloqueo de reapertura (AC-OPP-03). El Sprint 009
queda para lo visible de la conversión en la interfaz y la demo; W2/W3 siguen en el 010.

## 2. Modelo y migración `0006_signup_purchase` (aditiva)

- `contacts.external_account_id` (`UNIQUE` cuando no es nulo) y `contacts.signed_up_at`.
- `sales` y `attributions` según [modelo §3](../../architecture/modelo-datos.md#negocio); `integration_events.sale_id`.
- Tipos de actividad de sistema `signed_up` y `purchase_attributed`; el paso a `ganada` usa `stage_changed`.
- Permisos Supabase: `docs/operations/sql/sprint-007-app-grants.sql` y su comprobación.

## 3. Decisiones de implementación

| ID | Decisión |
|---|---|
| D-007-1 | Atribución en el 007 (ver §1). |
| D-007-2 | Identidad (Esp. §6): `external_account_id` → correo → teléfono. Un contacto encontrado por correo o teléfono con **otro** `external_account_id` es conflicto: `needs_review`, sin reasignar ni fusionar. A un contacto existente no se le añaden identificadores (como D-005-5). |
| D-007-3 | `sandbox` (P-13 abierto): se acepta, no cambia el tratamiento y solo se guarda el booleano en `payload_minimized`. |
| D-007-4 | `pending_review` después de `confirmed` es `duplicate` (no degrada, no crea fila). |
| D-007-5 | Confirmación repetida con importe o moneda distintos: conserva la primera versión, marca el evento original `needs_review` (`amount_mismatch`) y responde `needs_review` con los mismos IDs. |
| D-007-6 | Importe: cadena decimal con hasta 2 decimales (`numeric(14,2)`, ≥ 0); moneda ISO 4217 de 3 letras mayúsculas. Sin conversión de moneda (P-07). |
| D-007-7 | Secretos `CRM_WEBHOOK_SECRET_SIGNUP` y `CRM_WEBHOOK_SECRET_PURCHASE` (variante B de DC-14, como D-005-1). |

## 4. Pruebas

- Unitarias de los parsers (campos, tipos, minimización, claves).
- Integración con PostgreSQL real y RLS: los 7 casos del contrato §2 y los casos 1–15 del §3 (el 16, base caída →
  503 sin efectos, lo cubre la transacción única; se prueba la ruta con la base no configurada).
- Concurrencia: misma compra en paralelo; dos compras del mismo contacto con una sola oportunidad elegible.
- Scripts sintéticos contra local y evaluación: `scripts/signup-webhook-check.mjs`, `scripts/purchase-webhook-check.mjs`.

## 5. Publicación

Migración `0006` y `sprint-007-app-grants.sql` en Supabase de evaluación; secretos en Render; despliegue manual del SHA
fusionado; health, rutas y scripts sintéticos contra la URL. Sin conexión con workflows productivos (P-06, Sprint 014).

## 6. Fuera de alcance

W2/W3 en n8n (010); reembolsos, contracargos, conciliación y conversión de moneda (P-07); edición manual de ventas o
atribuciones; dashboard (011); vista de `needs_review` (012).
