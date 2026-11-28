# Matriz inicial de trazabilidad

## Propósito
Vincular las instrucciones de responsable del producto con requisitos normalizados y, en fases posteriores, especificaciones, tareas, código y pruebas. Esta matriz es inicial: no existen especificaciones aprobadas, código funcional ni pruebas implementadas todavía.

## Fuentes
| ID | Fuente | Estado |
|---|---|---|
| SRC-responsable del producto-001 | Encargo de responsable del producto transcrito en [00-product-requirements.md](00-product-requirements.md) | Registrado a partir del mensaje proporcionado por responsable del proyecto |
| SRC-CRISP-001 | Workflow Datos CRM en n8n | Referenciado, pendiente de inspección |
| SRC-CRISP-002 | Payload de ejemplo anunciado por responsable del producto | Pendiente de obtener |
| SRC-N8N-001 | Workflows de signup y compra | Pendientes de localizar e inspeccionar |

## Requisito → especificación → criterio → prueba
Especificación: [01-especificacion-funcional.md](../specs/01-especificacion-funcional.md). Criterios: [02-criterios-aceptacion.md](../specs/02-criterios-aceptacion.md). Las tareas se asignarán en la planificación (fase 4).

| Requisito | Fuente | Especificación | Criterios | Prueba prevista |
|---|---|---|---|---|
| PRD-RF-001, PRD-RF-002 | SRC-responsable del producto-001 | Esp. §3 (R-01, R-02, DC-13) | AC-OPP-01–06 | I, E, D |
| PRD-RF-003, PRD-RF-004 | SRC-responsable del producto-001, SRC-CRISP-001, SRC-CRISP-002 | Esp. §7 (DC-11); Contratos §1 | AC-CRP-01–06 | I, D (tras P-04/P-05) |
| PRD-RF-005–PRD-RF-007, PRD-RB-001, PRD-RB-002 | SRC-responsable del producto-001 | Esp. §4–5 | AC-FUP-01–06 | U, I, E, D |
| PRD-RF-008, PRD-RF-009, PRD-RNF-004 | SRC-responsable del producto-001, SRC-N8N-001 | Esp. §6, §8; Contratos §0–3; ADR-003 (DC-14) | AC-CON-01–04, AC-SGN-01–02, AC-PUR-01–11 | U, I, D (sintéticos) |
| PRD-RB-003, PRD-RF-010–PRD-RF-014 | SRC-responsable del producto-001 | Esp. §8–9 (DC-12, DC-13 revisadas; DC-16; R-09) | AC-PUR-01, AC-PUR-04–08, AC-PUR-11, AC-DSH-01–04 | U, I, D |
| PRD-RF-015 | SRC-responsable del producto-001 | Esp. §11; modelo de datos | AC-OPP-01 | E, D |
| PRD-RNF-001 | SRC-responsable del producto-001 | auth-email-allowlist.md; ADR-004 rev. 2 (DC-05, DC-15) | AC-AUTH-01–05 | U, I, E, D |
| PRD-RNF-002, PRD-RNF-003 | SRC-responsable del producto-001 | Esp. §10; modelo de datos §7 | AC-OPS-02–03 | I |
| PRD-RNF-005 | SRC-responsable del producto-001 | Esp. §11; R-17 | AC-OPS-01 | D |
| PRD-RST-001–PRD-RST-003 | SRC-responsable del producto-001 | Contratos (restricciones de producción) | Revisión antes de cada acción externa | Nombres de workflows, ausencia de cambios no autorizados y registro de autorización |
| PRD-PLA-002–PRD-PLA-006 | SRC-responsable del producto-001 | [Impacto en el plan](../planning/impacto-especificacion-plan.md) | Por hito | URL desplegada y prueba directa por hito |
| PRD-DEM-001–PRD-DEM-007 | SRC-responsable del producto-001 | Esp. completa | Secuencia «Demo final» de 02 | Ensayo completo de extremo a extremo |

Para SRC-CRISP-001 y SRC-N8N-001, la auditoría de solo lectura del 2026-10-21 está en `docs/integrations/research/n8n/`. Es material de referencia, no un contrato.

## Reglas de mantenimiento
1. Los IDs responsable del producto-* son estables y no deben reutilizarse para otros requisitos.
2. Cada requisito aprobado debe enlazarse con especificación y criterios de aceptación.
3. Cada criterio debe enlazarse con pruebas reproducibles y evidencia del resultado.
4. Si cambia un requisito, registrar el cambio y el motivo; no reescribir la fuente original.
5. Una prueba planificada no equivale a una prueba ejecutada.
6. Requisitos sin código o pruebas siguen pendientes, nunca completados por inferencia.

## Estado de esta matriz
- Requisitos y directrices: documentados (fase 1).
- Especificación, criterios y modelo de datos: propuestos para revisión (2026-10-24), con DC-10 a DC-15 confirmadas por responsable del proyecto. ADR-003/004: enfoque aprobado, con verificaciones P-15 y P-16 pendientes.
- Tareas de implementación: no creadas.
- Código: solo el bootstrap técnico (Sprint 000); ninguna funcionalidad CRM ni prueba funcional implementada.
