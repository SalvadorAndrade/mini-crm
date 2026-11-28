# Planificación

## Propósito
Esta carpeta contendrá el desglose del trabajo, prioridades, dependencias, riesgos, hitos de 15 días hábiles y criterios para comunicar desviaciones.

## Estado
El encargo de responsable del producto establece hitos en los días 1, 3, 7, 11 y 15.
- El Sprint 000 (bootstrap) está cerrado en `main`: ver [sprint-000-bootstrap-execution.md](sprint-000-bootstrap-execution.md) y [evidencias](../testing/sprint-000-evidence.md).
- El impacto de la especificación en el plan está en [impacto-especificacion-plan.md](impacto-especificacion-plan.md).
- El [plan maestro de sprints](plan-maestro-sprints.md) define la secuencia 001–013 (008 flexible, 014 reservado), los hitos D1 (2026-11-02), D3 (2026-11-04), D7 (2026-11-10), D11 (2026-11-17) y D15 (2026-11-23), y los workflows de n8n W1–W3 a entregar en `integrations/n8n/`.
- Cada sprint se planifica en detalle en `sprints/sprint-NNN.md` mediante `/plan-sprint` y requiere aprobación propia antes de implementarse.
- [Sprint 001](sprints/sprint-001.md) (infraestructura de evaluación): fusionado y desplegado en Render Free; cierre de D1 pendiente de P-11.
- [Sprint 002](sprints/sprint-002.md) (acceso y estructura visual): plan aprobado e implementación fusionada (pull request); desplegada LIVE en Render (`0bab896`); validación visual manual pendiente.
- [Sprint 003](sprints/sprint-003.md) (contactos y oportunidades): plan **aprobado** el 2026-11-02 (D-003-1…7); implementación en `feature/003-contactos-oportunidades`.

- [Optimización de GitHub Actions](ci-optimizacion-actions.md) (P1–P3): P2 y P3 en PR-1; P1 pendiente de checks obligatorios.

## Convenciones
- Separar entregables funcionales de tareas de documentación.
- Cada tarea debe referenciar requisitos y criterios de aceptación.
- Registrar dependencias, estimación, estado, evidencia de finalización y riesgos.
- Alertar sobre riesgos de hito en cuanto se detecten, con datos concretos.
