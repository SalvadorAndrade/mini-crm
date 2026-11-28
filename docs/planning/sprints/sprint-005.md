# Sprint 005 — Bandeja idempotente y receptor de Crisp

**Estado:** plan de ejecución del alcance aprobado en el plan maestro. Ejecución autónoma conforme a [política de autonomía operativa](../../operations/autonomia-operativa.md).\
**Base:** `main` después del Sprint 004.\
**Objetivo:** recibir de forma segura el evento `crm_info` y procesarlo de manera idempotente en el Mini CRM, dejando el endpoint listo para que el workflow W1 de n8n lo consuma en el Sprint 006.

## 1. Alcance y trazabilidad

- Requisitos: PRD-RF-003, PRD-RF-004, PRD-RF-009, PRD-RNF-004.
- Decisiones: DC-03, DC-09, DC-11, DC-14.
- Recomendaciones: R-18 (rutas propuestas para webhooks); P-09 (retención de payloads minimizados, pendiente de decisión).
- Criterios: AC-CRP-01–06, AC-CON-02 y AC-CON-03.
- Entregable visible: receptor `POST /api/webhooks/crisp`, probado con scripts reproducibles contra la URL de evaluación, con autenticación, idempotencia y persistencia.

Este sprint no implementa el workflow W1; corresponde al Sprint 006. Tampoco modifica n8n o Crisp productivos.

## 2. Resultado funcional

Al recibir un evento válido y autenticado `crm_info`:

1. Validar transporte, tamaño, versión, tipo y esquema estricto del payload.
2. Autenticar el emisor según DC-14. Usar HMAC-SHA256 si el flujo puede firmar exactamente los bytes enviados; si eso no se demuestra en la prueba local de n8n, usar token Bearer aleatorio de al menos 32 bytes sobre HTTPS. No aceptar ambas variantes por comodidad ni registrar el secreto.
3. Calcular una clave de idempotencia estable: `event_id` cuando exista; de lo contrario `crisp:<session_id>:<occurred_at>`.
4. Registrar el evento y sus efectos de negocio en una única transacción PostgreSQL.
5. Resolver el contacto con las reglas existentes de identidad; no fusionar contactos.
6. Reutilizar la oportunidad ya vinculada a `crisp_session_id` o crear una nueva en etapa `nueva`, origen `crisp`.
7. Responder `processed`, `duplicate` o `needs_review` con los IDs persistidos y sin exponer datos sensibles.

Una repetición concurrente debe producir una sola oportunidad por conversación y una sola fila de evento por clave.

## 3. Tareas de implementación

### 3.1 Persistencia y migración
- Añadir al esquema Drizzle `integration_events` e `integration_failures` según [modelo de datos §3](../../architecture/modelo-datos.md#3-modelo-lógico).
- Índice único `(source, idempotency_key)`; índices de consulta para estado y fecha de recepción.
- Guardar solo payload minimizado y validado; excluir mensajes de Crisp, IP, user-agent, UTM, datos fiscales, credenciales y campos desconocidos.
- Registrar fallos sin payload, con código estable, HTTP status, origen, hash de clave y timestamp.
- Grants mínimos para `crm_poc_app`; RLS coherente con el modelo existente y sin privilegios para roles públicos.
- Migración aditiva, probada localmente y aplicada al Supabase de evaluación según la política operativa.

### 3.2 Endpoint y dominio
- Implementar `POST /api/webhooks/crisp` como ruta pública de webhook: no requiere cookie ni CSRF, pero sí autenticación de emisor.
- Validar `Content-Type: application/json`, UTF-8, máximo 64 KiB y `schema_version = "1"`.
- Aceptar únicamente `event_type = "crisp.crm_info"` y los campos definidos en [contrato §1](../../specs/03-contratos-integracion.md#1-crisp--datos-crm).
- Comparar credenciales en tiempo constante; rechazar credenciales inválidas con 401 sin efectos.
- No devolver valores del payload ni detalles internos en errores.
- Resolver identidad y crear/reutilizar oportunidad dentro de la misma transacción que registra el evento.
- Manejar conflicto de identidad como `needs_review`; nunca reasignar identificadores ni fusionar contactos.
- Manejar duplicados tanto por clave de evento como por `crisp_session_id`, incluyendo reintentos concurrentes.

### 3.3 Pruebas y herramientas
- Pruebas unitarias de autenticación, validación de payload, clave de idempotencia y minimización.
- Pruebas de integración con PostgreSQL real (Docker) para todos los casos del contrato.
- Concurrencia: mismo evento en paralelo y eventos distintos de la misma conversación.
- Script reproducible que envíe payloads sintéticos al endpoint local y de evaluación; nunca datos reales.
- Verificar que logs y respuestas no contengan secretos, correo, teléfono ni cuerpo completo.
- Ejecutar lint, typecheck, unitarias, integración, E2E aplicables, build, hygiene y compose-smoke.

## 4. Casos de aceptación

| Caso | Resultado esperado | Criterio |
|---|---|---|
| Conversación nueva, evento válido | Contacto resuelto/creado y oportunidad `nueva` vinculada a la sesión | AC-CRP-01 |
| Mismo evento 3 veces | Una fila de evento y una oportunidad; las repeticiones devuelven los mismos IDs | AC-CRP-02 |
| Mismo evento concurrente | Una sola ejecución efectiva, sin errores de unicidad expuestos | AC-CRP-02 |
| Conversación ya vinculada, incluso perdida/ganada | Reutiliza la oportunidad existente y responde `duplicate` | AC-CRP-03 |
| Otra conversación del mismo contacto | Reutiliza contacto y crea otra oportunidad | AC-CRP-04 |
| Enriquecimiento `error` o `not_found` | Se crea oportunidad sin exigir `external_account_id` | AC-CRP-05 |
| Falta `session_id` o payload inválido | 400 sin efectos | Contrato §1 |
| Credencial inválida | 401 sin efectos | AC-CRP-06 |
| Operador desconocido | Oportunidad sin responsable | Contrato §1 |
| Identificadores en conflicto | `needs_review`, sin fusión ni reasignación | AC-CON-03 |

## 5. Retención y privacidad

P-09 sigue abierto: el modelo recomienda 90 días para payloads minimizados, pero no se adopta una retención definitiva ni se crea una tarea de borrado en este sprint sin decisión explícita de responsable del proyecto. Mientras tanto:
- Persistir solo el mínimo contractual necesario.
- No almacenar mensajes de conversación ni datos no requeridos.
- No crear cron ni limpieza automática.
- Documentar el volumen y la política temporal pendiente; proponer 90 días para decisión.

## 6. Fuera de alcance

- Construcción o importación de W1 en n8n (Sprint 006).
- Modificación, activación o ejecución de workflows productivos.
- Modificación del workflow Crisp `workflow de Crisp existente (identificador omitido)` en producción.
- Lecturas a la API del sistema de origen con efectos laterales.
- Signup y compra (Sprint 007 y 010).
- Dashboard, atribución y administración.
- Datos reales de clientes o conversaciones reales.

## 7. Riesgos y decisiones de implementación

- **P-04:** el payload real del trigger Crisp y el timestamp/ID de evento aún deben verificarse. El endpoint implementa el contrato lógico versionado; no se inventan campos reales. El workflow W1 se adapta al contrato cuando se inspeccione el trigger en Sprint 006.
- **P-15:** la viabilidad de HMAC en la instalación de n8n se verifica en Sprint 006. Para pruebas del endpoint, usar la variante seleccionada y documentar la decisión antes de conectar W1.
- **R-18:** las rutas son propuestas técnicas; este sprint implementa únicamente la ruta Crisp definida en el plan maestro y contrato.
- **P-09:** no bloquea el receptor; la política de retención queda pendiente.
- Ninguna consulta a responsable del producto es necesaria para el trabajo local/sintético. Los cambios productivos siguen fuera del alcance.

## 8. Secuencia y definición de terminado

1. Inspeccionar el estado de `main`, pull request fusionado y despliegue del Sprint 004.
2. Crear rama de trabajo desde el HEAD actualizado.
3. Implementar migración, receptor, dominio y pruebas en local.
4. Revisar SQL y compatibilidad; aplicar migraciones aditivas (`0004`, `0005`) a Supabase de evaluación con postchecks; sin respaldo completo (migración rutinaria, ver autonomía §Supabase).
5. Abrir PR; CI completo en verde; corregir hallazgos.
6. Fusionar a `main` conforme a la política de autonomía.
7. Desplegar el SHA fusionado en Render y verificar health checks y endpoint.
8. Registrar evidencia sin secretos ni datos personales.

El sprint termina cuando AC-CRP-01–06 y AC-CON-02/03 están demostrados por pruebas y el endpoint responde correctamente en la URL desplegada. No se considera terminado por tener solo el código o los documentos.
