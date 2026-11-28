# Sistema visual — Mini CRM

## Estado y alcance

Este documento consolida los requisitos visuales y las decisiones aplicadas al Mini CRM. Las propuestas se identifican como tales; su presencia en esta guía no implica que estén implementadas.

- **Objetivo:** mantener una identidad visual coherente del Mini CRM y una interfaz accesible, sin depender de marcas o implementación de otros productos.
- **Alcance actual:** documenta tokens y patrones visuales presentes en el Mini CRM e identifica propuestas para revisión. Un patrón propuesto no se considera implementado por aparecer en esta guía.
- **Fuente de referencia:** decisiones de producto y criterios visuales documentados en este repositorio. Los valores no validados se mantienen como propuestas y no se infieren de materiales ausentes.
- **Regla de cambios:** si una necesidad visual no está cubierta por esta guía, documentar la propuesta y revisar su impacto antes de incorporar tokens o patrones.
- **Marca:** los recursos visuales del Mini CRM se encuentran en `docs/architecture/assets/mini-crm-logo.svg` y `docs/architecture/assets/mini-crm-mark.svg`.

## 1. Tokens de color confirmados

| Token semántico | Valor | Uso |
|---|---|---|
| Brand primary | `#1AA5FC` | Acciones principales, botones y enlaces |
| Brand primary hover | `#0C83D0` | Hover de acciones principales |
| Brand deep | `#14477E` | Encabezados, secciones oscuras y áreas de marca |
| Text | `#1E293B` | Texto principal |
| Muted | `#64748B` | Texto secundario |
| Border | `#E2E8F0` | Bordes y divisores |
| Page background | `#F8FAFC` | Fondo de página |
| Surface/card | `#FFFFFF` | Tarjetas y superficies |
| Success | `#10B981` | Estado exitoso |
| Error | `#EF4444` | Errores y acciones destructivas |
| Warning | `#F59E0B` | Advertencias |
| Info | `#3B82F6` | Información |

Los estados semánticos no deben comunicarse únicamente con color: deben acompañarse de texto, iconografía u otra señal accesible. Para fondos suaves, usar las variantes semánticas definidas en esta guía; no crear valores `rgba()` improvisados.

## 2. Tipografía

- **Outfit:** títulos y encabezados (pesos 600–900).
- **Inter:** cuerpo, interfaz y datos (pesos 400–600).
- **JetBrains Mono:** fragmentos de código y valores técnicos cuando corresponda.
- No usar más de dos familias tipográficas en una misma interfaz; JetBrains Mono se reserva para contenido técnico.
- Texto general de al menos 16 px. Se permite 14 px solo para vistas densas de panel, si la legibilidad se conserva.
- Los valores numéricos de métricas y tablas deben usar cifras tabulares cuando la tecnología elegida lo permita.

Antes de implementar las fuentes, definir su carga y estrategia de fallback según el stack del producto; evitar dependencias externas innecesarias y revisar impacto de rendimiento.

## 3. Espaciado y estructura

Escala base de 4 px; valores de referencia:

`4, 8, 12, 16, 24, 32, 48, 64, 80, 112 px`

Referencias del sistema existente:

- Sidebar: 220 px; variante colapsada: 60 px.
- Topbar: 56 px.
- Grid de marketing: 12 columnas con separación de 24 px; es una referencia, no un requisito automático para cada vista del CRM.
- Formularios de panel: separación entre grupos de 12 px.
- Padding de tarjetas: 16 px.
- Celdas de tabla: 8 px.

Estos valores son referencias visuales iniciales. Validar la navegación y el contenido real del CRM antes de fijar el layout definitivo. Debe ser responsive y usable en pantallas estrechas; no forzar anchos fijos que produzcan overflow.

## 4. Componentes y estados

### Botones

- **Primary:** fondo brand primary, texto blanco y tipografía Inter 600. **Aplicación en el Mini CRM (D-002-8, 2026-11-01):** el blanco sobre `#1AA5FC` da 2,68:1 y no cumple AA, así que el botón primario usa fondo Brand deep `#14477E` con texto blanco (9,41:1); el hover añade un anillo interior de 2 px en `#1AA5FC`. Enlaces y anillo de foco en `#14477E`; borde de campos en Muted `#64748B` (4,76:1). `#1AA5FC` queda como acento decorativo, no como color de texto. El rojo de error (3,76:1 sobre blanco) se usa como borde o señal junto a un icono y texto, no como color de texto.
- **Secondary:** borde de 1.5 px usando el color primary.
- **Ghost:** borde neutral.
- **Danger:** token de error.
- Radio de referencia: 8 px.
- Hover primary: color `#0C83D0` y elevación visual sutil conforme al sistema visual del CRM. **Aplicación (Sprint 014, T11):** anillo interior `#1AA5FC` (D-002-8) más la sombra `shadow-card`, sin transición cuando se pide movimiento reducido.
- Los estados disabled, loading, focus y error deben distinguirse y ser accesibles.

### Tarjetas, formularios y tablas

- Usar superficies blancas sobre fondo `#F8FAFC`, con bordes y radios definidos por tokens.
- Sombra única `shadow-card` (Sprint 014, T11; ver §11). No inventar otras sombras ni valores de radio adicionales.
- Formularios con etiquetas visibles, validación cercana al campo y mensajes de error comprensibles.
- Tablas densas deben preservar legibilidad, alineación de datos y comportamiento responsive.
- Los indicadores de seguimiento (pendiente, vencido, abandonado, ganado/perdido) deben combinar color con texto o icono, no depender exclusivamente del color.

## 5. Estados de carga y skeleton (patrón propuesto)

- Skeleton únicamente para regiones de contenido con carga asíncrona y estructura conocida: filas de tabla, tarjetas métricas y paneles/listas.
- Mantener dimensiones aproximadas del contenido final para minimizar CLS/layout shift.
- No usar skeleton para botones/acciones; usar estado loading/disabled del control.
- No incluir números, etiquetas ni contenido que pueda confundirse con datos reales.
- Mantener contraste suficiente sin introducir colores, sombras, radios o tokens nuevos; reutilizar superficies y bordes existentes.
- Respetar `prefers-reduced-motion`; evitar shimmer continuo cuando el usuario solicita movimiento reducido.
- El skeleton debe ocultarse de tecnologías asistivas cuando sea decorativo y la región debe comunicar su estado de carga mediante semántica accesible (por ejemplo, `aria-busy`).
- Este patrón sigue propuesto para revisión de producto; no autoriza incorporar tokens nuevos ni rediseñar pantallas por sí solo.

## 6. Principios visuales

- Aplicar una distribución aproximada 60% neutrales, 30% color secundario y 10% acento.
- Evitar negro puro; usar `#0F172A` cuando se necesite el neutral más oscuro.
- Mantener como máximo tres niveles de jerarquía visual simultáneos.
- Evitar adornos, degradados, sombras o colores añadidos sin token aprobado.
- Priorizar claridad operativa: etapa de oportunidad, responsable, siguiente seguimiento y vencimientos deben identificarse rápidamente.
- Incluir estados vacíos, carga, error, permisos insuficientes y confirmación de acciones relevantes.
- Accesibilidad: foco visible, contraste suficiente, controles con nombre accesible y uso por teclado.

## 7. Aplicación al Mini CRM

El CRM debe mantener una identidad visual propia y una navegación y densidad adecuadas al trabajo comercial. No debe incorporar marcas, textos ni recursos de otros productos.

Prioridades visuales para el MVP:

1. **Pipeline:** distinguir etapas y estado de cada oportunidad sin depender solo del color.
2. **Seguimientos:** destacar la próxima acción, responsable y fecha; diferenciar vencidos de pendientes.
3. **Detalle de oportunidad/contacto:** presentar la información en grupos claros y mantener visible la acción principal.
4. **Dashboard:** métricas resumidas, embudo y tiempos, sin sobrecargar la pantalla.
5. **Integración Crisp:** mostrar claramente cuándo una oportunidad se creó o cuándo hubo un error, sin añadir confirmaciones que contradigan el flujo funcional aprobado.

Los patrones de interfaz se aplican según los requisitos funcionales y el stack actual del producto.

## 8. Implementación técnica

La aplicación usa Next.js 16, React 19 y Tailwind CSS 4. Sprint 002 implementó tokens compartidos mediante `@theme` y variables CSS. Outfit e Inter se cargan con `next/font`; JetBrains Mono se conserva como opción monoespaciada. Las clases `font-display`, `font-sans` y `font-mono` exponen las familias tipográficas a los componentes reutilizables de `src/components/ui/`.

Las notas históricas de esta guía también incluyen reglas de un panel legado Bootstrap 3. Ese override no forma parte de la implementación actual ni se traslada al stack del Mini CRM.

## 9. Recursos visuales del producto

Los recursos gráficos propios del Mini CRM están versionados en SVG: `docs/architecture/assets/mini-crm-logo.svg` y `docs/architecture/assets/mini-crm-mark.svg`. Las copias públicas se encuentran en `public/brand/mini-crm-logo.svg` y `public/brand/mini-crm-mark.svg`. Mantener las copias sincronizadas al modificarlas; no recrear el logotipo como aproximación.

## 10. Checklist para cada cambio visual

- [ ] Se revisó este documento y los requisitos de la pantalla.
- [ ] Se reutilizan tokens existentes; no hay colores, radios o sombras improvisados.
- [ ] Los estados no se distinguen solo por color.
- [ ] Se revisaron foco, teclado, etiquetas y contraste.
- [ ] Se probó responsive y no hay overflow inesperado.
- [ ] Se contemplan carga, vacío y error cuando corresponda.
- [ ] Se verificó que el cambio no amplía el alcance funcional del MVP.

## 11. Pendientes antes de cerrar el diseño visual

- [ ] Revisar tokens o patrones pendientes antes de ampliar la guía.
- [x] Stack del producto documentado: Next.js 16, React 19 y Tailwind CSS 4.
- [x] Prototipos de acceso, inicio y pipeline revisados en el [plan del Sprint 002](../planning/sprints/sprint-002.md) §3; se implementaron el acceso, el shell y la página de Inicio.
- [x] Sprint 003: contactos, detalle de oportunidad y pipeline Kanban según el [plan del Sprint 003](../planning/sprints/sprint-003.md) §3. Componentes nuevos en `src/components/ui/`: `SelectField`, `StatusBadge` (texto + marca de forma distinta por etapa; el color solo es el borde), `OwnerLabel` («Sin asignar» con icono punteado), `Pagination` y `ActivityTimeline` (vertical); `TextField` admite `error` (`aria-invalid` y mensaje con icono). Tarjeta y columna del Kanban en `src/app/app/pipeline/`. Sin colores, sombras ni radios nuevos.
- [x] Sprint 004: Seguimientos, detalle de oportunidad ampliado y tarjeta con próxima fecha según el [plan del Sprint 004](../planning/sprints/sprint-004.md) §3. Componentes nuevos en `src/components/ui/`: `FollowUpBadge`/`FollowUpBadges` (Vencida ▲, Abandonada ◆, Pendiente ◔, Sin próxima fecha –; texto + marca de forma, el color solo es el borde con los tokens `error`, `warning`, `info` y `muted`), `TabLinks` (pestañas como enlaces con `aria-current` y borde más grueso, sin JavaScript), `DateTimeField` (`datetime-local` con la ayuda «Hora de Ciudad de México») y `TextAreaField`; `ActivityTimeline` muestra actividades manuales con su texto y el motivo o la nota de cierre y reapertura. Navegación «Inicio · Pipeline · Seguimientos · Contactos» con un icono propio de calendario. Sin colores, sombras ni radios nuevos.
- [x] Decisiones visuales registradas en Sprint 014 (2026-11-17), que actualizan D-002-2
  - **Iconos:** `lucide-react` (licencia ISC) detrás de `src/components/icons.tsx`; las páginas importan desde ese archivo, nunca de la biblioteca. Siempre decorativos (`aria-hidden`), el nombre accesible lo da el texto. Indicadores (`MetricCard`) con icono en una caja `bg-brand/10`; acciones principales (Buscar, Filtrar, Mover, Asignar, Guardar fecha, Registrar, Cerrar como perdida, Confirmar/Rechazar compra) con icono de 16 px.
  - **Estados (`Badge`, `StatusBadge`, `FollowUpBadge`):** borde del token + fondo suave del mismo token al 10 % (`bg-<token>/10`, sin valores de color nuevos) + icono + texto; texto e icono en `ink`. Vencida `error` (alerta), Abandonada `muted` (archivo), Pendiente `info` (reloj), Sin próxima fecha borde punteado sin fondo; Ganada `success` (trofeo), Perdida `ink` (círculo con X), Nueva `info`, Contactada `brand`, En negociación `warning`.
  - **Carga:** skeletons (`src/components/ui/skeleton.tsx`) dentro de `<Suspense>` en cada página, después de su control de acceso; nunca `loading.tsx` de ruta en `/app` (rompería el 403).
  - **Elevación (T11, opción 1 elegida por responsable del proyecto):** token único `--shadow-card: 0 1px 2px rgba(15,23,42,.04), 0 4px 12px rgba(15,23,42,.07)` en `src/app/globals.css` (utilidad `shadow-card`); las sombras por defecto de Tailwind se eliminan (`--shadow-*: initial`). Se aplica junto al borde `line`, nunca en su lugar, a las superficies de contenido de primer nivel: indicadores de Inicio, tabla de compras y aviso «Compras por validar»; tarjetas y panel «Ganadas recientes» del Pipeline; tablas y tarjetas móviles de Seguimientos, Contactos y Usuarios; tablas de Compras y Eventos; tarjetas de revisión de compras; paneles y formularios del detalle de contacto y de oportunidad, y los formularios de alta y edición. No la llevan: navegación (barra lateral, topbar, menú móvil), pestañas, controles, avisos de formulario, skeletons ni la tarjeta del login (D-002-5). Las tarjetas no son clicables como bloque, así que no cambian en hover; el hover elevado es solo del botón primario.
