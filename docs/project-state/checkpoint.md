# Checkpoint del proyecto — Mini CRM

> Índice verificable, generado con `/crm-checkpoint` ([skills de continuidad](../operations/continuidad-skills.md)).
> La fuente de verdad son GitHub, el repositorio y la infraestructura de evaluación. Sin secretos ni datos personales.

## Actualizado
2026-11-18 16:45 UTC. Fuentes:
- `git fetch`/`gh`;
- MCP de Render (solo lectura);
- Supabase MCP, solo lectura y conteos;
- `curl` a la URL de evaluación.

n8n: sin acceso del agente (ADR-005). Lo que se dice de n8n viene del repositorio y de lo que reportó responsable del proyecto.

**El sistema no está en producción.** Todo corre en el entorno de evaluación (Render Free + Supabase) con datos
sintéticos.

## Sprint y avance
- **Sprint 014** ([plan](../planning/sprints/sprint-014.md)): integración Signup/Compra preparada y pulido final de la
  interfaz. Pendiente del despliegue consolidado y de la demo.
- **Fusionado en `main` (2026-11-16 a 2026-11-18):**
  - #60: compuerta fail-closed en W2/W3, clasificación de compras y revisión admin (A1.0–A1.2), con la migración
    `0007_sale_review`.
  - #67 y #68: reporte del QA local de A1.2 y README con hitos.
  - #69: W2/W3 y simuladores listos para la prueba integral manual.
  - #70: pantalla «Compras por validar» (Tarea 4).
  - #71 (T1, T2): Next 16.4.6 y «Compras por validar» en Inicio, con enlace solo para admin.
  - #72 (T3, T4): páginas de error y 404 en español, rol traducido (Administrador/Usuario) y cabeceras de seguridad
    (CSP `frame-ancestors`, `X-Frame-Options`, HSTS, `nosniff`, `Referrer-Policy`).
  - #73 (T6, T9): accesos rápidos «En 3, 5 y 7 días» en las próximas fechas y columna «Registrado» en Contactos.
  - #74 (T7, T8, T10): iconos Lucide, badges de estado con borde, icono y fondo suave, y skeletons por página.
- **Bloque 5 (este PR):** T11, token de elevación `shadow-card`, y T5, esta documentación.
- Hitos: D11 2026-11-17 (cumplido en evaluación); **D15 2026-11-23** (demo final).

## Funcionalidades
**Desplegadas en evaluación (Render `live` = `0887fe9`):**
- health;
- login con allowlist y enlaces de correo hacia `/auth/confirm`;
- contactos, oportunidades y pipeline;
- seguimientos;
- Crisp vía n8n;
- signup, compra, atribución y `ganada` automática;
- revisión de compras: `pending_review`, confirmación y rechazo por admin, reparación de fecha, sandbox y
  `success=false` sin efectos;
- «Compras por validar» (admin);
- dashboard y administración.

**En `main`, sin desplegar:** #71–#74 y este bloque. Requieren un despliegue manual autorizado.

**Portable y probado en VM limpia (Sprint 013):** todo salvo el login (D-8).

## Pruebas
Sobre la rama de este bloque, con Node 24:

| Prueba | Resultado |
|---|---|
| typecheck / lint | sin errores (1 advertencia previa en `eslint.config.mjs`) |
| `npm test` | 359/359 |
| `npm run test:integration` | 252 + 1 todo, contra PostgreSQL 17 desechable |
| `npm run build` | compila |
| E2E Docker (`scripts/auth-e2e.sh docker`) | PASS, 62 pruebas |
| `git diff --check` | sin problemas |
| `npm audit --omit=dev` | 0 vulnerabilidades |

- **Avisos de `npm audit` solo en dependencias de desarrollo:** `drizzle-kit` (esbuild), `eslint-config-next` y
  `typescript-eslint` (micromatch, minimatch, picomatch) y `vitest` (vite, picomatch). Las correcciones que propone son
  versiones mayores antiguas. No llegan a producción: la imagen final solo copia `.next/standalone`, `static` y
  `public`.
- La batería E2E con sesión sigue fuera de CI (#58): se ejecuta en local antes de fusionar cambios de Auth o UI.

## Git y PR
- **`main` = `origin/main` @ `393027f`** (merge del #74), antes de este PR.
- **Abierto:** el PR de este bloque (T11 + T5).
- **Local:** `AGENTS.md` sin versionar y 1 stash antiguo, ambos sin tocar.

## Infraestructura
- **Render** `mini-crm` (`SERVICE_OR_DEPLOYMENT_ID_REDACTED`):
  - `live` = `0887fe9` (merge del #70; `SERVICE_OR_DEPLOYMENT_ID_REDACTED`, 2026-11-17 03:25 UTC);
  - despliegue automático apagado, rama `main`, sin previews; build Docker **sin caché** en cada despliegue;
  - `/api/health` → 200 y `/api/health/db` → 200 (2026-11-18 16:45 UTC);
  - el próximo despliegue debe incluir #71: con Next 16.4.3 un build limpio se detiene por el aviso de seguridad.
- **Supabase `supabase-project-placeholder`** (solo lectura, 2026-11-18 16:44 UTC):
  - 8 migraciones (`0000`–`0007`), igual que el journal;
  - eventos de integración: 45 (crisp 10, signup 8 y purchase 24 `processed`; purchase 3 `needs_review`); los últimos
    de signup y purchase son del 2026-11-17 16:39 UTC;
  - ventas: 15 `confirmed`, 7 `pending_review` y 1 `rejected`; 5 atribuciones;
  - 16 contactos y 16 oportunidades;
  - `public.users` 5; `auth.users` 2.
- **VM de prueba** (Lima): `crm-vm` y `crm-vm2`, con datos sintéticos; se borran con `limactl delete crm-vm crm-vm2`.

## n8n
- Sin cambios hechos por el agente.
- **W1** (`workflow sin ID público`, Crisp «Datos CRM»): activo según el README.
- **W2** (`workflow sin ID público`) y **W3** (`workflow sin ID público`): inactivos. La versión de `main` es la del 2026-11-16
  (#69, fail-closed) más el ajuste de los simuladores a Execute Workflow 1.3 (`c013ea2`). El agente no puede verificar
  qué versión está importada; Supabase registra eventos signup y purchase del 2026-11-17.
- **workflow de signup de origen (signup) y workflow de compra de origen (compra): sin conectar y sin cambios; pendientes de la autorización de responsable del producto.** workflow de registro de cuenta de origen y el router de eventos de Crisp de origen, sin
  cambios.

## Decisiones y restricciones
- 014: D-014-01…D-014-18; decisiones visuales del 2026-11-17 en el
  [design system](../architecture/design-system.md) (iconos, badges, skeletons y sombra).
- Anteriores: 013 D-1…D-8; 012 A-1…A-5; 011 S-1…S-10; D-010-*, D-009-*, D-007-*.
- No fusionar ni desplegar sin autorización de responsable del proyecto; producción y workflows de signup y compra de origen requieren autorización de responsable del producto.
- Solo datos sintéticos en evaluación.
- Fuera de alcance por ahora: decisiones sobre `identity_conflict` y fechas estrictas en los webhooks.

## Pendientes y riesgos
- **Despliegue consolidado** de `main` en Render, manual y autorizado; después, comprobar la URL.
- **Acceso de responsable del producto (D-3)** y su enlace de confirmación en `/auth/confirm`. SMTP por defecto de Supabase: solo miembros
  del equipo y 2 correos por hora (P-17).
- **Demo:** el paso 8 falla en silencio (`none`) si la oportunidad del contacto del día no existe antes de la compra.
- **`ACCOUNT_SUFFIX`** vacío en los simuladores antes de la demo (confirmarlo en n8n).
- **`auth-e2e` sin CI remoto:** riesgo de regresión si no se ejecuta en local.
- **Portabilidad de Auth incompleta (D-8);** P-18 abierto.
- P-06/P-07/P-13 y C-2/C-3/C-4/C-7 bloquean la conexión productiva de W2/W3.

## Siguiente paso
**responsable del proyecto:**
1. Revisar y, si procede, fusionar el PR del bloque 5.
2. Autorizar el despliegue consolidado en Render.
3. Dar acceso a responsable del producto (D-3).

**Agente:** desplegar cuando se autorice y verificar la URL; registrar la demo.

**Terminado cuando:** la demo del 2026-11-23 esté ejecutada.
