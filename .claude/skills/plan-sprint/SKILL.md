---
name: plan-sprint
description: Planifica un sprint del Mini CRM a partir de requisitos responsable del producto, decisiones DC, criterios AC y dependencias. Úsala antes de implementar o al replanificar.
disable-model-invocation: true
---
# Planificar sprint — Mini CRM

## Entrada
El usuario indica el número de sprint y, si existe, su objetivo. Si falta el número, solicita únicamente ese dato. Lee primero `CLAUDE.md`, `docs/requirements/`, `docs/specs/`, `docs/architecture/`, `docs/planning/` y `docs/testing/` pertinentes. Comprueba estado real de `main` y PR previos; no supongas que una propuesta está aprobada.

## Procedimiento
1. Define un resultado vertical y demostrable, acotado para sesiones interrumpibles. No equipares sprint con día calendario; estima esfuerzo y dependencias sin prometer 15 días.
2. Traza cada tarea a `responsable del producto-*`, `DC-*` y `AC-*`; separa requisitos confirmados de recomendaciones `R-*` y pendientes `P-*`.
3. Explicita precondiciones, archivos afectados, cambios de esquema/migraciones, pruebas unitarias, integración y E2E, datos sintéticos, rollback y riesgos.
4. Divide el trabajo en pasos de 20–60 minutos con checkpoints retomables. Identifica qué pasos pueden hacerse sin intervención humana.
5. Aplica DC-10: solución más simple que cumpla requisitos sin sacrificar seguridad, integridad ni portabilidad.
6. Si una decisión afecta reglas de responsable del producto, seguridad, contratos productivos, datos o despliegues, márcala como bloqueo y pide aprobación; no inventes respuesta.
7. Escribe un plan en `docs/planning/sprints/sprint-NNN.md` con: objetivo, alcance/no alcance, trazabilidad, dependencias, pasos, criterios de aceptación, comandos de prueba, riesgos, evidencia y estado **PENDIENTE DE APROBACIÓN**. Si el archivo ya existe, actualízalo preservando decisiones previas.

## Puerta de aprobación
No implementar, migrar bases reales, modificar n8n, desplegar ni fusionar PR. Puedes preparar una rama y PR exclusivamente documental si el usuario lo solicita. Espera aprobación explícita del plan del sprint antes de ejecutar `/implement-sprint`.

## Respuesta breve
Entrega objetivo, tareas, bloqueos, estimación, archivos del plan y decisión solicitada. No declares aprobado lo que no lo esté.
