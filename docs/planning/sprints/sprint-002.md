# Sprint 002 — Acceso y estructura visual

**Estado:** **APROBADO** por responsable del proyecto (2026-11-01) con D-002-1…8. A. Preparar: **fusionado** en `main` (pull request, merge `0bab896`, 2026-11-01) con los cuatro jobs de CI en verde. B. Ejecutar: Render confirmó el despliegue **LIVE** de `0bab896`; la **validación visual manual** posterior en la URL (login, Inicio, sidebar y logout) sigue **pendiente**, así que S002-AC-11 y S002-AC-12 no se dan por cumplidos.
**Base:** `main` @ `1b8d79f` (pull request y #17 fusionados). **Plan maestro:** [§7](../plan-maestro-sprints.md#7-alcance-detallado-del-sprint-002--autenticación-y-estructura-visual); este plan sustituye sus pasos 1–7, que se cumplieron con Supabase Auth (DC-05 rev. 2, pull request).
**Hito asociado:** D3 (fecha objetivo 2026-11-04). **Rama de implementación prevista:** `feature/002-estructura-visual`.

## 1. Objetivo demostrable

Con el login y la allowlist que ya funcionan en Render, responsable del producto entra con una cuenta autorizada y ve la **estructura del CRM con la identidad del sistema de origen**:
- login rediseñado;
- *shell* con sidebar (expandida y compacta), topbar y cierre de sesión;
- una página de Inicio con la estructura del dashboard operativo y estados vacíos explícitos, sin cifras.

Una cuenta no autorizada sigue siendo rechazada, y `/api/health/db` confirma la base de datos. El sprint **no cambia la autenticación**: solo su apariencia.

### Trazabilidad

| Elemento | IDs |
|---|---|
| Requisitos | PRD-PLA-003 (login, interfaz inicial, BD), PRD-RNF-001, PRD-OPE-003, PRD-OPE-004 |
| Decisiones | DC-05 rev. 2, DC-08 (guía visual), DC-10 (simplicidad), DC-15, DC-17 |
| Criterios del producto | AC-AUTH-01 (parcial: el pipeline llega en 003), AC-AUTH-02, AC-AUTH-03, AC-AUTH-04 (parcial: aún no hay API internas ni funciones `admin`), AC-AUTH-05 (sin mutaciones nuevas), AC-OPS-04 |
| ADR | ADR-001 (Docker), ADR-002 (Next 16, React 19, Tailwind 4), ADR-004 |
| Guías | [design-system.md](../../architecture/design-system.md), [ux-ui-language.md](../../architecture/ux-ui-language.md) |
| Recomendaciones | R-15 y R-16: aplazadas (D-002-6) |
| Pendientes | P-01 (etapa 2), P-11, P-12, P-17, P-18 (diferido), P-19 |

## 2. Inventario existente que debe preservarse

Comprobado en `main` @ `1b8d79f`. El rediseño solo cambia el marcado y los estilos. **No se tocan** `src/auth/*`, `src/proxy.ts`, `src/db/*`, las rutas `api/health*`, `next.config.ts` (cabeceras), migraciones, el hook ni la configuración de Supabase.

| Ruta | Comportamiento que se conserva | Contratos que usan las pruebas |
|---|---|---|
| `/` | Página pública neutra, `noindex` | `h1` y «Acceso restringido al equipo.» (`home.spec.ts`) |
| `/login` | Redirige a `/app` con sesión; `loginAction`; `?error=link` y error genérico «Correo o contraseña incorrectos.»; enlaces a recuperación y a registro | Etiquetas «Correo» y «Contraseña», botón «Entrar», `?error=1` |
| `/signup` | `signUpAction`; el mismo mensaje para cualquier correo | «Correo corporativo», «Enviar enlace», `role="status"` |
| `/forgot-password` | `forgotPasswordAction`; `?error=link`; mensaje genérico | «Correo», «Enviar enlace», texto «El enlace caducó o se abrió en otro navegador» |
| `/auth/confirm` | GET solo muestra el botón; el canje es una Server Action (POST) | Encabezado «Confirmar acceso», botón «Continuar», texto «El enlace no es válido, caducó o ya se usó» |
| `/set-password` | Exige identidad; mínimo 12 caracteres (`minLength`); errores `retry` y `weak/length` | «Contraseña nueva», «Guardar» |
| `/app` | `requireUser()` en la página; logout por Server Action | `data-testid="current-user"`, botón «Cerrar sesión» |
| `/denied` | Mensaje genérico, sin motivo | — |
| `/api/health`, `/api/health/db` | Respuestas mínimas, `no-store` | `exposure.spec.ts` |
| Global | `robots: noindex`, `X-Robots-Tag`, sin `X-Powered-By`, sin mapas de código, proxy solo para renovar la sesión | `exposure.spec.ts`, `test/boundaries.test.ts` |

Regla: cada etiqueta, texto de botón, mensaje y `data-testid` de la tabla se mantiene literal. Si un cambio de texto es deseable, se propone aparte; no se hace en este sprint.

## 3. Prototipos para revisión (checkpoint 0)

Esquemas de baja fidelidad para aprobar la estructura antes de escribir componentes. Los colores y las tipografías son los tokens de `design-system.md`. Los valores marcados `[ejemplo]` solo existen en el prototipo: **la implementación no muestra cifras**.

### 3.1 Login (fiel al login del sistema de origen, sin funciones inexistentes)

```
 fondo #F8FAFC
 ┌──────────────────────────────────────────────┐
 │            [logo horizontal el sistema de origen]      │
 │  ┌────────────────────────────────────────┐  │
 │  │  Inicia sesión            (Outfit 600)  │  │  tarjeta #FFFFFF, borde #E2E8F0, radio 8
 │  │                                          │  │
 │  │  Correo                                  │  │  label visible
 │  │  [______________________________]        │  │
 │  │  Contraseña                              │  │
 │  │  [__________________________] [👁 Mostrar]│  │  botón con aria-pressed
 │  │  ⚠ Correo o contraseña incorrectos.      │  │  role="alert", icono + texto
 │  │  [            Entrar            ]        │  │  botón #14477E, texto blanco
 │  │  Olvidé mi contraseña                    │  │  enlace
 │  └────────────────────────────────────────┘  │
 │      Registrar correo autorizado (discreto)   │
 └──────────────────────────────────────────────┘
```

Se excluyen la pestaña sin contraseña, Google/Facebook y «Regístrate gratis». `/signup`, `/forgot-password`, `/set-password`, `/auth/confirm` y `/denied` usan la misma tarjeta (`AuthCard`).

### 3.2 Shell + Inicio (sidebar expandida, 1440 px)

```
┌───────────────┬──────────────────────────────────────────────────────────┐
│ [logo horiz.] │ Inicio                                [responsable del proyecto ▾]       │ topbar 56 px
│               ├──────────────────────────────────────────────────────────┤
│ ▣ Inicio      │ Inicio                                                    │ PageHeader
│               │ Resumen operativo de oportunidades y seguimientos.        │
│               │                                                           │
│               │ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐        │ MetricCard ×6
│               │ │ Vencidas     │ │ Pendientes   │ │ Sin respons. │        │ (estado vacío)
│               │ │ —            │ │ —            │ │ —            │        │
│               │ │ Disponible   │ │ Disponible   │ │ Disponible   │        │
│               │ │ con los      │ │ con los      │ │ con las      │        │
│               │ │ seguimientos │ │ seguimientos │ │ oportunidades│        │
│               │ └──────────────┘ └──────────────┘ └──────────────┘        │
│               │ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐        │
│               │ │ Próximas     │ │ Sin contacto │ │ Ventas/altas │        │
│               │ │              │ │ 7 días       │ │ sin seguim.  │        │
│               │ └──────────────┘ └──────────────┘ └──────────────┘        │
│ [« Compactar] │                                                           │
└───────────────┴──────────────────────────────────────────────────────────┘
  220 px            menú de usuario: nombre, rol, «Cerrar sesión» (form POST)
```

- Navegación: **solo «Inicio»**. Pipeline, Seguimientos, Contactos y Reportes aparecen cuando existan (ux-ui-language: no enlazar módulos sin implementar).
- Las tarjetas no muestran números, ni ceros que parezcan reales. Muestran «—» con `aria-label="Sin datos todavía"` y el texto del sprint que las habilitará; no enlazan a listas inexistentes.
- `data-testid="current-user"` pasa al menú de usuario. El botón «Cerrar sesión» queda accesible con teclado.

### 3.3 Shell compacta y pipeline (solo prototipo; se implementa en el Sprint 003)

```
┌────┬─────────────────────────────────────────────────────────────────────┐
│[■] │ Pipeline                [Filtro responsable ▾] [Tabla|Kanban]  [S ▾] │
├────┼─────────────────────────────────────────────────────────────────────┤
│ ▣  │ Nueva (2)        Contactada (1)     Propuesta (1)     Ganada / Perdida│
│ ▤  │ ┌─────────────┐  ┌─────────────┐    ┌─────────────┐                    │
│ ◷  │ │[ejemplo] Op.│  │[ejemplo] Op.│    │[ejemplo] Op.│                    │
│ ☰  │ │Resp.: Admin   │  │Resp.: —     │    │Resp.: Usuario  │                    │
│ ▥  │ │Próx.: 12-nov│  │⚠ Vencida    │    │● Pendiente  │                    │
│    │ │[Etapa ▾]    │  │[Etapa ▾]    │    │[Etapa ▾]    │                    │
│ »  │ └─────────────┘  └─────────────┘    └─────────────┘                    │
└────┴─────────────────────────────────────────────────────────────────────┘
 60 px: logo cuadrado, iconos con tooltip y nombre accesible
```

Etapas, estados y campos según R-01 (pendiente de aprobación en el Sprint 003). Estados con icono y texto, no solo color. Cambio de etapa con selector, sin arrastrar. Alternativa en tabla.

### 3.4 Móvil (375 px)

Topbar con botón «Menú» (`aria-expanded`, `aria-controls`). La sidebar se abre como *drawer* temporal sobre una capa:
- se cierra con Escape, con la capa o al navegar;
- el foco entra en el drawer y vuelve al botón al cerrarse.

Las tarjetas de Inicio pasan a una columna, sin desplazamiento horizontal global.

## 4. Implementación prevista

| Pieza | Diseño | Archivos previstos |
|---|---|---|
| Tokens | `@theme` de Tailwind 4 en `globals.css`: los 12 colores de design-system §1, radio `8px`, fuentes. La escala por defecto de Tailwind ya es de 4 px. Sin sombras, degradados ni fondos semánticos suaves (no hay token) | `src/app/globals.css` |
| Fuentes | Outfit (600–700) e Inter (400–600) con `next/font/google` (D-002-1): se descargan en el build y se sirven desde la app, sin peticiones a Google en tiempo de ejecución. `font-variant-numeric: tabular-nums` en métricas | `src/app/layout.tsx` |
| Logo | `BrandLogo` (`horizontal` / `square`) que referencia `public/brand/*.svg` sin modificarlos; `alt="el sistema de origen"` | `src/components/brand-logo.tsx` |
| Componentes base | `Button` (primary, secondary, ghost; estados disabled, pending y focus; colores de D-002-8), `TextField` (label, error con `aria-describedby`), `PasswordField` (cliente: mostrar u ocultar), `FormMessage` (`role="alert"`/`"status"` con icono y texto), `AuthCard` | `src/components/ui/*` |
| Shell | `AppShell` (Server Component con el usuario), `Sidebar` (cliente: expandida o compacta, preferencia en `localStorage`, sin datos de cuenta; tooltips), `Topbar`, `UserMenu` (logout por la Server Action existente), `MobileDrawer` | `src/components/shell/*`, `src/app/app/layout.tsx` |
| Inicio | `PageHeader`, `MetricCard` en estado vacío, `EmptyState` | `src/app/app/page.tsx`, `src/components/ui/*` |
| Iconos | ~6 iconos SVG en línea propios, con `aria-hidden` y texto o `aria-label` (D-002-2) | `src/components/icons.tsx` |

Reglas técnicas:
- **Autorización:** `requireUser()` sigue en cada página protegida. El layout de `/app` también obtiene el usuario para la topbar, pero **no es la barrera** (los layouts no se vuelven a ejecutar en cada navegación de cliente).
- Server Components por defecto. Componentes de cliente solo para el campo de contraseña, la sidebar, el drawer y el menú de usuario.
- Sin nuevas dependencias de ejecución. La única dependencia nueva propuesta es `@axe-core/playwright`, solo de desarrollo (D-002-3).
- Sin estilos en línea ni colores fuera de los tokens. Se aplica el checklist de design-system §9 en cada PR.

## 5. Fuera de alcance (separación estricta)

| Sprint | No se implementa en el 002 |
|---|---|
| 003 | Pipeline: Kanban, tabla, tarjetas de oportunidad, filtros, selector de etapa, contactos, detalle. Ningún enlace de navegación a estas vistas. Sin tablas de negocio ni migraciones |
| 004 | Seguimientos, agenda, vencidas o abandonadas, timeline. Sin lógica de vencimiento |
| 011 | Dashboard con datos: ningún cálculo ni consulta de indicadores; las tarjetas de Inicio solo muestran el estado vacío |
| 012 | Administración de usuarios y `requireRole("admin")` en la interfaz |
| Transversal | Cambios en Supabase Auth, cookies de sesión, roles, allowlist, hook, RLS, proxy o acciones; CAPTCHA (P-19); SMTP (P-17); modo oscuro; drag-and-drop; Sankey o pronósticos |

`OpportunityCard`, `StatusBadge`, `FilterBar`, `DataTable` y `ActivityTimeline` se construyen en el sprint que los usa, no ahora.

## 6. Decisiones (resueltas por responsable del proyecto, 2026-11-01)

D-002-1…7 se aprueban según la recomendación. D-002-8 se resuelve como se indica.

| ID | Tema | Decisión |
|---|---|---|
| D-002-1 | Carga de fuentes | `next/font/google` (incluido en Next, sin dependencia nueva; las fuentes se autoalojan en el build). Requiere red en el build de Docker, CI y Render, que ya la tienen. Alternativa: archivos `woff2` versionados con `next/font/local` |
| D-002-2 | Iconos | SVG en línea propios (unos 6), sin librería. Alternativa: `lucide-react`, que no se justifica para tan pocos |
| D-002-3 | Accesibilidad automática | Añadir `@axe-core/playwright` como devDependency para comprobar contraste AA, etiquetas y roles en login, Inicio y el drawer. Sin ella, solo queda la revisión manual |
| D-002-4 | Navegación del Sprint 002 | Solo «Inicio». No mostrar módulos futuros, ni siquiera como deshabilitados |
| D-002-5 | Sombra de la tarjeta de login | Solo borde `#E2E8F0`, sin sombra, hasta que se confirme un token de sombra (design-system §4; P-12) |
| D-002-6 | R-15 (8 h de sesión) y R-16 (permisos) | **Aplazar:** R-15 cambiaría la gestión de sesiones (fuera del objetivo visual y sujeta a P-08); R-16 no tiene funciones `admin` donde aplicarse hasta el Sprint 012. AC-AUTH-04 queda parcial y se documenta |
| D-002-7 | Texto del enlace a `/signup` | «Registrar correo autorizado» (ux-ui-language). Ninguna prueba depende del texto actual |
| D-002-8 | Contraste de los tokens (§6.1) | **Botón primario:** fondo Brand deep `#14477E` con texto blanco (9,41:1). **Enlaces y anillo de foco:** `#14477E`. **Borde de campos:** Muted `#64748B` (4,76:1 sobre blanco). Hover del primario: el fondo no cambia (no hay token más oscuro) y se añade un anillo interior de 2 px en Primary `#1AA5FC`; el cursor y el foco siguen siendo visibles. Primary `#1AA5FC` queda como acento decorativo, nunca como color de texto. La variante Danger no se implementa en este sprint. Comprobación: axe sin violaciones de `color-contrast` en el login, Inicio y el drawer |

### 6.1 Contrastes medidos (2026-11-01)

| Par | Relación | AA texto normal (4,5) | AA no textual (3) |
|---|---|---|---|
| Blanco sobre Primary `#1AA5FC` (botón de la guía) | 2,68 | **No** | **No** |
| Blanco sobre Primary hover `#0C83D0` | 4,06 | **No** | Sí |
| Primary `#1AA5FC` sobre blanco (enlace o foco) | 2,68 | **No** | **No** |
| Blanco sobre Error `#EF4444` (Danger) | 3,76 | **No** | Sí |
| Border `#E2E8F0` sobre blanco (borde de campo) | 1,23 | — | **No** |
| Muted `#64748B` sobre `#F8FAFC` / blanco | 4,55 / 4,76 | Sí | Sí |
| Text `#1E293B` sobre `#F8FAFC` | 13,98 | Sí | Sí |
| Blanco sobre Brand deep `#14477E` | 9,41 | Sí | Sí |
| `#0F172A` sobre Primary `#1AA5FC` | 6,66 | Sí | Sí |

Los tokens no cambian: D-002-8 solo elige qué token se usa en cada sitio. Se separa de la regla de design-system §4 («Primary: fondo brand primary») para cumplir AA (design-system §5); hay que registrarlo en design-system.md al implementarlo.

## 7. Tareas

Pasos de 20–60 min, con un checkpoint en este documento al terminar cada uno. **Auto** = el agente puede completarlo sin intervención; **Revisión** = requiere a responsable del proyecto.

| # | Tarea | Depende de | Tiempo | Modo |
|---|---|---|---|---|
| 0 | **Checkpoint 0:** aprobación del plan y de los prototipos §3 (decisiones ya resueltas) | — | — | Revisión |
| 1 | Tokens en `@theme`, fuentes con `next/font`, `body` con los tokens de fondo y texto; build y Docker sin regresiones | 0 | 30–45 min | Auto |
| 2 | `Button`, `TextField`, `FormMessage`, `AuthCard`, `BrandLogo`, iconos | 1 | 45–60 min | Auto |
| 3 | `PasswordField` (cliente) con mostrar/ocultar accesible; conserva `name`, `autoComplete`, `minLength` y la etiqueta | 2 | 20–30 min | Auto |
| 4 | Rediseño de `/login` con `AuthCard`; textos, etiquetas y acciones literales (§2) | 2, 3 | 30–45 min | Auto |
| 5 | Rediseño de `/signup`, `/forgot-password`, `/set-password`, `/auth/confirm`, `/denied` y `/` | 4 | 45–60 min | Auto |
| 6 | **Checkpoint 1:** `scripts/auth-e2e.sh docker` en verde sin tocar las pruebas existentes; capturas del login a 1440, 1024 y 375 px para responsable del proyecto | 5 | 30 min | Revisión |
| 7 | `AppShell`, `Topbar`, `UserMenu` (logout con la acción existente), layout de `/app` | 2 | 45–60 min | Auto |
| 8 | `Sidebar` expandida o compacta con preferencia persistida, tooltips y `aria-expanded`/`aria-current` | 7 | 45–60 min | Auto |
| 9 | `MobileDrawer`: Escape, capa, foco al abrir y devolución al cerrar; sin desplazamiento horizontal | 8 | 45–60 min | Auto |
| 10 | Inicio: `PageHeader`, 6 `MetricCard` en estado vacío y `EmptyState`; `data-testid="current-user"` conservado | 7 | 30–45 min | Auto |
| 11 | E2E sin sesión (job `app`): estructura del login, responsive de 1440/1024/375 sin desplazamiento horizontal, axe en el login (D-002-3), sin peticiones de fuentes a terceros | 5 | 45–60 min | Auto |
| 12 | E2E con sesión (job `auth-e2e`): shell tras login, sidebar compacta con teclado, drawer a 375 px con Escape, axe en Inicio, logout desde el menú, `/app` sin sesión → `/login` | 9, 10 | 45–60 min | Auto |
| 13 | **Checkpoint 2:** capturas del shell (expandido, compacto y móvil) para responsable del proyecto | 12 | 20 min | Revisión |
| 14 | Documentación: design-system §4 (D-002-8) y §10, `sprint-002-evidence.md`, README (estado) | 13 | 30 min | Auto |
| 15 | Verificación completa (§8), búsqueda de secretos en el diff y PR. Sin merge ni despliegue | 14 | 30–45 min | Auto |

```
0 ─► 1 ─► 2 ─┬─► 3 ─► 4 ─► 5 ─► 6 ─► 11 ─┐
             └─► 7 ─┬─► 8 ─► 9 ─┐        ├─► 12 ─► 13 ─► 14 ─► 15
                    └─► 10 ─────┴────────┘
```

**Agente:** ~9–11 h en incrementos (tamaño L). **Supervisión (responsable del proyecto):** ~2.5–3.5 h. Son estimaciones orientativas, no garantías.

### B. Ejecutar (responsable del proyecto, con autorización individual, tras el merge)

1. Despliegue manual en Render del SHA de `main` ([runbook](../../operations/render-evaluacion.md)).
2. El agente comprueba los GET públicos (`/`, `/login`, salud, cabeceras y redirección de `/app`). responsable del proyecto hace login → Inicio → compactar la sidebar → logout, y prueba una contraseña incorrecta.
3. A-17 por MCP de solo lectura (sin cambios en la allowlist).
4. Para que responsable del producto compruebe D3 con su propia cuenta hacen falta P-01 (etapa 2), P-17 y P-11 (§9).

## 8. Pruebas

| Nivel | Qué cubre | Dónde |
|---|---|---|
| Lint, typecheck, unitarias, integración, `db:check`, build | Sin regresiones; `test/boundaries.test.ts` intacto | Local y job `app` de CI |
| E2E sin sesión | Login, signup y recuperación: estructura y etiquetas; responsive de 1440, 1024 y 375 px (`scrollWidth ≤ clientWidth`); foco visible; axe sin violaciones serias o críticas; fuentes servidas desde el propio origen; `home`/`exposure` sin cambios | `npm run test:e2e`, job `app` |
| E2E de autenticación | Los 18 casos actuales **sin modificar** (registro, login, contraseña incorrecta, recuperación, enlaces caducados o de otro navegador, logout con cookie reproducida, desactivación, rechazo fuera de la allowlist, renovación del token), más los casos del shell (tarea 12) | `scripts/auth-e2e.sh docker`, job `auth-e2e (docker)` |
| Autorización | `/app` sin sesión → `/login`; usuario desactivado → siguiente petición rechazada; ningún contenido del shell en el HTML sin sesión | E2E de autenticación |
| Accesibilidad manual | Teclado (Tab, Shift+Tab, Enter, Escape), nombres accesibles de los iconos, estados no solo por color, contrastes de D-002-8 comprobados en el resultado renderizado | Checklist en la evidencia |
| Docker Compose | `compose-smoke.sh` y `pooler-smoke.sh` PASS; imagen construida con las fuentes | Local y job `compose-smoke` |
| Demostración (D) | Login, Inicio y logout en la URL de Render | Paso B, tras autorización |

Comandos: `npm ci && npm run lint && npm run typecheck && npm test && npm run test:integration && npm run db:check && npm run build && npm run test:e2e`; `./scripts/compose-smoke.sh`; `./scripts/pooler-smoke.sh`; `./scripts/auth-e2e.sh docker`. Datos: solo sintéticos (`example.test`) en el Supabase local de la CLI; ninguna prueba toca el proyecto alojado.

## 9. Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| **responsable del producto no puede entrar con su propia cuenta en D3:** el SMTP por defecto de Supabase solo entrega a miembros del equipo del proyecto y unos pocos correos por hora (P-17), la dirección de responsable del producto no está en la allowlist (P-01, etapa 2) y su invitación al repositorio sigue pendiente (P-11) | D3 incumplido según PRD-OPE-003 | Decidir ya: SMTP propio (P-17) o que responsable del producto sea miembro del proyecto de Supabase; cargar su fila con autorización justo antes del alta (DC-17). **Comunicar el riesgo a responsable del producto** si no se resuelve antes del 2026-11-03 |
| El rediseño rompe un selector o una acción de autenticación | Regresión de seguridad o de acceso | §2 literal; E2E de autenticación sin modificar como puerta (checkpoint 1); ningún cambio en `src/auth` |
| Contraste de los tokens originales insuficiente (§6.1) | AA incumplido | Resuelto con D-002-8; axe (`color-contrast`) como puerta en CI |
| `next/font/google` falla en un build sin red | Build roto | D-002-1, alternativa `next/font/local`; los builds de CI, Docker y Render tienen red |
| Destello del estado de la sidebar al hidratar (preferencia en `localStorage`) | Molestia visual | Estado expandido por defecto y transición desactivada en la primera pintura; aceptable para el MVP |
| Arranque en frío de Render (~1 min) durante la revisión de responsable del producto | Mala impresión en D3 | Abrir la URL antes de la revisión; se documenta como limitación del plan Free |
| P-19 (sin CAPTCHA) y H-4 (enumeración por la API) | Abuso o enumeración | Ya aceptados o pendientes; fuera de este sprint |
| Tokens faltantes (sombras, fondos semánticos, logo para fondo oscuro, P-12) | Diseño incompleto | No inventarlos: solo borde, sin fondos suaves; se registran como pendientes |

## 10. Criterios de aceptación del sprint

| ID | Criterio | Verificación |
|---|---|---|
| S002-AC-01 | Login, signup, recuperación, confirmación, contraseña nueva y denegación usan tokens, fuentes y logo oficiales, sin colores, sombras ni radios fuera de la guía | Revisión + checklist §9 |
| S002-AC-02 | Los textos, etiquetas, mensajes y `data-testid` de §2 no cambian; los 18 E2E de autenticación pasan sin modificarse | `auth-e2e.sh docker` + job de CI |
| S002-AC-03 | Sin sesión, `/app` redirige a `/login` y la respuesta no contiene marcado del shell; con sesión, el shell muestra el nombre o correo y el rol desde `public.users` | E2E |
| S002-AC-04 | Sidebar expandida (220 px) y compacta (60 px) operables con teclado, con `aria-expanded`, `aria-current` y tooltips; la preferencia persiste sin guardar datos de la cuenta | E2E |
| S002-AC-05 | A 375 px el drawer abre y cierra con botón, capa y Escape, y devuelve el foco; a 1440, 1024 y 375 px no hay desplazamiento horizontal global | E2E |
| S002-AC-06 | Inicio no muestra cifras ni ejemplos presentados como datos reales: cada tarjeta indica que no hay datos y el sprint que los habilitará | E2E + revisión |
| S002-AC-07 | axe sin violaciones serias o críticas en el login, Inicio y el drawer abierto; foco visible; estados con icono y texto | E2E + checklist |
| S002-AC-08 | Navegación solo con «Inicio»; ningún enlace a Pipeline, Seguimientos, Contactos ni Reportes | E2E |
| S002-AC-09 | Lint, typecheck, unitarias, integración, `db:check`, build, E2E, `compose-smoke`, `pooler-smoke` y `auth-e2e (docker)` pasan en CI | Run de CI enlazado |
| S002-AC-10 | Sin secretos ni datos personales en el diff; sin cambios en `src/auth`, `src/proxy.ts`, `src/db`, migraciones ni configuración externa | Diff + búsqueda de patrones |
| S002-AC-11 (B) | Tras el despliegue autorizado, la URL de Render muestra el login nuevo, responsable del proyecto entra y ve el shell, y una contraseña incorrecta se rechaza | Evidencia en la URL |
| S002-AC-12 (B, D3) | responsable del producto entra con su cuenta autorizada y ve la estructura; una cuenta no autorizada es rechazada | Depende de P-01, P-11 y P-17 |

## 11. Evidencia necesaria

`docs/testing/sprint-002-evidence.md` con:
- PR y SHA;
- runs de CI;
- salida resumida de `auth-e2e.sh docker`, `compose-smoke` y `pooler-smoke`;
- informe de axe;
- capturas sin datos personales (login y shell a 1440, 1024 y 375 px, sidebar compacta y drawer);
- contrastes medidos;
- checklist de design-system §9.

Tras B: los GET públicos de la URL, la confirmación manual de responsable del proyecto y A-17.

## 12. Rollback

- **Código:** revertir el merge. No hay migraciones, cambios de esquema ni de configuración.
- **Despliegue:** *Rollback* en Render al despliegue anterior ([runbook](../../operations/render-evaluacion.md)).

## 13. Autorizaciones posteriores requeridas

1. Aprobación de este plan y de los prototipos (§3) antes de `/implement-sprint 002`; D-002-1…8 ya están resueltas.
2. Merge del PR de implementación.
3. Despliegue manual en Render.
4. Para D3 con responsable del producto: carga de su fila en la allowlist (P-01, Supabase alojado), decisión de SMTP (P-17) y aceptación de la invitación (P-11).

## 14. Checkpoints

| Fecha | Paso | Estado | Notas |
|---|---|---|---|
| 2026-11-01 | Plan | Pendiente de aprobación | Auth de Supabase ya en `main` (pull request); el sprint se centra en la estructura visual |
| 2026-11-01 | Decisiones | Resueltas | D-002-1…7 según la recomendación; D-002-8: `#14477E` en botón primario, enlaces y foco; `#64748B` en bordes de campo |
| 2026-11-01 | Aprobación | Aprobado | responsable del proyecto pide implementar el Sprint 002 en `feature/002-estructura-visual` |
| 2026-11-01 | Tareas 1–5 | Hecho | Tokens en `@theme` (sin paleta por defecto), Inter/Outfit con `next/font`, `BrandLogo`, iconos, `Button`, `SubmitButton`, `TextField`, `PasswordField`, `FormMessage`, `AuthCard`; siete páginas públicas rediseñadas con textos, etiquetas y acciones literales |
| 2026-11-01 | Checkpoint 1 | Hecho | `auth-e2e` en Docker: 18/18 + 1/1 tras reinicio, sin modificar `auth-supabase.spec.ts`. Las capturas se entregan en el PR (checkpoints 1 y 2 juntos, por indicación de responsable del proyecto) |
| 2026-11-01 | Tareas 7–10 | Hecho | `AppShell`, `Sidebar` (220/60 px, preferencia en `localStorage` con `useSyncExternalStore`), `Topbar` con usuario, rol y logout, `MobileNav` con `<dialog>` modal nativo, Inicio con 6 `MetricCard` vacías y `EmptyState`; `requireUser()` deduplicado por petición con `cache()` |
| 2026-11-01 | Tareas 11–12 | Hecho | `e2e/ui.spec.ts` (job `app`) y `e2e/shell.spec.ts` (fase `shell` de `auth-e2e.sh`, tras el reinicio porque el logout revoca la sesión guardada); `@axe-core/playwright` 4.14.0 |
| 2026-11-01 | Tareas 13–15 | Hecho | Evidencias en [sprint-002-evidence.md](../../testing/sprint-002-evidence.md); PR abierto |
| 2026-11-01 | Merge | Hecho | pull request fusionado (`0bab896`); CI `app`, `hygiene`, `compose-smoke` y `auth-e2e (docker)` en verde |
| 2026-11-02 | Fase B | Parcial | Render confirmó el despliegue LIVE de `0bab896`. Pendiente: validación visual manual en la URL (login, Inicio, sidebar, logout, contraseña incorrecta) y A-17; D3 con la cuenta de responsable del producto depende de P-01, P-11 y P-17 |
