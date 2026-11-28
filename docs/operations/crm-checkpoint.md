# Mini CRM — Checkpoint de continuidad

**Actualizado:** 2026-11-18
**Repositorio:** https://github.com/SalvadorAndrade/mini-crm
**Fuente de verdad:** `main`, este checkpoint y los documentos enlazados. El índice verificable más reciente está en
[docs/project-state/checkpoint.md](../project-state/checkpoint.md).
**Estado:** Sprint 014 implementado en `main` y validado con datos sintéticos; pendiente del despliegue consolidado en
Render y de la demo D15 (2026-11-23). **No está en producción.**

## 1. Estado Git verificado

- Rama base: `main`. HEAD verificado: `393027f8447be687094df211df559babd8a6de1c` (merge del pull request), antes del PR del
  bloque 5.
- PR fusionados desde el checkpoint anterior: #65, #66, #60 (A1.0–A1.2), #67, #68, #69 (W2/W3 y simuladores), #70
  («Compras por validar»), #71, #72, #73 y #74 (pulido de interfaz, T1–T10).
- El bloque 5 (T11, elevación, y T5, documentación) se prepara en la rama `feat/014-profundidad-docs`; no afirmar que
  está en `main` hasta verificar el merge.

## 2. Estado del producto y sprints

- MVP funcional: Sprints 001–013 completados en evaluación.
- **Sprint 014, en `main`:**
  - backend de compras: sandbox descartado sin persistir, `success=false` sin efectos, `pending_review`, reparación de
    fecha, confirmación y rechazo por admin con auditoría (`reviewed_by`, `reviewed_at`, `review_note`) y MXN fijo;
  - W2/W3 fail-closed y simuladores para la prueba integral manual;
  - pantalla «Compras por validar» y su contador en Inicio;
  - páginas de error y 404 en español, rol traducido, cabeceras de seguridad;
  - accesos rápidos de fecha, columna «Registrado», iconos Lucide, badges de estado, skeletons y elevación de
    tarjetas (bloque 5).
- **Render:** `live` = `0887fe9` (hasta #70, 2026-11-17). #71–#74 y el bloque 5 no están desplegados; el despliegue es
  manual (autodeploy apagado).
- **Supabase de evaluación (solo lectura, 2026-11-18):** 8 migraciones (`0000`–`0007`), igual que el journal; 45
  eventos de integración, 3 en `needs_review`; ventas 15 confirmadas, 7 pendientes y 1 rechazada. Solo datos
  sintéticos.
- **n8n:** W1 activo; W2 y W3 inactivos. El agente no tiene acceso para verificar qué versión está importada.
  **workflow de signup de origen y 17 sin conectar ni modificar; pendientes de la autorización de responsable del producto.**
- Acceso de responsable del producto: pendiente de que complete su registro.

## 3. Auditoría Fase 0 — hechos y hallazgos

Informe de Claude Code recibido el 2026-11-13. No se modificó código en esa auditoría.

- No se implementa todavía ninguna de las decisiones nuevas de revisión manual, sandbox, `success=false` o reparación de fecha.
- La base existente de idempotencia, concurrencia y atribución DC-12/DC-13 es reutilizable.
- En PostgreSQL desechable, la sonda encontró:
  - `sandbox=true` actualmente puede crear contacto, venta y atribución.
  - `success=false` actualmente puede crear venta confirmada y ganar oportunidad.
  - Un reenvío con fecha de una venta existente sin `occurred_at` devuelve duplicate y no repara la fecha.
  - Webhook posterior puede sobrescribir importe/moneda/fecha de una venta ya confirmada por otro camino; debe consultar y respetar estado actual.
  - Las pruebas existentes de compra concurrente no duplicaron ventas/actividades en los escenarios probados.
- Código existente revisado: `src/integrations/purchase.ts`, parser de payload, esquema Drizzle, endpoint, guards y UI de dashboard/eventos.
- Suites ya ejecutadas previamente sobre el mismo código: 43 unitarias y 54 de integración. No se volvieron a ejecutar durante esa auditoría.
- La sonda fue ejecutada en PostgreSQL desechable y eliminada; su archivo temporal estaba fuera del repositorio. No tratarla como fixture versionado.
- No hubo migraciones, SQL de escritura en Supabase alojado, despliegues ni cambios en n8n.

## 4. Decisiones aprobadas por responsable del proyecto

### D-014-01 a D-014-12 (pull request y planificación)
1. Compra confirmada atribuible: cerrar como Ganada la oportunidad abierta elegible según DC-12/DC-13.
2. Compra confirmada sin oportunidad elegible: registrar venta sin crear oportunidad artificial.
3. Compra sospechosa/revisión manual: `pending_review`, fuera de métricas confirmadas y sin cerrar oportunidad.
4. Pendiente confirmada después: actualizar la misma venta, sin duplicar efectos.
5. Oportunidad perdida conserva su etapa.
6. Sandbox no tiene efectos comerciales ni impacto en métricas.
7. No duplicar ventas, atribuciones ni cambios de etapa.
8. Admin puede confirmar manualmente una compra pendiente.
9. Admin puede rechazar manualmente; motivo obligatorio, actor y fecha.
10. Sandbox se descarta antes de resolver/crear contacto o venta.
11. `success=false`: no-op comercial; no crear/actualizar ventas, contactos, atribuciones ni actividades; conservar traza técnica mínima e idempotente.
12. Fecha efectiva: reenvío de la misma `sale_id` puede completar `occurred_at` nulo y atribuir como máximo una vez; nunca usar hora de recepción como fecha de compra.

### Decisiones adicionales cerradas el 2026-11-13
13. Datos faltantes: admin puede capturar importe y fecha efectiva solo con evidencia verificable; dejar procedencia en `review_note`. No estimar ni inventar.
14. Moneda: el negocio opera en México; MXN es la moneda fija del dominio. No solicitar moneda al administrador ni incluir selector/etiqueta repetida en tarjetas, tablas o formularios. Mantener la columna interna existente por compatibilidad; backend fija/valida MXN. Si el origen declara explícitamente otra moneda, enviar a revisión; no convertir.
15. Auditoría: columnas en `sales`: `reviewed_by`, `reviewed_at`, `review_note`. Una resolución terminal por compra en el MVP; no crear tabla `sale_reviews` por ahora.
16. Sandbox: responder `ignored` antes de resolver identidad, sin persistir ninguna fila (ni siquiera evento de integración).
17. `success` ausente: compatibilidad temporal con comportamiento legacy, siempre sujeto a las demás validaciones y banderas. W3 debe enviar `success` explícitamente. `success=false` conserva D-014-11.
18. Rechazo terminal: si una venta rechazada recibe confirmación posterior del origen, generar revisión técnica (`needs_review`); no reactivar ni modificar automáticamente la venta.

### Reglas de UX derivadas de MXN
- Mostrar importes sin selector ni sufijo repetido de moneda en UI.
- No retirar a ciegas el campo de moneda existente en base de datos ni romper datos históricos.
- La integración fija/valida MXN en backend; no existe conversión de moneda en el MVP.

## 5. Reglas de negocio que no deben cambiar

- Oportunidad vencida: próxima fecha de contacto ya pasó.
- Oportunidad abandonada: sin seguimiento registrado en 14 días.
- Venta atribuible: compra de un contacto que tenía oportunidad registrada antes de la fecha efectiva de compra.
- Reutilizar DC-12/DC-13. No reimplementar atribución:
  - primero la oportunidad abierta elegible más reciente;
  - si no existe, la cerrada elegible más reciente;
  - una compra por oportunidad;
  - una oportunidad perdida conserva etapa.
- No crear oportunidad artificial por una compra.

## 6. Pendientes externos / bloqueos

- C-2: verificar semántica, tipo, precisión e impuestos incluidos en `total`.
- C-3: encontrar timestamp efectivo de compra en workflow de compra de origen; no usar hora de ejecución.
- C-4: confirmar semántica positiva de `success` y banderas de riesgo. `success=false` y ausencia temporal ya tienen decisión.
- C-5: cerrado: `isAutocharge=true` exitoso cuenta como venta de tipo `autocharge`; fallidas/no confirmadas no cuentan.
- C-7: confirmar punto exacto de enganche en workflow de compra de origen.
- Signup: timestamp efectivo, sandbox, ruta alternativa de signup y punto de enganche en el workflow de signup de origen.
- Destino inicial G-1: Render/Supabase de evaluación autorizado exclusivamente para datos sintéticos. Prohibido enviar datos reales; producción requiere autorización separada de responsable del producto.
- G-2: autorización expresa de responsable del producto antes de cambios productivos en workflow de signup de origen/17.
- G-3/G-4: exportaciones W2/W3 comparadas y credenciales por ambiente sin secretos versionados.
- Acceso de responsable del producto: pendiente de acción de responsable del producto; no bloquear desarrollo local por ello.

## 7. Pendientes para la demostración

1. Revisar y fusionar el PR del bloque 5 (T11 + T5).
2. Despliegue consolidado de `main` en Render, con autorización; debe incluir Next 16.4.6 (#71). Verificar después
   `/api/health`, `/api/health/db`, login y las pantallas del Sprint 014.
3. Acceso de responsable del producto (D-3) y comprobación de su enlace en `/auth/confirm`.
4. `ACCOUNT_SUFFIX` vacío en los simuladores y oportunidad del contacto del día creada antes de la compra (paso 8 del
   guion).
5. Demo D15 el 2026-11-23.
6. Conexión productiva de workflow de signup de origen/17: solo después, con contratos C-2/C-3/C-4/C-7 cerrados y autorización de responsable del producto.

## 8. Restricciones de autonomía

- La política `docs/operations/autonomia-operativa.md` cubre expresamente Sprints 005–013; no asumir que autoriza automáticamente todas las operaciones del Sprint 014.
- No modificar, importar, activar ni ejecutar workflows productivos.
- No desplegar ni aplicar migraciones alojadas por inferencia de esta planificación.
- No enviar datos reales a Supabase/Render de evaluación. La evaluación se usa solo con datos sintéticos.
- No cambiar secretos, allowlists ni configuración de seguridad.
- No fusionar cambios funcionales ni ejecutar acciones de producción sin autorización específica.
- Todo cambio debe tener pruebas, CI, evidencia y PR pequeño.

## 9. Decisiones nuevas posteriores al checkpoint base

- `isAutocharge=true`: sí cuenta como venta cuando la operación está confirmada/exitosa. Se conserva el tipo `autocharge` para segmentar métricas y se aplican idempotencia y atribución DC-12/DC-13. Recarga fallida/no confirmada no cuenta.
- Destino inicial: Render/Supabase de evaluación, exclusivamente con datos sintéticos. No enviar datos reales de clientes. Cualquier conexión productiva requiere autorización específica de responsable del producto y un destino aprobado.
- pull request: fusionado el 2026-11-16 (`f2d1cdb`) con los defaults fail-closed corregidos; migración `0007_sale_review` aplicada en Supabase de evaluación (8 migraciones).

## 10. Próxima tarea exacta para el nuevo chat

Verificar el HEAD real de `main`, el estado del PR del bloque 5 y el `live` de Render. Si responsable del proyecto autoriza el
despliegue consolidado, ejecutarlo y comprobar la URL; después, registrar la demo. No repetir la Fase 0 ni el pulido
de interfaz: están en `main`.

## 11. Documentos fuente

- `docs/planning/sprints/sprint-014.md`
- `docs/planning/sprints/sprint-014-tasks.md`
- `docs/specs/03-contratos-integracion.md`
- `docs/planning/plan-maestro-sprints.md`
- `docs/operations/autonomia-operativa.md`
- `docs/architecture/design-system.md`
- `docs/architecture/ux-ui-language.md`
- Evidencia Sprint 013: `docs/testing/sprint-013-evidence.md`
