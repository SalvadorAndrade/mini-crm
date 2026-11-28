# Evidencia — Sprint 010 (W2 y W3 en n8n, local)

Plan: [sprint-010.md](../planning/sprints/sprint-010.md). Datos sintéticos únicamente; sin secretos ni datos personales.
No se activó, importó ni ejecutó ningún workflow en n8n, no se envió ningún evento a producción ni a evaluación, y no se
tocó Supabase alojado ni Render.

## Entregables

| Archivo | Estado |
|---|---|
| `integrations/n8n/workflows/crm-signup.json` (`CRM - Signup → CRM`) | Generado con `n8n-build.mjs`; inactivo; sin credenciales asignadas |
| `integrations/n8n/workflows/crm-compra.json` (`CRM - Compra → CRM`) | Ídem |
| `integrations/n8n/README.md` §6 | Lista de importación, credenciales, prueba manual y enganche propuesto (no ejecutado) |
| `integrations/n8n/history/CHANGELOG.md` | Entrada del 2026-11-08 |

W1 (`datos-crm.json`) se reutiliza sin cambios: la regeneración produce el mismo archivo.

## Pruebas locales (rama `feature/010-n8n-signup-compra`)

| Prueba | Resultado |
|---|---|
| `npm run typecheck`, `npm run lint` | OK |
| `npm test` (incluye `test/n8n-commerce.test.ts`, 21 casos) | 232/232 |
| `npm run test:integration` (PostgreSQL 17, RLS como `crm_app_test`; incluye `commerce-n8n.int.test.ts`, 10 casos) | 190 OK, 1 todo |
| `n8n-json-check.mjs` sobre `crm-signup.json` y `crm-compra.json` | Sin hallazgos; 0 credenciales; no invocan workflows |

**Cobertura de contrato vía workflow → receptor real:** signup §2 casos 1, 2, 3, 5 y 6; compra §3 casos 1, 2, 3, 4, 5,
11 y 13, y el 12 cortado antes del envío. Los demás casos (concurrencia, credencial inválida, base caída) dependen
solo del receptor y siguen cubiertos por las pruebas del Sprint 007.

**Requisitos de la autorización:**

| Requisito | Evidencia |
|---|---|
| Idempotencia | Repeticiones → `duplicate` sin efectos (signup ×3, compra ×5); `pending_review` → `confirmed` cuenta una vez; una revisión posterior no degrada |
| Manejo de errores | Faltan cuenta, venta, fecha de alta, importe o moneda → el nodo falla **antes** del envío con los nombres de campo; nada llega al CRM. Reintentos del nodo HTTP: 3 × 5 s |
| Autenticación | Header Auth por origen (variante B, DC-14); el JSON no lleva credenciales ni valores |
| Datos sensibles en logs | Los mensajes de error no incluyen valores (probado); «Resultado» devuelve solo estado e IDs; `utm_*`, `ip`, `useragent`, `fb`, `affil`, `ticket` y `paymentMethod` no salen de n8n; `integration_events.payload_minimized` no contiene correo, teléfono, IP ni UTM (probado); las ejecuciones correctas no guardan datos en n8n |

## Limitaciones

- **Sin n8n en la prueba (D-010-1, ADR-005):** se ejecutan los nodos Code y se envía su salida a las rutas reales. La
  importación, el trigger *passthrough*, el nodo HTTP con la credencial y su política de reintentos se comprueban
  en la importación inactiva que hace responsable del proyecto. Las versiones de nodo son las que ya ejecuta la instancia con W1.
- **Fechas y moneda (P-06, P-07):** el payload auditado de workflow de signup de origen y 17 no trae fecha efectiva ni moneda. Con él, W2 **no
  envía** (la fecha de alta es obligatoria) y W3 envía la compra **sin atribución** (`needs_review`) o, si es una
  confirmada sin moneda configurada, **no envía**. La conexión productiva necesita que el backend confirme esos campos.
- **`sandbox` (P-13):** se transmite; el CRM lo guarda sin cambiar el tratamiento (D-007-3).

## Ajuste: simuladores para probar dentro de n8n (2026-11-08, rama `feature/010-simuladores-n8n`)

Revisión previa: W2 y W3 ya usan el trigger «When Executed by Another Workflow» (v1.1, *passthrough*); no se
reconstruyeron. La regeneración deja W1, W2 y W3 idénticos.

| Prueba | Resultado |
|---|---|
| `test/n8n-simulators.test.ts` (9 casos): JSON = fuentes, sin credenciales ni `pinData`, solo Manual Trigger → Code → Execute Sub-workflow, elementos con fecha explícita, MXN solo en el simulador, eventos aceptados por los parsers del CRM | OK |
| `commerce-n8n.int.test.ts`: simulador signup → W2 → receptor **local** (`processed`, `duplicate`); oportunidad; simulador compra → W3 (`pending_review`, `won`, `duplicate`): 1 venta confirmada MXN 1500.00, 1 atribución | OK (11/11) |
| `n8n-json-check.mjs` sobre ambos simuladores | Sin hallazgos |
| Suites completas: typecheck, lint, `npm test`, `npm run test:integration`, `n8n-build.mjs --check` | OK · 241/241 · 191 OK + 1 todo · al día |

No se ejecutó ningún evento contra el CRM alojado.

Fusionado en el pull request (`main` @ `b53cf72`).

## Mejora anotada (no bloqueante)

Permitir en los simuladores repetir eventos sintéticos con identificadores y fechas estables (hoy `signed_up_at` y
`occurred_at` son la hora de ejecución y `saleId` es nuevo en cada ejecución), para reproducir exactamente una prueba
manual y comprobar `duplicate` entre ejecuciones distintas. Pedida por responsable del proyecto el 2026-11-08.

## Pendiente (responsable del proyecto)

Importar W2, W3 y los simuladores; configurar el ID de W2/W3 en los simuladores y ejecutarlos (README de n8n §6.2).
Cuando lo decidas, los eventos sintéticos llegan al CRM de evaluación. El resultado se anota en el CHANGELOG de n8n y
aquí.
