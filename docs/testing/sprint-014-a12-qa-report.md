# QA local — Sprint 014, A1.2 (clasificación de compras y revisión del admin)

Plan: [sprint-014](../planning/sprints/sprint-014.md), [tareas](../planning/sprints/sprint-014-tasks.md). Contrato:
[§0 y §3](../specs/03-contratos-integracion.md). Datos sintéticos únicamente; sin Render, Supabase alojado ni n8n.

## Resumen

| Dato | Valor |
|---|---|
| Fecha | 2026-11-16, 16:43–16:47 UTC |
| Run | `qa014-52f4c2` (prefijos `syn-qa014-52f4c2-*`, `qa-qa014-52f4c2-*@example.test`, `[syn] QA qa014-52f4c2`) |
| Código | `main` `f2d1cdb` (merge del pull request), migraciones 0000–0007 |
| Escenarios | **59 escenarios distintos, 60 ejecuciones** (el signup de A se ejecutó dos veces para probar el duplicado) |
| Resultado | **60/60 ejecuciones PASS** |
| Solicitudes HTTP | **55**, todas a `127.0.0.1:3400` |
| Duplicados | 0 (ventas, claves de evento, contactos, atribuciones por venta y por oportunidad) |
| Fallos / correcciones | 0 / ninguna |

## Entorno

- Proyecto Compose aislado `crm-qa014` sobre el `compose.yaml` del repositorio, con volumen propio `crm-qa014_db-data`.
  - App en `127.0.0.1:3400`; PostgreSQL publicado solo en `127.0.0.1:55433` mediante un override local.
  - El 55432 lo ocupaba otro contenedor local, ajeno a este QA, que no se tocó.
- `migrate` (perfil `tools`) aplicó 0000–0007 y `docker/db/app-grants.sql`.
  - Verificado en solo lectura: 8 filas en `drizzle.__drizzle_migrations` con el SHA-256 de cada archivo de `drizzle/`.
  - Grants de `crm_app` idénticos a `app-grants.sql`; `crm_app` y `crm_owner` sin atributos elevados.
- Configuración de la app: `DATABASE_URL` hacia `db:5432` como `crm_app`; `SUPABASE_URL` vacío, así que sin login ni UI; sin `RENDER`.
  - Los tokens de signup y compra se leyeron de un archivo local fuera del repositorio y nunca se imprimieron.
- Herramientas (scratchpad local, **no versionadas**):
  - un runner de webhooks que solo acepta hosts loopback;
  - un runner de dominio en Vitest que llama a las funciones de `src/crm/` como `crm_app`;
  - consultas de verificación ejecutadas con `default_transaction_read_only=on`.

## Bloque A — eventos comerciales (webhooks)

| Caso | Esperado | Obtenido | Resultado |
|---|---|---|---|
| Signup ×6 (cuentas A–F) | 200 `processed`, contacto creado | 6 × `processed`, 6 contactos | PASS |
| Signup repetido (A) | `duplicate`, mismo evento | `duplicate`, mismo ID | PASS |
| Compra confirmada (v1) | `processed`, `won` en la oportunidad A, MXN asignado | Exactamente eso; la oportunidad pasa a `ganada` | PASS |
| Confirmada sin importe (v2) | `needs_review` / `pending_review` (`missing_amount`) | Exactamente eso; el evento conserva el origen `confirmed` | PASS |
| Confirmada en USD (v2b) | `needs_review` (`unsupported_currency`) | Exactamente eso; la venta conserva USD, sin cambiarla a MXN | PASS |
| Sin `sale_id`, sin `external_account_id`, importe `1,500` | 400 con el nombre del campo | 400 `data.sale_id`, `data.external_account_id` y `data.amount` | PASS |
| Sospechosa (`pending_review` con importe y fecha, v3) | `processed`, `pending_review`, sin atribución | Exactamente eso | PASS |
| Confirmada sin `occurred_at` (v4) | `needs_review` / `pending_review` (`missing_occurred_at`) | Exactamente eso | PASS |
| Reparación de la fecha de v4, 4 entregas en paralelo | 1 `processed won` y 3 `duplicate`, con el mismo evento y la misma venta | Exactamente eso; evento marcado `repaired`, oportunidad B `ganada` | PASS |
| Reenvío de v4 tras la reparación | `duplicate won` | Exactamente eso; la fecha reparada no cambia | PASS |
| Recarga automática exitosa (v10) y su reenvío | `processed won` con `is_autocharge`; luego `duplicate` | Exactamente eso; oportunidad C `ganada` | PASS |
| Recarga automática fallida (`success=false`, v11) ×2 | `ignored unsuccessful`, sin venta | 2 × `ignored`; 1 sola fila técnica `:unsuccessful`, sin contacto ni venta | PASS |
| Recarga automática retenida (`pending_review`, v11b) | `processed pending_review` | Exactamente eso | PASS |
| Reintentos de v1: 3 secuenciales y 5 en paralelo | `duplicate`, mismos IDs | 8 × `duplicate won`, sin filas nuevas | PASS |
| Primera entrega concurrente (v14, 6 en paralelo) | 1 `processed` y 5 `duplicate` | Exactamente eso: 1 venta y 1 evento | PASS |
| v1 con otro importe | `needs_review` (`amount_mismatch`), sin sobrescribir | Exactamente eso; el importe sigue siendo 1.00 | PASS |
| v1 enviada como `pending_review` tras la confirmación | `duplicate won`, nunca degrada | Exactamente eso | PASS |
| DC-12/13: compra anterior a la oportunidad D (v12a) | `processed none` | Exactamente eso | PASS |
| DC-12/13: compra tras cerrar D como perdida (v12b) | `closed_kept`; D sigue `perdida` | Exactamente eso; sin `won_at` ni `stage_changed` | PASS |
| DC-12/13: segunda compra de D (v12c) | `processed none` (una compra por oportunidad) | Exactamente eso | PASS |
| DC-12/13: reabrir D con una compra atribuida | `{ok:false, kind:"closed"}` | Exactamente eso; D sigue `perdida` | PASS |
| `sandbox=true` ×2 | `ignored sandbox`, sin filas | Exactamente eso: 0 ventas, 0 eventos, ningún contacto | PASS |
| Token inválido / `text/plain` / `schema_version` 2 | 401 / 415 / 422 | 401 `unauthorized` sin efectos; 415 y 422 | PASS |
| Confirmación del origen tras el rechazo del admin (v6) y su reenvío | `needs_review` (`sale_rejected`) y luego `duplicate` | Exactamente eso; la venta sigue `rejected` | PASS |

## Bloque B — revisión del admin (funciones de dominio)

Se probaron `confirmPendingSale` y `rejectPendingSale` (`src/crm/sale-review.ts`) con 2 admins y 1 usuario sin rol de
admin, todos sintéticos.

| Caso | Esperado | Obtenido | Resultado |
|---|---|---|---|
| Confirmar v5 capturando la fecha, con nota | `confirmed`, MXN, `won` en la oportunidad E, auditada | Exactamente eso; `reviewed_by`, `review_note` y actividades a nombre del admin | PASS |
| Confirmar v2 capturando el importe, con nota | `confirmed` 350.00 MXN | Exactamente eso | PASS |
| Confirmar v2b (USD) sin capturar el importe | `invalid` (`amount`), sin cambiarla a MXN | Exactamente eso | PASS |
| Confirmar v2b con el importe en MXN y nota | `confirmed` 18.50 MXN | Exactamente eso | PASS |
| Confirmar la sospechosa v3 tal como llegó | `ok`, sin nota obligatoria | Exactamente eso | PASS |
| Rechazar v6 con motivo | `rejected`, auditada, sin atribución | Exactamente eso | PASS |
| Nota obligatoria: capturar el importe sin nota | `invalid` (`note`) | Exactamente eso; la venta no cambia | PASS |
| Fechas imposibles o futuras (30-feb, 29-feb-2026, 31-abr, mes 13, 24:00, 2099) | `invalid` (`occurred_at`) ×6 | Exactamente eso; la venta no cambia | PASS |
| Motivo de rechazo ausente, vacío, solo espacios, numérico o de 1001 caracteres | `invalid` (`reason`) ×5 | Exactamente eso; v7 sigue `pending_review` | PASS |
| Usuario sin rol de admin confirma o rechaza | `forbidden` | Exactamente eso; `reviewed_by` nulo | PASS |
| Confirmar v5 por segunda vez | `conflict`, sin efectos | Exactamente eso; conteos de atribuciones y actividades sin cambio | PASS |
| Concurrencia: confirmar, rechazar y confirmar v13 a la vez (2 admins) | 1 gana y 2 `conflict` | Exactamente eso | PASS |
| Dashboard | Cuenta solo ventas `confirmed` con fecha y en MXN | 12 ventas / 378.50, igual que SQL; excluye la `rejected` y las `pending_review` | PASS |

## Idempotencia, atribución y recarga automática

- **Idempotencia:**
  - Respuestas HTTP: 18 `processed`, 21 `duplicate`, 6 `needs_review`, 4 `ignored`, 3 × 400, 1 × 401, 1 × 415 y 1 × 422.
  - Las 21 entregas repetidas o concurrentes devolvieron `duplicate` con los mismos IDs.
  - Ninguna venta, clave de evento, contacto ni atribución está duplicada.
  - En las carreras de la primera entrega (4 y 6 en paralelo) hubo exactamente un `processed`.
  - `pg_stat` registra 4 borrados en `integration_events`. No son `DELETE` (`crm_app` no tiene ese permiso): son inserciones especulativas abortadas por `ON CONFLICT` durante la concurrencia. 27 inserciones − 4 = 23 filas vivas = 6 de signup + 17 de compra.
- **Atribución (DC-12/DC-13):**
  - Hay 5 atribuciones: v1, v4, v10 y v5 con `won`, y v12b con `closed_kept`.
  - No se atribuyeron las compras anteriores a la oportunidad, las segundas compras de una oportunidad, las ventas pendientes ni la rechazada.
  - La oportunidad cerrada como perdida no se reabre.
- **Recarga automática:**
  - La exitosa se atribuye igual que una compra normal.
  - La fallida no crea venta ni contacto y es idempotente.
  - La retenida queda `pending_review`.

## Estado final de la base local

- **Negocio:** 3 usuarios, 6 contactos, 6 identificadores, 5 oportunidades (4 `ganada`, 1 `perdida`) y 15 ventas (12 `confirmed`, 2 `pending_review`, 1 `rejected`).
- **Registro:** 5 atribuciones y 20 actividades.
- **Integración:** 23 eventos (18 `processed`; 5 `needs_review`, todos con motivo) y 5 fallos de entrega: 3 con 400, 1 con 415 y 1 con 422.
- **Datos:** ninguna fila sin el prefijo del run, y escrituras solo en las tablas de negocio previstas.

## Limitaciones de cobertura

- **UI de revisión «Compras por validar»:** no existe todavía (Tarea 4). Sin Supabase Auth local tampoco se probaron el login ni las pantallas.
- **Server actions** (`src/app/app/admin/compras/actions.ts`): se probaron las funciones de dominio que esas actions llaman, no las actions.
- **W2/W3 y n8n:** no se probaron, porque no se importaron ni activaron. Los «reintentos» de este QA son reenvíos al CRM, que prueban su idempotencia, no la política de reintento de W3 (H4, pendiente de aprobación).
- **Validación de fechas en `FieldReader.instant` y en `campos.js` (H2):** fuera de alcance.
- **Render:** no se ha probado en la URL desplegada. Las pruebas mínimas en Render requieren una autorización aparte, porque dejan datos sintéticos que no se pueden limpiar.
- **El entorno `crm-qa014`** sigue activo; su destrucción requiere una autorización aparte.
