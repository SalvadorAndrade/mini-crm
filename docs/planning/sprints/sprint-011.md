# Sprint 011 — Dashboard

**Estado:** alcance aprobado por responsable del proyecto el 2026-11-08 (decisiones S-1 a S-10, §4); ejecución autónoma conforme a la
[política de autonomía](../../operations/autonomia-operativa.md). Sin migraciones ni cambios en Supabase alojado.
**Base:** `main` @ `a868261`. **Objetivo:** que la página Inicio (`/app`) calcule en PostgreSQL, sobre datos
persistidos, los indicadores comerciales de la especificación §9 y los operativos de seguimiento, y que en la demo
refleje un signup y una compra repetidos como una sola conversión y una sola venta (paso 6, AC-DSH-02).

## 1. Alcance y trazabilidad

- Requisitos: PRD-RF-010, PRD-RF-011, PRD-RF-012, PRD-RF-013, PRD-RF-014, PRD-DEM-006; PRD-RF-007 y PRD-RB-001/002
  (operativos).
- Decisiones: DC-12, DC-13, DC-16; R-09 **aprobada** y R-11 **modificada** por responsable del proyecto (S-2, S-3); P-08 cerrada para
  ambas.
- Criterios: AC-DSH-01, 03, 04 (integración); AC-DSH-02 (demo, en el 013).
- Fuentes: [Esp. §5 y §9](../../specs/01-especificacion-funcional.md#9-indicadores-del-dashboard),
  [criterios](../../specs/02-criterios-aceptacion.md), [UX](../../architecture/ux-ui-language.md),
  [sistema visual](../../architecture/design-system.md).

## 2. Periodo y cohortes

- **Periodo** (S-4): `?periodo=7d | 30d | mes | todo`; por defecto `30d`. Fin = instante de referencia de la página
  (`now()` de PostgreSQL, uno por página). Inicio, a medianoche de `America/Mexico_City`: `7d` y `30d` = hoy menos 6 o
  29 días; `mes` = día 1 del mes en curso; `todo` = sin límite inferior.
- **Cohorte de oportunidades** (S-7): oportunidades con `created_at` dentro del periodo. Las conversiones se cuentan
  **dentro de esa cohorte**: una oportunidad creada en el periodo y atribuida después sigue contando para su cohorte.
- **Cohorte de compras**: compras confirmadas con `occurred_at` dentro del periodo. La usan las ventas, el tiempo
  hasta la compra y los seguimientos hasta convertir. Ningún indicador mezcla las dos cohortes; la interfaz indica cuál
  usa cada bloque.

## 3. Indicadores y fórmulas

### Conversión (cohorte de oportunidades)

| Indicador | Fórmula |
|---|---|
| Oportunidades generadas | `count(*)` de la cohorte; desglose por `source` (manual / Crisp) |
| Oportunidades convertidas (R-09) | Oportunidades de la cohorte con una fila en `attributions` (solo existe para compras confirmadas, DC-12). Una oportunidad cuenta **una vez** aunque el contacto tenga más compras. Desglose por etapa: `ganada` / `perdida` con compra |
| Tasa de conversión | convertidas ÷ generadas de la misma cohorte; «—» si no hay generadas |

### Compras (cohorte de compras; importes por moneda, nunca sumados entre monedas, S-8)

| Indicador | Fórmula |
|---|---|
| Ventas confirmadas atribuidas | Compras con atribución |
| Ventas confirmadas atribuibles sin atribución | Sin atribución, pero el contacto tenía una oportunidad con `created_at < occurred_at` (DC-16: límite de una compra por oportunidad o identidad en revisión) |
| Ventas confirmadas no atribuibles | Sin oportunidad anterior a la compra |
| Total de ventas confirmadas | Suma de las tres anteriores, por moneda |
| Pendientes de revisión | Compras confirmadas **sin** `occurred_at`, con `received_at` en el periodo; fuera de los demás indicadores (AC-DSH-04) |
| Tiempo desde la primera oportunidad registrada hasta la compra (S-3) | Por compra atribuida: `occurred_at − min(opportunities.created_at)` del contacto, en días. Mediana (`percentile_cont(0.5)`) y promedio |
| Seguimientos hasta convertir | Por compra atribuida: actividades `manual` de la oportunidad atribuida con `occurred_at < sales.occurred_at`. Mediana y promedio |

Las compras `pending_review` no cuentan en ningún indicador. Ventas atribuibles (PRD-RF-014) = atribuidas + atribuibles
sin atribución.

### Operación (estado actual, sin periodo; S-1, S-9)

Reglas del Sprint 004 (Esp. §5, `src/crm/followup-rules.ts`), solo sobre oportunidades abiertas y con el mismo
instante de referencia; no se crean umbrales nuevos.

| Indicador | Regla | Enlace |
|---|---|---|
| Vencidas | Con próxima fecha **anterior** a ahora | `/app/seguimientos?vista=vencidas` |
| Pendientes | Con próxima fecha **igual o posterior** a ahora: programadas, todavía no vencidas | `/app/seguimientos?vista=pendientes` |
| Abandonadas | Último seguimiento (o creación, si no hay) hace 14 × 24 h o más (PRD-RB-002) | `/app/seguimientos?vista=abandonadas` |
| Sin responsable | `owner_user_id` nulo | `/app/pipeline?responsable=sin` |

Una oportunidad vencida o pendiente puede estar además abandonada. Vencida y pendiente son excluyentes.

## 4. Decisiones

| ID | Decisión |
|---|---|
| S-1 | Operativos: vencidas, abandonadas, pendientes y sin responsable. «Próximas», «sin contacto en 7 días» y «ventas/altas sin seguimiento» siguen en el backlog, **pendientes de definición** (§7), sin salir del alcance futuro. |
| S-2 | R-09 aprobada: convertida = al menos una compra confirmada atribuida, en cualquier etapa; varias compras no cuentan como varias oportunidades. |
| S-3 | R-11 modificada: la creación de una oportunidad no es el primer contacto real. Métrica etiquetada «Tiempo desde la primera oportunidad registrada hasta la compra»; nunca «primer contacto». |
| S-4 | Periodo por defecto: últimos 30 días; además 7 días, mes en curso y todo. |
| S-5 | Sin `contacts.first_contact_at` ni migraciones; el mínimo se calcula al leer con el índice `opportunities_contact_created_idx`. Una necesidad técnica demostrable requiere nueva autorización. |
| S-6 | Sin filtro de responsable en el dashboard del MVP. |
| S-7 | Cohorte de conversión: oportunidades creadas en el periodo (§2). |
| S-8 | Convertidas, ventas atribuidas y ventas sin atribución por separado; importes por moneda. |
| S-9 | Pendiente frente a vencida según las reglas existentes (§3 «Operación»). |
| S-10 | Agregaciones en PostgreSQL: cuatro consultas por página (cohorte, ventas, tiempos, operación), sin N+1 ni procesamiento de filas en JavaScript; índices revisados (§5). |

## 5. Consultas e índices

| Consulta | Índices que usa | Nota |
|---|---|---|
| Cohorte de oportunidades | `attributions_opportunity_id_key` (join) | Filtro por `opportunities.created_at` sin índice propio: barrido de `opportunities`, aceptable en el volumen del MVP |
| Ventas | `attributions` PK (`sale_id`), `opportunities_contact_created_idx` (existe una oportunidad anterior) | Filtro por `sales.occurred_at` sin índice propio (el compuesto empieza por `contact_id`) |
| Tiempos y seguimientos | `opportunities_contact_created_idx` (mínimo por contacto), `activities_opportunity_occurred_idx` (seguimientos anteriores) | Subconsultas correlacionadas dentro de una sola sentencia |
| Operación | Índices parciales del Sprint 004 | Un `count(*) filter` por indicador |

Índices sobre `opportunities.created_at` o `sales.occurred_at` requerirían una migración: solo se propondrán si un
`EXPLAIN ANALYZE` con volumen realista lo justifica (S-5).

## 6. Pruebas

- Integración (AC-DSH-01): conjunto sintético con valores calculados a mano; cada indicador coincide exactamente,
  incluidos los límites del periodo en Ciudad de México y la separación de cohortes.
- AC-DSH-03: compra atribuida a una `perdida` → cuenta como convertida («perdida con compra»), venta atribuida, tiempo y
  seguimientos; la etapa no cambia.
- AC-DSH-04: recompra sin atribución → «atribuible sin atribución», sin conversión nueva; compra sin fecha →
  «pendiente de revisión», fuera de los demás.
- Idempotencia: compra repetida → una conversión y una venta. Monedas: MXN y USD nunca se suman.
- Unitaria del parser de periodo. E2E: Inicio con datos, selector de periodo, enlaces operativos, axe, 1440/1024/375 px.

## 7. Backlog pendiente de definición (S-1)

| Indicador del panel UX | Falta |
|---|---|
| Próximas | Horizonte (¿24 h, 7 días?) y si se distingue de «pendientes» |
| Sin contacto en 7 días | Regla frente a «abandonada» (14 días, PRD-RB-002) |
| Ventas y altas sin seguimiento | Qué cuenta como seguimiento tras un alta o una compra y en qué plazo |

## 8. Publicación

Merge con CI verde y despliegue de la aplicación en Render de evaluación (sin cambios de infraestructura ni migraciones);
health y revisión de `/app` en la URL. Evidencia en `docs/testing/sprint-011-evidence.md`.

## 9. Fuera de alcance

Gráficos y series; exportaciones; conversión de moneda; comparación entre periodos; filtro o desglose por
responsable; datos de demo (013); vista de `needs_review` (012).
