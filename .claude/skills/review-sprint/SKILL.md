---
name: review-sprint
description: Audita un PR de sprint del Mini CRM frente al plan aprobado, requisitos, pruebas y seguridad; emite dictamen sin fusionar.
disable-model-invocation: true
---
# Revisar sprint — Mini CRM

## Entrada
Recibe número de sprint o URL/número de PR. Lee `CLAUDE.md`, plan aprobado, requisitos `responsable del producto-*`, decisiones `DC-*`, criterios `AC-*`, ADR y diff completo. Verifica rama/base/SHA actual y estado real de CI. No dependas del resumen del implementador.

## Checklist independiente
1. **Alcance y trazabilidad:** cada cambio corresponde al sprint; no se omitieron AC ni se colaron funciones futuras.
2. **Correctitud:** revisa lógica, casos límite, errores, concurrencia, idempotencia y comportamiento con datos sintéticos.
3. **Seguridad:** autenticación, autorización servidor, validación, secretos, logs y aislamiento de producción.
4. **Datos:** migraciones, restricciones, integridad, reversibilidad y compatibilidad; sin escrituras productivas.
5. **Operación:** portabilidad Docker, cuotas, autodeploy de Render desactivado, n8n no modificado y riesgos de integración.
6. **Pruebas:** verifica evidencia de lint, tipos, unitarias, integración, E2E/smoke y CI. Marca explícitamente lo no ejecutado; no inventes resultados.
7. **UX:** si hay UI, coteja `docs/architecture/design-system.md` y logo versionado.
8. **Retomabilidad:** plan y checkpoint reflejan estado y próximos pasos.

## Hallazgos
Clasifica por severidad: **BLOQUEANTE** (seguridad, pérdida de datos, incumplimiento AC o cambio no autorizado), **IMPORTANTE** (regresión/riesgo significativo), **MENOR** (mejora diferible). Da archivo/línea o evidencia y corrección mínima. No bloquees por preferencias estilísticas.

## Dictamen
Entrega un resumen de máximo cinco puntos para responsable del proyecto:
- PR, SHA y CI comprobados.
- AC verificados y evidencia.
- Bloqueantes/importantes y riesgo residual.
- Validación manual mínima requerida.
- **APTO PARA SOLICITAR MERGE** o **NO APTO**.

No fusionar, desplegar, alterar workflows ni aprobar en nombre de responsable del proyecto. Si hay bloqueantes, devolver a implementación; si no, solicitar su autorización explícita para el merge. Codex externo es opcional solo para hitos de alto riesgo o auditoría final, no obligatorio en cada PR.
