# Lenguaje UX/UI — Mini CRM

**Estado:** dirección visual acordada para prototipos y Sprint 002; no es aprobación de cada pantalla ni autoriza despliegues.
**Fuentes:** [sistema de diseño](design-system.md), componentes implementados y criterios de aceptación del CRM. Las capturas históricas que contenían marcas previas no forman parte de esta copia; esta guía conserva los requisitos funcionales y visuales, no la identidad de otros productos.

## Objetivo
CRM operativo, compacto, sobrio y coherente con el sistema visual propio del producto.

## Tokens y layout
Fuente de verdad: [design-system.md]

## Marca y navegación
- Logo horizontal: `docs/architecture/assets/mini-crm-logo.svg`; copia pública idéntica `public/brand/mini-crm-logo.svg`.
- Logo cuadrado: `docs/architecture/assets/mini-crm-mark.svg`; copia pública idéntica `public/brand/mini-crm-mark.svg`.
- Sidebar expandida: horizontal, iconos y etiquetas; compacta: cuadrado, iconos, tooltips, foco y nombres accesibles. Persistir preferencia sin datos de cuenta. Móvil: drawer temporal, cierre con Escape.
- Topbar compacta con título, acciones necesarias y menú de usuario. No incorporar facturación, créditos ni promoción fuera del alcance del CRM.
- Navegación prevista: Inicio, Pipeline, Seguimientos, Contactos y Reportes. No presentar enlaces a módulos aún no implementados.

## Inicio de sesión del CRM
Usar fondo gris claro, el logotipo horizontal del CRM centrado
**Excluir:** pestaña sin contraseña, Google/Facebook y enlace comercial «Regístrate gratis». **Conservar** el flujo de `/signup` restringido a allowlist: DC-05 permite autorregistro únicamente de correos preautorizados; puede usarse enlace discreto «Registrar correo autorizado», sin prometer registro público. No modificar Supabase Auth, acciones, cookies, roles, sesiones, recovery ni errores genéricos al cambiar la apariencia.

## Pantallas y alcance
| Vista | UX acordada | Sprint de implementación |
|---|---|---|
| Shell | Sidebar dual, topbar, logout, navegación por teclado, responsive y estados | 002 |
| Dashboard operativo | Pendientes, vencidas, sin responsable, próximas, sin contacto 7 días, ventas/altas sin seguimiento; cada métrica enlaza a lista filtrada | Estructura 002, datos 011 |
| Pipeline | Kanban por etapa; tarjeta con oportunidad, responsable, próxima actividad y estado; filtros; alternativa tabla; selector de etapa antes que drag-and-drop | 003 |
| Seguimientos | Lista/agenda ordenada por urgencia, responsable, próxima fecha y estado | 004 |
| Detalle oportunidad | Resumen, contacto, link Crisp si existe, timeline **vertical** de notas/actividades/cambios con autor y fecha | 003–004 |

No mostrar cifras falsas como datos reales: estados vacíos o placeholders identificados. No introducir Sankey, pronóstico trimestral, burbujas, timeline horizontal multiempresa tipo Gantt ni drag-and-drop en MVP inicial. Son referencias de exploración, no requisitos aprobados.

## Componentes
Diseñar según necesidad: `AppShell`, `Sidebar`, `Topbar`, `BrandLogo`, `PageHeader`, `MetricCard`, `StatusBadge`, `FilterBar`, `DataTable`, `OpportunityCard`, `ActivityTimeline`, `EmptyState`, `ErrorState` y controles de formulario. Implementar solo los que use cada sprint. Stack existente: Next.js 16, React 19 y Tailwind CSS 4; no introducir librerías pesadas sin justificar.

## Accesibilidad, seguridad y rendimiento
- Foco visible, etiquetas, `aria-expanded`, tooltips, teclado, contraste AA verificado y estados no dependientes solo del color.
- Estados carga/vacío/error/permisos; mensajes sin detalles internos ni enumeración de usuarios.
- Datos en Server Components cuando sea posible; Client Components solo para interacción.
- Filtrar y paginar en PostgreSQL, no cargar todo el pipeline en el navegador; evitar N+1 e indexar según consultas reales.
- Probar 1440, 1024 y 375 px; sin scroll horizontal global ni botones inaccesibles.

## Criterios de revisión
1. El inicio de sesión cubre los controles y estados de esta guía con los recursos visuales del CRM.
2. Dashboard operativo con menú expandido y datos ficticios explícitamente etiquetados.
3. Pipeline con menú compacto, Kanban y estados; prototipo no equivale a CRUD funcional.
4. Revisar los componentes con la persona responsable del producto antes de fijarlos.
5. Esta guía no autoriza cambios en sistemas externos; mantener los recursos y la implementación del CRM dentro de este repositorio.


## Skeleton loading y revisión de compras (propuesta para Sprint 014)

- Distinguir `sales.pending_review` (revisión comercial de una compra) de `integration_events.needs_review` (incidencia/diagnóstico de integración). No reutilizar la pantalla de eventos como si fuera una bandeja de revisión de ventas.
- Antes de implementar una bandeja de compras pendientes, auditar permisos, modelo de datos y acciones existentes. Prototipar lista/detalle, confirmación/rechazo, motivo, actor, fecha y estados; persona responsable del producto debe aprobar el flujo antes de implementar.
- Skeletons para tablas, tarjetas y paneles mientras carga información; dimensiones estables, sin cifras falsas y con alternativa accesible. En botones, usar loading/disabled, no skeleton.
- El patrón debe respetar movimiento reducido y reutilizar tokens del design system; no inventar colores, sombras ni radios.
