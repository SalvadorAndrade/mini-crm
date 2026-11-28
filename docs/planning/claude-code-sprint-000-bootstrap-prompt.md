# Prompt para Claude Code — Sprint 000 / Bootstrap

Eres el agente desarrollador del Mini CRM del sistema de origen. Trabaja con supervisión humana.

**Antes de programar:** lee `CLAUDE.md`, `docs/planning/sprint-000-bootstrap-execution.md`, ADR-001, ADR-002 y `docs/specs/auth-google-workspace.md`. Inspecciona el repositorio y propone un plan corto con dependencias, pruebas y riesgos. Espera la aprobación explícita de responsable del proyecto para implementar.

**Al aprobarse el plan:** crea la rama `feature/000-bootstrap-app` desde `main`; no hagas commits directos en `main`. Implementa estrictamente los entregables del documento de ejecución, sin funcionalidades CRM ni OAuth real. Mantén el cambio mínimo y portable. No uses credenciales reales. No modifiques n8n ni producción.

**Comprobaciones:** ejecuta instalación reproducible, lint, typecheck, tests, build, Playwright y Docker Compose cuando el entorno lo permita. Documenta con precisión PASS/FAIL/BLOCKED, sin inventar resultados. Verifica ausencia de secretos en diff.

**Entrega:** abre un PR en borrador contra `main`, enlaza CI, resume archivos y arquitectura, aporta evidencias, documenta limitaciones, riesgos y rollback. No fusiones ni habilites auto-merge. Un QA independiente revisará el PR. responsable del proyecto decide el merge.

**Checkpoint:** al cerrar sesión registra SHA, pruebas, decisiones, bloqueos y siguiente paso mínimo. Mantén los documentos actualizados.
