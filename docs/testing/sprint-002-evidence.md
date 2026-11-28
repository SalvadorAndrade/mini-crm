# Evidencias — Sprint 002 (acceso y estructura visual)

Plan: [sprint-002.md](../planning/sprints/sprint-002.md). Rama: `feature/002-estructura-visual`.
Datos: solo cuentas sintéticas (`*.example.test`) en el Supabase local de la CLI; ninguna prueba usa el proyecto alojado. Sin migraciones ni cambios en Render, Supabase, Crisp o n8n.

## Verificación local (macOS, Node 24.22.1, Docker Compose v2), 2026-11-01

| Comando | Resultado |
|---|---|
| `npm run lint` | 0 errores (1 aviso previo en `eslint.config.mjs`) |
| `npm run typecheck` | OK |
| `npm test` | 8 archivos, 47 pruebas OK |
| `npm run db:check` | OK |
| `npm run build` | OK |
| `npx playwright test` (job `app`, sin sesión) | 24 pasan (incluida la verificación de tipografía): `home`, `exposure` y `ui.spec.ts` (axe en 7 páginas, responsive, fuentes, `/app` sin sesión); el resto se omite fuera de su fase |
| `./scripts/auth-e2e.sh docker`, fase `main` | **18/18** sin modificar `e2e/auth-supabase.spec.ts` (incluida la renovación del token, 3,4 min) |
| `./scripts/auth-e2e.sh docker`, fase `after-restart` | 1/1 |
| `./scripts/auth-e2e.sh docker`, fase `shell` (nueva) | **5/5**: shell expandido, compacto, 1024 px, drawer a 375 px y logout |
| `./scripts/compose-smoke.sh` | `SMOKE: PASS` (nuevo paso: `/brand/*.svg` → 200) |
| `./scripts/pooler-smoke.sh` | `POOLER SMOKE: PASS` |

`npm run test:integration` no se ejecutó en local (requiere el PostgreSQL de servicio de CI); el sprint no toca `src/db` ni `src/auth`. Se ejecuta en el job `app` de CI.

## Hallazgo corregido durante el sprint

La imagen Docker no copiaba `public/` a la etapa `runtime`: en Docker (y por tanto en Render) `/brand/*.svg` respondía 404 y el logo aparecía roto. Con `npm start` funcionaba, por lo que solo lo detectó la fase `shell` en Docker. Corrección: `COPY --from=build /app/public ./public` en el `Dockerfile`, con regresión en `compose-smoke.sh` (HTTP 200) y en `shell.spec.ts` (imagen cargada, `naturalWidth > 0`).

## Accesibilidad (D-002-3, D-002-8)

- axe (`@axe-core/playwright` 4.14.0, etiquetas `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`): **0 infracciones** en `/`, `/login`, `/login?error=1`, `/signup`, `/forgot-password`, `/denied`, `/auth/confirm`, Inicio expandido, Inicio compacto y drawer abierto a 375 px. Incluye `color-contrast`.
- Contrastes de D-002-8: botón primario blanco sobre `#14477E` (9,41:1), enlaces y foco `#14477E`, bordes de campo `#64748B` (4,76:1).
- Teclado: foco visible (`outline` comprobado), sidebar compacta con Enter, tooltip con el foco, drawer que se cierra con Escape y devuelve el foco al botón «Menú».
- Estados no solo por color: mensajes con icono y texto (`role="alert"`/`"status"`); el rojo de error solo como borde.

## Criterios

| Criterio | Evidencia | Estado |
|---|---|---|
| S002-AC-01 | Tokens en `@theme` con la paleta de Tailwind eliminada (`--color-*: initial`); solo existen los 12 colores de la guía. Logo oficial sin modificar | Cumplido |
| S002-AC-02 | 18/18 + 1/1 de `auth-supabase.spec.ts`, archivo sin cambios | Cumplido |
| S002-AC-03 | `ui.spec.ts`: `/app` sin sesión → 307 a `/login`, sin marcado del shell. `shell.spec.ts`: usuario y rol en la topbar | Cumplido |
| S002-AC-04 | `shell.spec.ts`: `aria-expanded`, `aria-current`, tooltip con foco, preferencia tras recargar | Cumplido |
| S002-AC-05 | `shell.spec.ts` y `ui.spec.ts`: drawer con botón, capa y Escape; sin desplazamiento horizontal a 1440, 1024 y 375 px | Cumplido |
| S002-AC-06 | 6 tarjetas con `data-empty="true"` y ningún dígito en sus valores | Cumplido |
| S002-AC-07 | axe sin infracciones (arriba) | Cumplido |
| S002-AC-08 | La navegación tiene un solo enlace («Inicio») | Cumplido |
| S002-AC-09 | CI del pull request (head `8220caa`): `app`, `hygiene`, `compose-smoke` y `auth-e2e (docker)` en verde; fusionado como `0bab896` | Cumplido |
| S002-AC-10 | Sin cambios en `src/auth`, `src/proxy.ts`, `src/db`, migraciones ni configuración externa; búsqueda de secretos en el diff | Cumplido |
| S002-AC-11 (B) | Merge hecho (pull request) y despliegue LIVE de `0bab896` confirmado en Render; falta la validación visual manual en la URL | Pendiente |
| S002-AC-12 (B, D3) | Depende de P-01, P-11 y P-17 | Pendiente |

## Evidencia visual

Las capturas originales de este sprint no se incluyen en la copia de portafolio porque muestran la marca corporativa de origen. Se conservaron intactas en el repositorio fuente; los escenarios y resultados textuales permanecen en este registro.

## Decisiones menores tomadas en la implementación

- Tipografía con las pilas exactas del sistema de origen en `:root` (`--app-font-display`, `--app-font-body`, `--app-font-mono`), conectadas a Tailwind 4 con `@theme inline` (`font-display`, `font-sans`, `font-mono`). Outfit e Inter se autoalojan con `next/font/google` (D-002-1), que registra las caras con los nombres `"Outfit"` e `"Inter"`; Poppins, JetBrains Mono y las fuentes del sistema son solo respaldo y no se descargan. `ui.spec.ts` comprueba en el navegador los tokens exactos, Outfit en encabezados, Inter en texto, etiquetas, campos, botones y enlaces, que las caras están cargadas y que los archivos salen de `/_next/static/media/`. Chrome muestra `BlinkMacSystemFont` como `system-ui` en el estilo computado; el CSS servido conserva la pila literal.
- Drawer con `<dialog>` modal nativo: el navegador atrapa el foco, lo cierra con Escape y lo devuelve al botón, sin librería.
- La preferencia de la sidebar se guarda en `localStorage` mediante `useSyncExternalStore`: render del servidor expandido y sin errores de hidratación.
- `requireUser()` se ejecuta una vez por petición en `/app` (React `cache`). Sigue siendo la barrera en el servidor; el layout no la sustituye.
- En móvil (< 640 px) la topbar oculta el correo y el rol para no recortarlos; el Inicio sigue mostrando «Sesión iniciada: …».
- El texto «Sesión iniciada: … (rol)» se conserva literal en el Inicio porque lo verifican los E2E existentes.
- El `package-lock.json` pierde 276 entradas de OpenNext/AWS que ya no estaban en `package.json` (restos de la retirada del adaptador). Solo se añade `@axe-core/playwright`.
- `auth-e2e.sh` ejecuta la fase `shell` al final, porque el logout global revocaría la sesión que se guarda para la fase tras el reinicio.

## Pendiente (B, con autorización)

Hecho: merge (pull request) y despliegue manual en Render, confirmado LIVE con `0bab896`. Pendiente: validación visual manual en la URL (login, Inicio, sidebar y logout) y A-17 de solo lectura. D3 con la cuenta de responsable del producto depende de P-01, P-11 y P-17.
