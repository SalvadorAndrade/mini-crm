---
name: implement-sprint
description: Ejecuta un sprint aprobado del Mini CRM en una rama aislada, con pruebas, checkpoints y PR sin merge ni despliegue.
disable-model-invocation: true
---
# Implementar sprint — Mini CRM

## Precondiciones
Recibe número de sprint. Lee `CLAUDE.md`, `docs/planning/sprints/sprint-NNN.md`, los `responsable del producto-*`, `DC-*`, `AC-*` vinculados y ADR aplicables. Comprueba que el plan está explícitamente aprobado por responsable del proyecto; si no, **detente** y deriva a `/plan-sprint`. Comprueba rama, estado de trabajo y cambios ajenos antes de editar; nunca descartes cambios del usuario.

## Ejecución
1. Trabaja en rama `feature/NNN-descripcion` desde `main` actualizado, salvo instrucción explícita distinta. Un sprint, un PR; no trabajar directamente en `main`.
2. Implementa únicamente el alcance aprobado en incrementos pequeños. Después de cada incremento deja checkpoint duradero en el plan: hecho, pruebas, archivos, bloqueos y próximo paso. Mantén el estado apto para reanudación.
3. Sigue DC-10. Resuelve decisiones técnicas menores de forma simple y documentada; **detente** ante cambios de reglas de negocio, permisos, secretos, contratos externos, datos productivos, arquitectura o alcance.
4. Cuando haya esquema, crea migraciones versionadas y pruebas de aplicación/rollback en entorno de prueba; no ejecutes migraciones sobre producción. Valida idempotencia y concurrencia para eventos, cuando aplique.
5. Usa datos sintéticos. No incluyas credenciales, correos reales ni payloads sensibles. No alteres workflows existentes de n8n ni sistemas productivos. Crisp y eventos de compra/signup mantienen sus autorizaciones y fases.
6. Antes del PR ejecuta, según aplique, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run db:check` y E2E/smoke con servicios de prueba. Reporta cada resultado real, incluyendo los no ejecutados y su motivo.
7. Verifica los criterios `AC-*` relevantes; añade pruebas de regresión. No declares un criterio superado solo porque compila. Comprueba riesgos de cuotas/portabilidad y el diseño visual cuando haya UI.
8. Actualiza documentación y checkpoint; prepara PR con resumen, trazabilidad, evidencia, migraciones, riesgos, decisiones menores y pasos manuales de validación. Si la CI falla, corrige o explica el bloqueo antes de solicitar revisión.

## Límites absolutos
No hacer merge, habilitar despliegue, modificar configuración de Render/Supabase, aplicar cambios productivos, ejecutar workflows de producción ni exponer secretos sin autorización explícita correspondiente. No ampliar alcance para cerrar pendientes `P-*` por cuenta propia.

## Entrega para revisión rápida
PR y SHA; estado de CI; criterios AC cumplidos/no cumplidos; pruebas con resultados; migraciones; riesgos/bloqueos; qué debe revisar responsable del proyecto (máximo cinco puntos). Detente esperando `/review-sprint` y autorización de merge.
