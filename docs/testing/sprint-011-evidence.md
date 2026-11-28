# Evidencia — Sprint 011 (dashboard)

Plan: [sprint-011.md](../planning/sprints/sprint-011.md) (decisiones S-1 a S-10 de responsable del proyecto, 2026-11-08). Datos
sintéticos únicamente; sin secretos ni datos personales. Sin migraciones ni cambios en Supabase alojado.

## Entregables

- `src/crm/dashboard.ts`: cuatro consultas agregadas en PostgreSQL por página (cohorte de oportunidades, compras por
  clase y moneda con total, tiempos y seguimientos, operación), con un instante de referencia.
- `src/app/app/page.tsx` (Inicio): bloques Operación, Conversión y Compras; pestañas de periodo (`?periodo=`).
- `MetricCard` (valor de texto, detalle y enlace) y `TabLinks` (contador opcional), compatibles con sus usos previos.
- Registro de decisiones: R-09 aprobada y R-11 modificada; Esp. §9 con la etiqueta «Tiempo desde la primera
  oportunidad registrada hasta la compra».

## Pruebas locales (rama `feature/011-dashboard`)

| Prueba | Resultado |
|---|---|
| `npm run typecheck`, `npm run lint` | OK |
| `npm test` | 241/241 |
| `npm run test:integration` (PostgreSQL 17, RLS como `crm_app_test`; incluye `dashboard.int.test.ts`, 8 casos) | 199 OK, 1 todo |
| `scripts/auth-e2e.sh` (Docker + Supabase Auth; incluye `e2e/dashboard.spec.ts` y el shell adaptado) | PASS: auth 18, reinicio 1, CRM 8, seguimientos 8, Crisp 3, conversión 4, **dashboard 3**, shell 5. Primera ejecución: axe `scrollable-region-focusable` en la tabla de compras a 375 px; corregido (región enfocable y nombrada) y repetido |

**`dashboard.int.test.ts`** (AC-DSH-01, 03, 04): conjunto sintético con valores calculados a mano en los comentarios
del test, instante fijo 2026-11-20 12:00 de Ciudad de México.

| Caso | Esperado = obtenido |
|---|---|
| Cohorte 30 días | Inicio 2026-10-22 06:00Z; 8 generadas (7 manual, 1 Crisp); 3 convertidas: 2 ganadas, 1 perdida con compra |
| Compras 30 días | Atribuidas MXN 3 / 1800.50; atribuibles sin atribución MXN 1 / 200.00; no atribuibles USD 1 / 99.90; total MXN 4 / 2000.50 y USD 1 / 99.90; pendientes de revisión MXN 1 / 50.00; la `pending_review` no cuenta |
| Tiempos 30 días | Días [1, 3, 21] → mediana 3, promedio 8.33; seguimientos [1, 0, 2] → mediana 1, promedio 1 (la actividad de sistema y la posterior a la compra no cuentan) |
| 7 días | Límite a medianoche de Ciudad de México: 06:00:00Z incluida, 05:59:59Z excluida |
| Mes en curso y todo | 7 y 10 generadas; en «todo», 4 convertidas y MXN 2800.50 en total |
| Operación | Vencidas 1, abandonadas 1, pendientes 2, sin responsable 2 |
| Compra repetida | La restricción única impide la segunda venta; los indicadores no cambian |

**Índices** (`EXPLAIN` en PostgreSQL local, con `enable_seqscan = off` para ver el acceso disponible): el mínimo por
contacto y la existencia de una oportunidad anterior usan `opportunities_contact_created_idx` (Index Only Scan); los
seguimientos anteriores, `activities_opportunity_occurred_idx`. Los filtros por `opportunities.created_at` y
`sales.occurred_at` recorren la tabla; con el volumen del MVP no justifican una migración (S-5).

## Publicación (2026-11-09 UTC)

| Paso | Resultado |
|---|---|
| pull request, HEAD `ad11625` | CI verde sin omisiones: `changes`, `hygiene`, `app`, `compose-smoke`, `auth-e2e (docker)`; estado `CLEAN` |
| Merge a `main` | `a23816e` (árbol idéntico a `ad11625`); CI de `main` verde en ese SHA |
| Render `SERVICE_OR_DEPLOYMENT_ID_REDACTED` | `SERVICE_OR_DEPLOYMENT_ID_REDACTED`, SHA `a23816e`, `live` 02:03. Solo aplicación: sin migraciones, variables ni cambios de infraestructura |
| `http-check.sh render` | `/api/health` 200, `/api/health/db` 200, `/login` 200; `/app` y `/app?periodo=7d` 307 → `/login` sin sesión |

## Validaciones pendientes

- Revisión visual de Inicio en la URL con sesión (responsable del proyecto o responsable del producto).
- AC-DSH-02 (demo): signup y compra repetidos → una conversión y una venta en el dashboard; se ensaya en el 013.
- Backlog pendiente de definición: «próximas», «sin contacto en 7 días», «ventas/altas sin seguimiento» (plan §7).
