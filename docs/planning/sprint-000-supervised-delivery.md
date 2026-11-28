# Sprint 000 — Flujo supervisado e infraestructura de evaluación

**Estado:** propuesto; pendiente de validación técnica y aprobación del PR.
**Responsable:** responsable del proyecto.
**Objetivo:** habilitar entregas repetibles mediante Claude Code, GitHub, CI, Vercel y Supabase sin tocar producción.

## Restricciones y fuentes
- Leer `CLAUDE.md`, `docs/requirements/`, `docs/specs/` y `docs/architecture/adr-001-deployment-portability.md`.
- No implementar funcionalidades CRM ni cambiar workflows productivos.
- No fusionar PR automáticamente. El responsable autoriza cada merge.
- No registrar secretos, datos personales ni credenciales.
- No declarar despliegues o pruebas exitosas sin URL, ejecución y evidencia.
- Confirmar elegibilidad y límites vigentes de planes gratuitos, especialmente uso empresarial de Vercel.

## Entregables
1. Auditoría de stack, repositorio, requisitos y decisiones pendientes; propuesta mínima de arquitectura con ADR si hace falta.
2. Definición de ambientes local, preview y evaluación, separando credenciales y datos.
3. Aplicación mínima desplegable con healthcheck y persistencia de prueba, solo después de aprobar stack y diseño.
4. Pipeline CI: lint, typecheck, tests, build y revisión de migraciones según stack seleccionado.
5. Preview Vercel por PR, con variables no sensibles y documentación de conexión.
6. Supabase de evaluación, migraciones versionadas y política de no ejecutar migraciones destructivas automáticamente.
7. Dockerfile/Compose y .env.example para entorno alternativo; smoke test reproducible.
8. Instrucciones para Claude Code y QA independientes, plantilla de PR y reporte de sprint.
9. Evidencia de una ejecución completa PR → CI → preview → revisión → merge autorizado → smoke test.

## Protocolo de agentes
- **PM (ChatGPT):** mantiene backlog, dependencias y criterios; prepara el sprint siguiente solo tras revisar evidencias.
- **Developer (Claude Code):** implementa exclusivamente el sprint aprobado en rama `feature/<id>-<slug>`; prueba y abre PR; no fusiona.
- **QA (sesión separada):** revisa diff, requisitos, CI, preview, seguridad y regresiones; informa PASS/FAIL/BLOCKED con evidencia.
- **responsable del proyecto:** aprueba cambios de alcance, migraciones de riesgo y merge.

## Puertas de control
- G0: confirmar arquitectura, stack, proveedores, costos y permisos.
- G1: aprobar plan y alcance antes de implementar.
- G2: CI verde y QA aprobado antes de fusionar.
- G3: smoke test en URL y persistencia verificada antes de cerrar sprint.
- G4: PM actualiza backlog y solo entonces prepara el siguiente sprint.

## Reporte obligatorio
- Sprint y commit SHA
- PR y CI run URL
- Preview URL y estado del despliegue
- Migraciones aplicadas, entorno y rollback
- Criterios de aceptación: PASS/FAIL/BLOCKED con evidencia
- Riesgos, desviaciones y tareas pendientes
- Siguiente acción propuesta

## Criterios de aceptación
- Ningún cambio a producción o workflow existente.
- Una rama y PR demuestran el flujo supervisado.
- Pipeline y preview realmente ejecutados; si falta acceso, registrar BLOCKED.
- Una prueba de persistencia y un smoke test documentados.
- Portabilidad validada mediante Compose o marcada pendiente, nunca supuesta.
- Revisión humana requerida para merge y migraciones sensibles.

## Dependencias abiertas
- Confirmar stack y mecanismo de autenticación portables.
- Verificar conexiones/permisos de Vercel y Supabase.
- Revisar restricciones de uso y cuotas de cada plan.
- Definir ambiente de evaluación y datos sintéticos.
