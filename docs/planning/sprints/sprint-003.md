# Sprint 003 — Contactos y oportunidades

**Estado:** **PUBLICADO** (2026-11-02): pull request fusionado (`c11df8e`), fase B completada (§10) y S003-AC-14 validado; S003-AC-15 pendiente. Plan **APROBADO** por responsable del proyecto (2026-11-02): alcance funcional, D-003-1…7, esquemas de pantallas del §3, arquitectura de datos y estrategia de pruebas, con los tres ajustes de la revisión (§5.2 y §5.2.1, §3.2.1 y §5.4). La aprobación autoriza la implementación en `feature/003-contactos-oportunidades` con un PR propio; **no** autoriza migraciones ni SQL en Supabase alojado, despliegues en Render ni el merge, que siguen requiriendo autorización individual (§14).
**Base:** `main` @ `0bab896` (pull request, Sprint 002, fusionado el 2026-11-01 con CI en verde). **Plan maestro:** [§1](../plan-maestro-sprints.md#1-secuencia-de-sprints) (fila 003) y [§5](../plan-maestro-sprints.md#5-recomendaciones-r--que-requieren-decisión-por-sprint).
**Hito asociado:** D7 (fecha objetivo 2026-11-10), junto con el Sprint 004. **Rama de implementación prevista:** `feature/003-contactos-oportunidades`.

## 1. Objetivo demostrable

Con su cuenta autorizada, una persona del equipo puede, en la URL desplegada:
1. dar de alta, consultar y editar **contactos** con correo y teléfono normalizados, y ver que un correo o teléfono que ya pertenece a otro contacto se rechaza (sin fusionar);
2. dar de alta, consultar y editar **oportunidades** de un contacto;
3. verlas en un **pipeline Kanban** con las etapas `nueva`, `contactada` y `en_negociacion`, y moverlas con un selector;
4. asignar o reasignar el **responsable** (usuario activo o «Sin asignar»);
5. ver en la ficha de la oportunidad el **historial de actividades de sistema** (creación, cambio de etapa y asignación);
6. cerrar sesión, volver a entrar y encontrar todo igual: **persistencia real en PostgreSQL**.

Dos ediciones simultáneas de la misma oportunidad o del mismo contacto no se sobrescriben en silencio: la segunda recibe un aviso de conflicto (concurrencia optimista con `version`).

### Trazabilidad

| Elemento | IDs |
|---|---|
| Requisitos | PRD-RF-001, PRD-RF-002, PRD-RF-004 (parte de contacto; la conversación de Crisp llega en 005), PRD-RF-015, PRD-DEM-002 (parcial), PRD-PLA-004 (parcial: los seguimientos llegan en 004), PRD-RNF-001 (sin cambios) |
| Decisiones | DC-05 rev. 2 y DC-15 (sin cambios), DC-08, DC-10, DC-13 (ningún usuario marca `ganada`) |
| Recomendaciones que decide este sprint | R-01, R-02 (solo la parte de etapas abiertas), R-06, R-13, R-19 y R-16 (solo la parte del pipeline) — §6 |
| Criterios del producto | AC-OPP-01, AC-OPP-02, AC-OPP-05, AC-OPP-06, AC-CON-01, AC-CON-04; AC-OPP-04 (parcial: rechazo de `ganada`); AC-AUTH-01 (completa «ve el pipeline»), AC-AUTH-04 (páginas nuevas), AC-AUTH-05 (acciones nuevas) |
| Fuera de este sprint | AC-OPP-03 y el resto de AC-OPP-04 (cierres y reaperturas, 004); AC-CON-02 y AC-CON-03 (eventos, 005); AC-FUP-* (004) |
| ADR y guías | ADR-001 (Docker), ADR-002, ADR-004; [modelo-datos](../../architecture/modelo-datos.md), [design-system](../../architecture/design-system.md), [ux-ui-language](../../architecture/ux-ui-language.md) |
| Pendientes relacionados | P-08 (R-* de este sprint), P-12 (tokens de sombra y fondos semánticos: no se usan), P-01/P-11/P-17 (para que responsable del producto pruebe con su cuenta) |

## 2. Estado de partida y lo que se preserva

Comprobado en `main` @ `0bab896`:

- **Esquema:** solo `users` (migraciones `0000_auth_tables` y `0001_supabase_auth`). `users.id` es `text`; las FK hacia usuarios usan ese tipo.
- **Autorización:** `requireUser()` en cada página protegida; Server Actions (Next 16 rechaza un `Origin` ajeno); el proxy solo renueva la sesión. **No se toca** `src/auth/*`, `src/proxy.ts` ni las rutas `api/health*`.
- **Rol de base de datos en Supabase:** la aplicación se conecta como `crm_poc_app` (mínimo privilegio, sin `BYPASSRLS`) y `public.users` tiene RLS con política solo para ese rol; los roles de la Data API (`anon`, `authenticated`, `service_role`) no tienen privilegios (A-5a, A-5b, A-6). **Las tablas nuevas necesitan los mismos permisos y RLS**, que no son portables y no van en la migración Drizzle (§5.4).
- **Interfaz:** tokens en `@theme`, `Button`, `SubmitButton`, `TextField`, `FormMessage`, `PageHeader`, `EmptyState`, `MetricCard`, `AppShell`, `Sidebar`, `Topbar`, `MobileNav` e iconos propios. Se reutilizan sin cambiar su apariencia.
- **Pruebas que cambian a propósito:** `e2e/shell.spec.ts` exige hoy un único enlace de navegación (S002-AC-08). Al añadir Pipeline y Contactos se actualiza esa aserción a la lista exacta de enlaces; el resto de `shell.spec.ts` y `auth-supabase.spec.ts` no se modifica.
- **Inicio:** se conservan las 6 tarjetas vacías, el texto «Sesión iniciada: … (rol)» y `data-testid="current-user"`. Solo se corrige el texto que quedaría falso («Todavía no hay oportunidades… se habilitarán en las próximas entregas») por accesos a Pipeline y Contactos; los indicadores siguen vacíos hasta el Sprint 011.

## 3. Pantallas y navegación (checkpoint visual 0)

Esquemas de baja fidelidad. Colores, tipografías y radios son los tokens existentes; sin sombras ni fondos semánticos suaves (D-002-5, P-12). Los textos `[ejemplo]` solo existen en el prototipo.

### 3.1 Navegación y rutas

Sidebar (D-002-4: solo módulos implementados): **Inicio · Pipeline · Contactos**. Seguimientos y Reportes no aparecen.

| Ruta | Pantalla | Tipo |
|---|---|---|
| `/app/pipeline` | Kanban de oportunidades abiertas; filtro por responsable (`?responsable=yo\|sin\|<id>`) | Server Component; selector de etapa por formulario |
| `/app/contactos` | Lista paginada (25 por página) con búsqueda `?q=` | Server Component |
| `/app/contactos/nuevo` | Alta de contacto | Formulario + Server Action |
| `/app/contactos/[id]` | Ficha: datos, identificadores y oportunidades del contacto; botón «Nueva oportunidad» | Server Component |
| `/app/contactos/[id]/editar` | Edición del contacto | Formulario + Server Action |
| `/app/oportunidades/nueva?contacto=<id>` | Alta de oportunidad para ese contacto | Formulario + Server Action |
| `/app/oportunidades/[id]` | Detalle: resumen, contacto, etapa, responsable, historial vertical | Server Component + formularios |
| `/app/oportunidades/[id]/editar` | Edición del título | Formulario + Server Action |

Las oportunidades se crean **desde la ficha del contacto**, lo que evita un selector de contactos con búsqueda en el cliente. El botón «Nueva oportunidad» del pipeline lleva a `/app/contactos` con el texto «Busca o crea el contacto de la oportunidad».

### 3.2 Pipeline (1440 px, sidebar compacta)

```
┌────┬──────────────────────────────────────────────────────────────────────────┐
│[■] │ Pipeline                                                   [S ▾]         │ topbar 56 px
├────┼──────────────────────────────────────────────────────────────────────────┤
│ ▣  │ Pipeline                                         [+ Nueva oportunidad]   │ PageHeader
│ ▤  │ Responsable [Todos ▾]  (Todos · Mis oportunidades · Sin asignar · …)     │ filtro (GET)
│ ☰  │                                                                          │
│    │ Nueva (2)               Contactada (1)          En negociación (0)       │ <section> + h2
│    │ ┌────────────────────┐  ┌────────────────────┐  ┌────────────────────┐   │
│    │ │[ejemplo] Plan SMS  │  │[ejemplo] Renovación│  │ Sin oportunidades  │   │ EmptyState
│    │ │Contacto: Contacto de ejemplo  │  │Contacto: Grupo X   │  │ en esta etapa.     │   │
│    │ │Resp.: ● Sin asignar│  │Resp.: Responsable  │  └────────────────────┘   │
│    │ │Etapa [Nueva ▾][Mover]│ │Etapa [Contact.▾][Mover]                        │
│    │ └────────────────────┘  └────────────────────┘                           │
│    │ Mostrando 50 de 63      Mostrando 1 de 1                                 │ por columna
│ »  │ [Cargar más]            (sin botón: no hay más)                          │ independiente
└────┴──────────────────────────────────────────────────────────────────────────┘
```

- Tarjeta (`OpportunityCard`): título enlazado al detalle, contacto, responsable («Sin asignar» con icono y texto, no solo color), origen solo si no es `manual`. **Sin** próxima fecha ni estados vencida/pendiente (Sprint 004).
- Cambio de etapa: `<select>` con las tres etapas abiertas + botón «Mover», con `version` oculta. Sin arrastrar y soltar (ux-ui-language). Si hay conflicto, la página vuelve con un `FormMessage` «Otra persona cambió esta oportunidad. Revisa los datos actuales e inténtalo de nuevo.».
- Columnas: `ganada` y `perdida` no se muestran (no existen todavía cierres). La consulta filtra, ordena y limita en PostgreSQL.
- Sin vista de tabla alternativa ni drag-and-drop (D-003-4).

#### 3.2.1 Paginación por columna («Cargar más»)

| Aspecto | Diseño |
|---|---|
| Página inicial | El Server Component carga, **por columna**, las primeras 50 tarjetas y el total de la columna con el filtro de responsable aplicado (un `count(*) … group by stage` y una consulta por etapa con `LIMIT 51` para saber si hay más) |
| Orden | Estable y total: **`updated_at DESC, id DESC`** (el `id` desempata filas con el mismo instante) |
| Cursor (keyset, sin `OFFSET`) | El par `(updated_at, id)` de la última tarjeta mostrada. `updated_at` viaja como texto UTC con **microsegundos** generado por PostgreSQL (`to_char(updated_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`), no como `Date` de JavaScript (que trunca a milisegundos y podría omitir o repetir filas). Codificado en base64url; el servidor lo valida (formato de fecha y UUID) y lo rechaza si no es válido |
| Siguiente página | `WHERE stage = $etapa AND <filtro de responsable> AND (updated_at, id) < ($ts::timestamptz, $id::uuid) ORDER BY updated_at DESC, id DESC LIMIT 51` (comparación de fila, usa el índice) |
| Índices | En lugar de `(stage, updated_at)` y `(owner_user_id, stage)` del §5.1: **`(stage, updated_at DESC, id DESC)`** y **`(owner_user_id, stage, updated_at DESC, id DESC)`** |
| Interfaz | Componente de cliente `LoadMoreColumn` por columna: botón «Cargar más» que llama a una Server Action `loadMoreOpportunities({ etapa, responsable, cursor })` (con `requireUser()`, igual filtro que la página) y **añade** las tarjetas al final de esa columna. Cada columna mantiene su propio cursor; cargar en una no afecta a las otras. Las tarjetas se deduplican por `id` en el cliente como red de seguridad |
| Contadores | «Mostrando N de T» por columna (`aria-live="polite"`). Cada respuesta devuelve también el total actualizado de la columna. El botón desaparece cuando la respuesta indica que no hay más |
| Accesibilidad | `<button>` real con estado pendiente; tras cargar, el foco pasa a la primera tarjeta nueva. Sin JavaScript se ven las primeras 50 de cada columna y el total (limitación aceptada) |
| Mover una tarjeta | La acción de cambio de etapa actualiza `updated_at = now()` y `version`, y vuelve a `/app/pipeline` **conservando el filtro de responsable** (`revalidatePath` + `redirect`). La página se vuelve a renderizar con las primeras 50 de cada columna, de modo que la tarjeta movida aparece **la primera de su nueva columna** y desaparece de la anterior; los contadores se recalculan. Las páginas cargadas antes se descartan (comportamiento simple y predecible) |
| Ediciones concurrentes de otros usuarios | Si otra persona modifica una oportunidad entre dos cargas, su `updated_at` sube por encima del cursor y no aparece en las páginas siguientes hasta recargar; nunca aparece duplicada (deduplicación) ni en dos columnas a la vez tras recargar. Limitación aceptada y documentada |
| Móvil (375 px) | Mismo mecanismo; las columnas siguen apiladas en vertical y cada una tiene su botón «Cargar más» al final |

### 3.3 Pipeline a 375 px

Las tres columnas se apilan en vertical (cada una con su `h2`, «Mostrando N de T» y su propio «Cargar más»). El filtro ocupa todo el ancho. Sin desplazamiento horizontal global; no se usa un carrusel horizontal.

### 3.4 Contactos: lista y ficha

```
Contactos                                              [+ Nuevo contacto]
Buscar [nombre, empresa, correo o teléfono____] [Buscar]
┌──────────────────────┬──────────────┬───────────────────────┬──────────────┬───────────┐
│ Nombre               │ Empresa      │ Correo                │ Teléfono     │ Oportun.  │  DataTable
├──────────────────────┼──────────────┼───────────────────────┼──────────────┼───────────┤
│ [ejemplo] Contacto de ejemplo   │ Ejemplo SA   │ ana@example.test      │ +52 55…      │ 2 abiertas│
└──────────────────────┴──────────────┴───────────────────────┴──────────────┴───────────┘
« Anterior   Página 1   Siguiente »
```

- A 375 px la tabla se convierte en una lista de filas apiladas (nombre y datos debajo), no en una tabla con desplazamiento horizontal.
- Búsqueda: `display_name` y `company` con `ILIKE` (sin índice especial con el volumen del MVP) y coincidencia **exacta** sobre el correo o teléfono normalizado (usa el índice único). La búsqueda **nunca** sirve para identificar automáticamente: solo ayuda a encontrar.
- Ficha: grupo «Datos» (nombre, empresa, creado por y fecha), grupo «Identificadores» (todos los correos y teléfonos, marcando el principal), grupo «Oportunidades» (lista con etapa y responsable) y acción principal «Nueva oportunidad». Enlace «Editar».

```
Alta / edición de contacto
  Nombre *            [______________________]
  Empresa             [______________________]
  Correo              [______________________]   «Se guarda en minúsculas»
  Teléfono            [______________________]   «10 dígitos = México (+52) o formato +código»
  ⚠ Este correo ya pertenece a otro contacto: Ver contacto   (role="alert", enlace)
  [Guardar]  Cancelar
```

### 3.5 Detalle de oportunidad

```
← Pipeline
[ejemplo] Plan SMS anual                                   [Editar]
Contacto: Contacto de ejemplo (enlace)      Origen: Manual      Creada: 02-nov-2026 10:15
┌ Etapa ─────────────────────┐  ┌ Responsable ─────────────────────┐
│ [Contactada ▾] [Mover]     │  │ [Usuario de ejemplo ▾] [Asignar]          │
└────────────────────────────┘  └───────────────────────────────────┘
Historial                                                     ActivityTimeline (vertical)
 ● 02-nov 10:40  responsable del proyecto cambió la etapa de Nueva a Contactada
 ● 02-nov 10:32  responsable del proyecto asignó a Usuario de ejemplo
 ● 02-nov 10:15  responsable del proyecto creó la oportunidad (origen: manual)
```

- Fechas en `America/Mexico_City` con `Intl.DateTimeFormat` (sin dependencia nueva). El historial muestra solo actividades de sistema; las manuales llegan en el Sprint 004 sobre el mismo componente.
- Estados de carga (botones en estado pendiente con `SubmitButton`), vacío, error, conflicto y «no encontrado» (`notFound()` con una página genérica).

### 3.6 Componentes nuevos

`StatusBadge` (etapa con texto y forma, no solo color), `OpportunityCard`, `DataTable` (tabla simple y su versión apilada), `FilterBar` (un `<form method="get">`), `ActivityTimeline`, `SelectField` (etiqueta visible y error con `aria-describedby`, mismo estilo que `TextField`) y `Pagination`. Ninguna librería nueva.

## 4. Alcance y fuera de alcance

**En alcance:** lo del §1, la migración `0002`, el script de permisos para Supabase (§5.4), pruebas y evidencias.

| Fuera de alcance | Sprint |
|---|---|
| Seguimientos, actividades manuales, próxima fecha, `last_followup_at`, vencidas/abandonadas/pendientes | 004 |
| Cierre como `perdida`, motivo, reapertura; marcar `ganada` (nunca por usuario, DC-13) | 004 / 009 |
| `crisp_session_id`, enlace a Crisp, n8n, webhooks, `integration_events` | 005–008 |
| `external_account_id`, `signed_up_at`, tipo `registrado`, ventas y atribución | 007, 009 |
| Indicadores con datos en Inicio y dashboard | 011 |
| Administración de usuarios, permisos `admin` en la interfaz | 012 |
| Datos de demo y script de carga | 013 |
| Borrado o archivo de contactos y oportunidades; fusión de contactos; drag-and-drop; vista de tabla del pipeline; campos personalizados; importaciones o exportaciones | Avanzado o no aprobado |
| Cambios en Supabase Auth, proxy, cookies, roles, allowlist, hook o RLS de `users` | — |

## 5. Modelo de datos y migración

Subconjunto del [modelo de datos](../../architecture/modelo-datos.md) necesario para este sprint. Las columnas de sprints posteriores (`next_contact_at`, `last_followup_at`, `lost_reason`, `won_at`, `lost_at`, `crisp_session_id`, `external_account_id`, `signed_up_at`, `first_contact_at`) **no se crean ahora**: llegarán con migraciones aditivas en su sprint, sin datos que rellenar. Así no hay columnas sin uso ni restricciones a medias.

### 5.1 Tablas

**Enumeraciones (`pgEnum`):**
- `opportunity_stage`: `nueva`, `contactada`, `en_negociacion`, `ganada`, `perdida` (R-01 completo; la aplicación solo permite las tres abiertas en este sprint).
- `opportunity_source`: `manual`, `crisp`.
- `contact_identifier_type`: `email`, `phone`.
- `activity_kind`: `manual`, `system`.
- `activity_type`: `created`, `stage_changed`, `owner_changed` (el Sprint 004 añade los tipos manuales con su migración).

| Tabla | Columnas | Restricciones e índices |
|---|---|---|
| `contacts` | `id uuid PK default gen_random_uuid()`, `display_name text not null`, `company text`, `version integer not null default 1`, `created_by text → users(id)`, `created_at`, `updated_at timestamptz not null default now()` | `CHECK(char_length(btrim(display_name)) between 1 and 200)`; `CHECK(company is null or char_length(company) <= 200)`; `CHECK(version >= 1)`; índice `(created_at)` |
| `contact_identifiers` | `id uuid PK`, `contact_id uuid not null → contacts(id)`, `type contact_identifier_type not null`, `value_normalized text not null`, `is_primary boolean not null default false`, `source text not null default 'manual'`, `created_at` | **`UNIQUE(type, value_normalized)`** (R-06); **índice único parcial `(contact_id, type) WHERE is_primary`** (un principal por tipo); índice `(contact_id)`; `CHECK(type <> 'email' or (value_normalized = lower(btrim(value_normalized)) and char_length(value_normalized) <= 254 and value_normalized ~ '^[^[:space:]@]+@[^[:space:]@]+$'))` (exactamente un `@`, sin espacios, ≤ 254 caracteres; §5.1.1); `CHECK(type <> 'phone' or value_normalized ~ '^\+[1-9][0-9]{7,14}$')` (E.164, R-19) |
| `opportunities` | `id uuid PK`, `contact_id uuid not null → contacts(id)`, `title text not null`, `stage opportunity_stage not null default 'nueva'`, `owner_user_id text → users(id)` (nulo = sin asignar), `source opportunity_source not null default 'manual'`, `version integer not null default 1`, `created_by text → users(id)`, `created_at`, `updated_at` | `CHECK(char_length(btrim(title)) between 1 and 200)`; `CHECK(version >= 1)`; índices `(stage, updated_at DESC, id DESC)`, `(owner_user_id, stage, updated_at DESC, id DESC)` (paginación keyset, §3.2.1), `(contact_id, created_at)` |
| `activities` | `id uuid PK`, `opportunity_id uuid not null → opportunities(id)`, `kind activity_kind not null`, `type activity_type not null`, `body text`, `metadata jsonb not null default '{}'`, `occurred_at timestamptz not null default now()`, `created_by text → users(id)` | Índice `(opportunity_id, occurred_at)`; `CHECK(kind = 'manual' or body is null)`; **disparadores que rechazan `UPDATE`, `DELETE` y `TRUNCATE`** (solo inserción, R-12 / modelo §3; `TRUNCATE` añadido en la revisión del pull request) |

#### 5.1.1 Restricción de correo en PostgreSQL

Red de seguridad independiente de la validación de la aplicación (`normalizeEmail`, §5.2), en `contact_identifiers`:

```sql
CHECK (
  type <> 'email'
  OR (
    value_normalized = lower(btrim(value_normalized))
    AND char_length(value_normalized) <= 254
    AND value_normalized ~ '^[^[:space:]@]+@[^[:space:]@]+$'
  )
)
```

Sustituye al `LIKE '%_@_%'` de la primera versión del plan, que admitía varios `@` y espacios. El teléfono no se ve afectado.

- Todas las FK con `ON DELETE RESTRICT` (modelo §4). Sin `DELETE` de negocio desde la aplicación (R-13).
- `metadata` guarda solo IDs y etapas (`{"from":"nueva","to":"contactada"}`, `{"from_user_id":…, "to_user_id":…}`, `{"source":"manual"}`), nunca correos, teléfonos ni nombres: el historial resuelve los nombres al mostrarlo.
- **Cambio frente a modelo-datos:** `contacts.version` (el modelo solo la preveía en `opportunities`), porque la edición de contactos también admite conflictos. `contacts` no lleva todavía `external_account_id`, `signed_up_at` ni `first_contact_at`. Se registra en `modelo-datos.md` al implementar.

### 5.2 Normalización (R-06, R-19)

Funciones puras en `src/crm/normalize.ts`, sin dependencias (DC-10), con pruebas unitarias:

- **Correo:** `trim` + minúsculas; válido si tiene un único `@` con texto a ambos lados, sin espacios y ≤ 254 caracteres. No se valida el dominio ni se envía correo.
- **Teléfono (R-19).** Sin dependencias (no se usa `libphonenumber`). Se aplica en este orden:
  1. **Limpieza:** se eliminan espacios, guiones, puntos y paréntesis. Lo que queda debe ser solo dígitos, con un `+` opcional **únicamente** al principio. Cualquier otro carácter (letras, `/`, `#`, `ext`, un `+` intermedio) → rechazo.
  2. **Sin `+`:**
     - exactamente **10 dígitos** (número mexicano) → `+52` + los 10 dígitos;
     - exactamente **12 dígitos que empiezan por `52`** → `+` + los 12 dígitos;
     - cualquier otra longitud o prefijo (incluido `521` + 10 dígitos sin `+`, 11 o 13 dígitos) → rechazo.
  3. **Con `+52`** (México): el resto debe ser
     - exactamente **10 dígitos** → se conserva `+52` + 10 dígitos;
     - **`1` + 10 dígitos** (antiguo prefijo móvil) → se elimina **solo** ese `1`: `+52` + 10 dígitos;
     - cualquier otra longitud → rechazo.
  4. **Con `+` y otro código de país:** se conserva sin cambios si cumple E.164 (`^\+[1-9][0-9]{7,14}$`: primer dígito distinto de 0 y 8–15 dígitos en total); si no, rechazo. No se validan los planes de numeración de cada país (limitación aceptada).
  5. **Rechazo:** error en el campo «Escribe 10 dígitos o el número con + y código de país». No se guarda nada.
  - El `CHECK` de la base (`^\+[1-9][0-9]{7,14}$`) es la red de seguridad; la regla mexicana estricta vive en `normalizePhone`.
- **Nombre:** solo `trim` y colapso de espacios; **nunca** se usa para identificar ni para buscar duplicados (AC-CON-04).

#### 5.2.1 Casos de prueba de `normalizePhone`

Números sintéticos (serie `55 0000 xxxx`). Cada fila es un caso de `src/crm/normalize.test.ts`.

| Entrada | Resultado | Regla |
|---|---|---|
| `5500001234` | `+525500001234` | 10 dígitos → `+52` |
| `55 0000 1234`, `(55) 0000-1234`, `55.0000.1234` | `+525500001234` | Limpieza + 10 dígitos |
| `525500001234` | `+525500001234` | 12 dígitos con `52` → `+` |
| `+52 55 0000 1234` | `+525500001234` | `+52` + 10 dígitos |
| `+52 1 55 0000 1234`, `+5215500001234` | `+525500001234` | `+52 1` + 10 dígitos → se quita solo el `1` |
| `+1 415 555 0100` | `+14155550100` | Internacional E.164, se conserva |
| `+44 20 7946 0000` | `+442079460000` | Internacional E.164, se conserva |
| `+12345678` | `+12345678` | Límite inferior E.164 (8 dígitos) |
| `+123456789012345` | `+123456789012345` | Límite superior E.164 (15 dígitos) |
| `550000123` (9), `55000012345` (11) | Rechazo | Longitud sin `+` no admitida |
| `5215500001234` (13, sin `+`) | Rechazo | `521` sin `+` no admitido |
| `125500001234` (12, no empieza por `52`) | Rechazo | 12 dígitos sin `52` |
| `+52 55 0000 123` (9), `+52 55 0000 12345` (11) | Rechazo | `+52` con longitud no admitida |
| `+52 2 55 0000 1234` | Rechazo | Tras `+52` solo se admite `1` como prefijo extra |
| `+1234567` (7), `+<16 dígitos>` | Rechazo | Fuera de E.164 |
| `+0 555 0000 1234` | Rechazo | E.164 no empieza por 0 |
| `55-0000-12a4`, `55 0000 1234 ext 2`, `55+00001234`, `++525500001234` | Rechazo | Caracteres o `+` no admitidos |
| `""`, `"   "` | Campo vacío (se elimina el principal, §5.3) | No es un error |

### 5.3 Reglas de escritura (servidor)

Módulo de dominio `src/crm/` (consultas y comandos con Drizzle) y Server Actions delgadas en `src/app/app/**/actions.ts` que llaman primero a `requireUser()`.

| Operación | Regla |
|---|---|
| Crear contacto | Transacción: inserta `contacts` y sus identificadores (`is_primary = true`). Si un identificador ya existe (`UNIQUE` violado, también en carrera), se revierte todo y se responde «Este correo/teléfono ya pertenece a otro contacto» con enlace a ese contacto. **Nunca** se fusiona ni se reasigna (R-06). Se exige al menos nombre; correo y teléfono son opcionales (D-003-3) |
| Editar contacto | `UPDATE contacts … WHERE id = $1 AND version = $2` con `version + 1`; 0 filas → conflicto. En la misma transacción, se sustituye el correo o teléfono **principal** (borrar el identificador anterior e insertar el nuevo; vaciar el campo lo elimina). Los identificadores secundarios (que llegarán por integraciones) se muestran pero no se editan en este sprint (D-003-2) |
| Crear oportunidad | Transacción: verifica que el contacto existe; inserta en `nueva` (R-01: siempre la etapa inicial), `source = 'manual'`, `created_by`; responsable opcional (usuario activo); inserta actividad `system/created` (y `owner_changed` si se asigna en el alta) |
| Editar título | `UPDATE … WHERE id AND version` → conflicto si 0 filas |
| Mover de etapa | Solo entre `nueva`, `contactada`, `en_negociacion` (R-02); `ganada` o `perdida` → rechazo sin cambios (DC-13, AC-OPP-04 parcial). Mismo `version`; si la etapa no cambia, no se escribe nada. Actividad `stage_changed` con anterior y nueva en la misma transacción (AC-OPP-02) |
| Asignar responsable | El destino debe existir con `active = true` (si no, rechazo: AC-OPP-05); «Sin asignar» se permite. Mismo `version`. Actividad `owner_changed`. Cualquier rol puede asignar (R-16, parte del pipeline) |

- Todas las entradas se validan en el servidor (longitudes, UUID válidos, etapa en la lista blanca); los errores se devuelven por campo con mensajes accionables y sin detalles internos.
- Las páginas y acciones nuevas usan `requireUser()`; sin sesión, las páginas redirigen a `/login` y las acciones no hacen nada. No hay API JSON nueva.
- Ambos roles (`admin` y `user`) operan contactos y oportunidades igual (R-16, parte del pipeline).

### 5.4 Migración, permisos y aplicación

1. **`drizzle/0002_*.sql`** generada con `npm run db:generate` desde `src/db/schema.ts`; se añade a mano solo el disparador de inmutabilidad de `activities` (función `plpgsql` portable) en la misma migración. SQL revisado en el PR. **Solo aditiva:** no toca `users`.
2. **`docs/operations/sql/sprint-003-app-grants.sql`** (solo Supabase, no portable). Para las cuatro tablas nuevas, en una transacción:
   - **Privilegios exactos de `crm_poc_app`:** primero `revoke all` sobre las cuatro tablas y después `grant select, insert, update` en `contacts` y `opportunities`; `select, insert, delete` en `contact_identifiers` (cambiar el principal); `select, insert` en `activities`. Sin `delete` en `contacts` ni `opportunities` (R-13), sin `update`/`delete` en `activities`, y sin `truncate`, `references` ni `trigger` en ninguna.
   - `alter table … enable row level security` y, por tabla, `drop policy if exists crm_app_<tabla>` + `create policy crm_app_<tabla> … for all to crm_poc_app using (true) with check (true)`.
   - `revoke all … from anon, authenticated, service_role` **al final** (mismo patrón que A-5b, por si un disparador DDL de Supabase concede privilegios).
   - **Idempotente:** todo son `revoke`/`grant`, `enable` y `drop policy if exists` + `create policy`; ejecutarlo dos veces deja el mismo estado. No toca `public.users` (lo gestiona `supabase/local-app-role.sql` en local y A-6/A-7b en el alojado).
3. **`docs/operations/sql/sprint-003-app-grants-check.sql`** (solo lectura): un bloque `DO` que lanza `RAISE EXCEPTION` con el motivo si algo no coincide, de modo que falla el proceso que lo ejecuta (no basta con que los archivos existan). Comprueba sobre `contacts`, `contact_identifiers`, `opportunities` y `activities`:
   - con `has_table_privilege('crm_poc_app', …)`, que el rol tiene **exactamente** los privilegios previstos (los concedidos son `true` y los demás de `SELECT`, `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE`, `REFERENCES` y `TRIGGER` son `false`); en particular, `UPDATE` y `DELETE` sobre `activities` son `false`;
   - `pg_class.relrowsecurity = true` en las cuatro;
   - en `pg_policies`, cada tabla tiene exactamente una política, `crm_app_<tabla>`, con `roles = {crm_poc_app}`;
   - `has_table_privilege` es `false` para `anon`, `authenticated` y `service_role` en los siete privilegios de las cuatro tablas;
   - los disparadores de inmutabilidad de `activities` (`activities_immutable` y `activities_no_truncate`) existen y están habilitados (`pg_trigger.tgenabled <> 'D'`).
4. **Comprobación de comportamiento** `scripts/supabase-app-role-check.mjs` (solo loopback, como `supabase-local-setup.mjs`). Dentro de transacciones que terminan en `ROLLBACK`, sin dejar datos:
   - conectado **como `crm_poc_app`**: inserta y actualiza un contacto, un identificador y una oportunidad sintéticos, inserta una actividad y borra el identificador → todo funciona; `UPDATE` y `DELETE` sobre `activities` y `DELETE` sobre `contacts` y `opportunities` → `permission denied` (código `42501`);
   - como `postgres` con `SET ROLE anon` / `authenticated` / `service_role`: `SELECT` e `INSERT` sobre cada tabla nueva → `permission denied`;
   - como `postgres` (propietario): `UPDATE` y `TRUNCATE` sobre `activities` → error del disparador (la inmutabilidad no depende solo de los privilegios);
   - las escrituras permitidas de `crm_poc_app` afectan exactamente una fila (`UPDATE` de `contacts` y `opportunities`, `DELETE` de `contact_identifiers`, con `RETURNING`): una sentencia filtrada por RLS no da error, pero no cambia nada.
5. **Orden real de ejecución en local y CI** (`scripts/supabase-local-setup.mjs`, que el job `auth-e2e (docker)` ejecuta antes de levantar la app). Hoy ejecuta 1, 2, 3 y 6; el sprint añade 4 y 5 y la comprobación de comportamiento:
   1. `docs/operations/sql/poc-a5a-default-privileges.sql` (los objetos que crea `postgres` en `public` dejan de recibir privilegios para la Data API);
   2. migraciones Drizzle (`0000`–`0002`);
   3. `supabase/local-app-role.sql` (crea o configura `crm_poc_app` y la RLS existente de `users`);
   4. `docs/operations/sql/sprint-003-app-grants.sql`, **dos veces** seguidas para demostrar la idempotencia;
   5. `docs/operations/sql/sprint-003-app-grants-check.sql`, seguido de `scripts/supabase-app-role-check.mjs`;
   6. `docs/operations/sql/poc-auth-hook.sql`.

   Si el paso 5 falla, `supabase-local-setup.mjs` termina con código distinto de cero y el job `auth-e2e (docker)` falla antes de los E2E. Después, los E2E de la fase `crm` ejercen la aplicación real como `crm_poc_app` con RLS, **igual que en Supabase**. Docker Compose (PostgreSQL propio, sin roles de Supabase) solo necesita la migración.
6. **Supabase alojado:** no se aplica nada en este sprint sin autorización expresa. En la fase B, responsable del proyecto aplica, en este orden y con autorización por paso: respaldo o comprobación previa → `0002` → `sprint-003-app-grants.sql` → `sprint-003-app-grants-check.sql` → despliegue. La migración es aditiva, así que el código del Sprint 002 sigue funcionando si el despliegue se retrasa.
7. **Rollback:** hacia adelante (modelo §7). Antes de que existan datos reales, la reversión de emergencia es un `DROP` de las cuatro tablas y los tipos, documentado en la evidencia y solo con autorización.

## 6. Decisiones (aprobadas por responsable del proyecto, 2026-11-02)

Recomendaciones `R-*` asignadas a este sprint (plan maestro §5) y decisiones del plan. **Las siete se aprueban según la recomendación.** Cualquier decisión nueva de seguridad, permisos o arquitectura que exceda lo aprobado detiene la implementación y se consulta.

| ID | Tema | Decisión aprobada |
|---|---|---|
| D-003-1 | **R-01** etapas, **R-02** (parte abierta), **R-06** identidad, **R-13** sin borrado físico, **R-19** E.164 | Aprobar tal como están en la especificación §3 y §6. Para R-02 solo se implementa ahora el movimiento libre entre etapas abiertas y el rechazo de `ganada`; `perdida` y reapertura se implementan en el 004 con la misma regla |
| D-003-2 | Identificadores en la interfaz | Un correo y un teléfono **principales** editables por contacto; el modelo admite varios y la ficha muestra todos. Alternativa: lista editable de varios (+2–3 h, más interfaz y pruebas) |
| D-003-3 | Contacto sin correo ni teléfono | **Permitirlo** (un prospecto de Crisp o por teléfono puede llegar solo con nombre); la ficha avisa «Sin correo ni teléfono: no se podrá identificar en integraciones». Alternativa: exigir al menos uno |
| D-003-4 | «CRUD» sin borrado y sin vista de tabla del pipeline | Con R-13 el CRUD de este sprint es alta, consulta y edición; la salida de una oportunidad del pipeline es cerrarla como `perdida` (004). Sin «archivar» ni tabla alternativa del pipeline (la lista de contactos sí es tabla). Alternativa: `archived_at` en contactos y oportunidades (+2–3 h y reglas nuevas que la especificación no contempla) |
| D-003-5 | **R-16** (parte del pipeline) | `admin` y `user` operan contactos, oportunidades y responsables por igual; el resto de R-16 (gestión de usuarios y eventos) sigue aplazado al 012 |
| D-003-6 | Responsables elegibles | Usuarios con `active = true` en `public.users`, mostrados por `name` o, si no hay, por correo. Incluye filas de la allowlist que aún no completaron el registro (DC-17 las carga justo antes); alternativa: exigir también `auth_user_id` no nulo |
| D-003-7 | Inmutabilidad de `activities` | Disparador portable que rechaza `UPDATE`/`DELETE`, además de no conceder esos privilegios a `crm_poc_app` en Supabase. Adelanta la parte de base de datos de R-12 (que se decide en el 004); alternativa: solo los privilegios de Supabase |

## 7. Tareas

Pasos de 20–60 min, con un checkpoint en este documento al terminar cada uno. **Auto** = sin intervención; **Revisión** = requiere a responsable del proyecto.

| # | Tarea | Depende de | Tiempo | Modo |
|---|---|---|---|---|
| 0 | **Checkpoint 0:** aprobación del plan, de D-003-1…7 y de los esquemas del §3 (**hecho**, 2026-11-02) | — | — | Revisión |
| 1 | Esquema Drizzle (§5.1), `npm run db:generate`, disparador en la migración, `db:check`; aplicar en PostgreSQL efímero desde cero y desde `0001` | 0 | 45–60 min | Auto |
| 2 | `sprint-003-app-grants.sql` (idempotente), `sprint-003-app-grants-check.sql` y `supabase-app-role-check.mjs`; integrarlos en `supabase-local-setup.mjs` en el orden del §5.4; actualizar `test/db.ts` (`truncate … cascade` de las tablas nuevas) | 1 | 45–60 min | Auto |
| 3 | `src/crm/normalize.ts` y validaciones de formularios con pruebas unitarias (§8.1) | 0 | 30–45 min | Auto |
| 4 | Dominio de contactos: crear, editar (version), consultar, buscar y paginar; conflicto de identificador con el contacto dueño; integración (§8.2) | 1, 3 | 60 min | Auto |
| 5 | Dominio de oportunidades: crear, editar título, mover etapa, asignar responsable, actividades en la misma transacción, consultas del Kanban y del historial; integración (§8.2) | 4 | 60 min | Auto |
| 6 | Componentes `SelectField`, `StatusBadge`, `DataTable`, `Pagination`, `FilterBar`; navegación con Pipeline y Contactos; ajuste de Inicio (§2) | 0 | 45–60 min | Auto |
| 7 | Pantallas de contactos: lista con búsqueda, alta, ficha y edición, con Server Actions y estados de error y conflicto | 4, 6 | 60 min | Auto |
| 8 | **Checkpoint visual 1:** capturas de lista, alta con error de duplicado y ficha a 1440, 1024 y 375 px | 7 | 20 min | Revisión |
| 9 | Pipeline: `OpportunityCard`, columnas, filtro por responsable, selector de etapa, primeras 50 por columna con totales, apilado en móvil | 5, 6 | 60 min | Auto |
| 9b | «Cargar más» por columna: cursor keyset, `loadMoreOpportunities`, `LoadMoreColumn`, índices compuestos y pruebas de integración de paginación (§3.2.1, §8.2) | 9 | 45–60 min | Auto |
| 10 | Alta y detalle de oportunidad: formulario, `ActivityTimeline`, asignación, edición del título, conflicto | 5, 6 | 60 min | Auto |
| 11 | **Checkpoint visual 2:** capturas del pipeline (expandido, compacto, 1024 y 375 px), detalle con historial y aviso de conflicto | 9, 10 | 20 min | Revisión |
| 12 | E2E sin sesión (job `app`): las rutas nuevas redirigen a `/login` y no filtran marcado | 7, 10 | 20–30 min | Auto |
| 13 | E2E con sesión: fase `crm` en `auth-e2e.sh` con `e2e/crm.spec.ts` (§8.3); actualizar la aserción de navegación de `shell.spec.ts` | 9, 10 | 60 min | Auto |
| 14 | `compose-smoke.sh`: comprobar que `0002` se aplica en PostgreSQL de Compose y que las tablas persisten tras recrear el contenedor | 1 | 20–30 min | Auto |
| 15 | Documentación: `modelo-datos.md` (§5.1), design-system §10 y componentes, `sprint-003-evidence.md`, runbook de la fase B (§10), README | 13, 14 | 30–45 min | Auto |
| 16 | **Checkpoint 3:** verificación completa (§8.4), búsqueda de secretos y datos personales en el diff, PR. Sin merge ni despliegue | 15 | 30–45 min | Revisión |

```
0 ─┬─► 1 ─► 2
   │    └──────► 4 ─► 5 ─┬─► 9 ──┐
   ├─► 3 ───────►┘       └─► 10 ─┼─► 11 ─► 12 ─► 13 ─┐
   └─► 6 ─► 7 ─► 8 ──────────────┘                   ├─► 15 ─► 16
        9 ─► 9b ─► 11 (Cargar más antes del checkpoint visual 2)
        1 ─► 14 ─────────────────────────────────────┘
```

## 8. Pruebas

Datos solo sintéticos: nombres `[syn] …`, correos `@example.test`, teléfonos `+52 55 0000 xxxx` generados por la prueba con el `E2E_RUN_ID`. Integración en PostgreSQL efímero (`TEST_DATABASE_URL`); E2E en el Supabase local de la CLI. Ninguna prueba toca el proyecto alojado.

### 8.1 Unitarias (Vitest, `npm test`)

| Caso | Criterio |
|---|---|
| `Ana@Example.com ` y `ana@example.com` normalizan igual; correos inválidos rechazados | AC-CON-01 |
| Teléfonos aceptados (tabla de casos de `normalizePhone`, §5.2.1) | R-19 |
| Teléfonos rechazados (tabla de casos de `normalizePhone`, §5.2.1) | R-19 |
| Validación de título, nombre y empresa (vacío, solo espacios, >200) | §5.1 |
| Lista blanca de etapas: `ganada` y `perdida` no son destinos válidos para un usuario | AC-OPP-04 (parcial) |
| Formateo de fechas en `America/Mexico_City` | R-04 (presentación) |

### 8.2 Integración (Vitest + PostgreSQL real, `npm run test:integration`)

| Caso | Criterio |
|---|---|
| La migración aplica desde cero y sobre `0001` con datos de `users`; `db:check` sin diferencias | Modelo §7 |
| Crear contacto con correo y teléfono persiste los valores normalizados | AC-CON-01 |
| Un segundo contacto con el mismo correo (con otra capitalización) se rechaza, devuelve el ID del dueño y no crea nada | R-06 |
| Dos altas **concurrentes** con el mismo correo nuevo: una se crea y la otra recibe el conflicto (sin error 500) | R-06 (base de AC-CON-02) |
| Dos contactos con el mismo nombre y sin identificadores comunes quedan separados | AC-CON-04 |
| Restricciones de la base: teléfono no E.164, segundo principal del mismo tipo y título vacío se rechazan aunque se salte la validación | Integridad |
| **CHECK de correo (§5.1.1)**, con `INSERT` directo en SQL que omite la aplicación: se acepta `ana.ruiz+crm@example.test`; se rechazan (`23514`) `a@b@example.test` (varios `@`), `ana ruiz@example.test` y `ana@example .test` (espacio interior), `" ana@example.test"` y `"ana@example.test "` (espacios en los extremos), `Ana@Example.test` (mayúsculas), `@example.test` y `ana@` (sin parte local o dominio), y un correo de 255 caracteres; uno de exactamente 254 se acepta | Integridad |
| Crear oportunidad: etapa `nueva` y una actividad `created`; con responsable, además `owner_changed` | AC-OPP-02 |
| Mover entre etapas abiertas crea una actividad con `from`/`to`; mover a la misma etapa no escribe nada | AC-OPP-02 |
| Mover a `ganada` o `perdida` se rechaza y no cambia nada | AC-OPP-04 (parcial) |
| Asignar a un usuario activo registra la actividad; a uno inactivo o inexistente se rechaza | AC-OPP-05 |
| Dos ediciones con la misma `version` (secuenciales y con `Promise.all`): una gana, la otra recibe conflicto y no escribe actividad | AC-OPP-06 |
| Conflicto de `version` también en contactos | §5.3 |
| `UPDATE`, `DELETE` o `TRUNCATE` sobre `activities` falla (disparador); `DELETE` de un contacto con oportunidades falla (`RESTRICT`) | R-12, R-13 |
| Consulta del Kanban: filtro por responsable («todos», «yo», «sin asignar», un usuario), primeras 50 por columna y totales | §3.2 |
| **Keyset sin duplicados ni omisiones:** 123 oportunidades sintéticas en una etapa; recorrer con el cursor (50 + 50 + 23) devuelve exactamente los 123 `id`, sin repetidos, en el mismo orden que un `ORDER BY updated_at DESC, id DESC` completo; la última respuesta indica «no hay más» | §3.2.1 |
| **Empates:** 60 filas con el **mismo** `updated_at` → el desempate por `id DESC` corta la página en 50 y la siguiente devuelve las 10 restantes, sin repetir ni saltar | §3.2.1 |
| **Precisión:** filas con `updated_at` que difieren solo en microsegundos dentro del mismo milisegundo, situadas en el borde de la página → ninguna se pierde ni se repite (el cursor conserva los microsegundos) | §3.2.1 |
| **Filtro conservado:** con «yo» y con «sin asignar», todas las páginas contienen solo oportunidades de ese filtro y su total coincide con el `count` | §3.2.1 |
| **Columnas independientes:** el cursor de una etapa nunca devuelve tarjetas de otra; paginar «Nueva» no altera «Contactada» | §3.2.1 |
| **Movimiento durante la paginación:** tras cargar la primera página, mover una tarjeta de la página 2 de «Nueva» a «Contactada» → la página 2 de «Nueva» ya no la incluye, aparece la primera de «Contactada» y los totales de ambas cambian en ±1 | §3.2.1 |
| **Cursor inválido o manipulado** (base64 corrupto, fecha mal formada, UUID inválido, etapa `ganada`) → rechazo sin consulta ni error 500 | §3.2.1 |
| `metadata` de las actividades no contiene correos, teléfonos ni nombres | Privacidad |

### 8.3 E2E (Playwright)

| Fase | Casos |
|---|---|
| Job `app` (sin sesión) | `/app/pipeline`, `/app/contactos`, `/app/contactos/nuevo`, `/app/oportunidades/<uuid>` → redirección a `/login`, sin marcado del shell ni datos |
| `auth-e2e (docker)`, fase `crm` (nueva, antes de `shell` porque el logout de `shell` revoca la sesión) | Con la app en Docker, Supabase local y el rol `crm_poc_app` con RLS: crear contacto → error por correo duplicado con enlace al existente → crear oportunidad desde la ficha → aparece en «Nueva» → mover a «Contactada» → asignar responsable → editar el título → el historial muestra las tres actividades → cerrar sesión y volver a entrar: todo persiste (AC-OPP-01) → conflicto con dos contextos de navegador sobre la misma oportunidad (AC-OPP-06) → filtro «Mis oportunidades» → **«Cargar más»:** 52 oportunidades sintéticas `[syn]` insertadas por SQL en el Supabase local (`E2E_ADMIN_DB_URL`) en «Nueva» → la columna muestra «Mostrando 50 de 52» → «Cargar más» → «Mostrando 52 de 52», 52 `data-opportunity-id` distintos, el botón desaparece y «Contactada» no cambia → mover una tarjeta cargada en la segunda página → aparece la primera de «Contactada» con el filtro conservado → lo mismo a 375 px con columnas apiladas → axe sin infracciones en lista, formulario, ficha, pipeline y detalle → sin desplazamiento horizontal a 1440, 1024 y 375 px → capturas |
| Fase `shell` | Sin cambios salvo la aserción de navegación: enlaces exactos «Inicio», «Pipeline», «Contactos» |
| Autenticación | Los 18 + 1 casos de `auth-supabase.spec.ts` **sin modificar** |

### 8.4 Comandos de verificación

```sh
npm ci && npm run lint && npm run typecheck && npm test && npm run test:integration \
  && npm run db:check && npm run build && npm run test:e2e
./scripts/compose-smoke.sh
./scripts/pooler-smoke.sh
./scripts/auth-e2e.sh docker
```

CI: jobs `app`, `compose-smoke`, `auth-e2e (docker)` y `hygiene` en verde en el PR.

## 9. Criterios de aceptación del sprint

| ID | Criterio | Verificación |
|---|---|---|
| S003-AC-01 | Alta, consulta y edición de contactos con correo y teléfono normalizados; un identificador ya existente se rechaza con enlace al contacto dueño, sin fusionar ni reasignar | U, I, E |
| S003-AC-02 | Alta, consulta y edición del título de oportunidades; toda oportunidad nueva empieza en `nueva` | I, E |
| S003-AC-03 | El pipeline muestra las tres etapas abiertas con «Mostrando N de T» por columna y filtro por responsable; «Cargar más» recorre cada columna por cursor sin duplicados ni omisiones; mover de etapa persiste, coloca la tarjeta la primera de su nueva columna y genera una actividad con la etapa anterior y la nueva | I, E (AC-OPP-02) |
| S003-AC-04 | Ningún usuario puede llevar una oportunidad a `ganada` ni a `perdida` en este sprint | U, I |
| S003-AC-05 | Asignar o reasignar a un usuario activo, o dejar «Sin asignar», queda registrado; un usuario inactivo se rechaza | I (AC-OPP-05) |
| S003-AC-06 | Dos ediciones simultáneas de la misma oportunidad o contacto: la segunda recibe un conflicto visible y no sobrescribe | I, E (AC-OPP-06) |
| S003-AC-07 | Los datos persisten tras cerrar sesión, volver a entrar y reiniciar el contenedor | E, smoke (AC-OPP-01) |
| S003-AC-08 | Las restricciones de PostgreSQL (unicidad de identificadores, formato, longitudes, FK `RESTRICT`, actividades inmutables) rechazan datos inválidos aunque se omita la validación de la aplicación | I |
| S003-AC-09 | Sin sesión, todas las rutas nuevas redirigen a `/login`; las acciones exigen `requireUser()`; los 18 + 1 E2E de autenticación pasan sin modificarse | E |
| S003-AC-10 | En Supabase local, el script de permisos es idempotente (se aplica dos veces); `crm_poc_app` tiene exactamente los privilegios previstos sobre las cuatro tablas y no puede actualizar ni borrar `activities`; RLS está habilitada con una política por tabla solo para `crm_poc_app`; `anon`, `authenticated` y `service_role` no tienen ningún privilegio; y la aplicación funciona con ese rol | `sprint-003-app-grants-check.sql` + `supabase-app-role-check.mjs` + E2E en `auth-e2e (docker)` |
| S003-AC-11 | Interfaz con los tokens y componentes del Sprint 002; estados con texto o icono; axe sin infracciones; sin desplazamiento horizontal a 1440, 1024 y 375 px; navegación «Inicio · Pipeline · Contactos» | E + checklist design-system §9 + checkpoints visuales |
| S003-AC-12 | Lint, typecheck, unitarias, integración, `db:check`, build, E2E, `compose-smoke`, `pooler-smoke` y `auth-e2e (docker)` pasan en CI | Run de CI enlazado |
| S003-AC-13 | Sin secretos ni datos personales en el diff, en fixtures ni en `metadata`; sin cambios en `src/auth`, `src/proxy.ts` ni configuración externa | Diff + búsqueda de patrones |
| S003-AC-14 (B) | Tras la migración, los permisos y el despliegue autorizados, responsable del proyecto crea un contacto y una oportunidad en la URL de Render, la mueve y la asigna, y la ve tras volver a entrar | Evidencia en la URL |
| S003-AC-15 (B, D7) | responsable del producto hace lo mismo con su cuenta (con los seguimientos del 004 completa D7) | Depende de P-01, P-11 y P-17 |

## 10. Fase B — Ejecutar (responsable del proyecto, con autorización individual, tras el merge)

**Completada el 2026-11-02** con autorización de responsable del proyecto; detalle en [evidencias, «Fase B»](../../testing/sprint-003-evidence.md#fase-b--publicación-2026-11-02).

1. Comprobación de solo lectura del estado de Supabase alojado (migraciones aplicadas, rol `crm_poc_app`, privilegios por defecto A-5a).
2. Aplicar `0002` (autorización explícita de la migración).
3. Aplicar `sprint-003-app-grants.sql` y su comprobación (autorización explícita).
4. Despliegue manual en Render del SHA de `main` ([runbook](../../operations/render-evaluacion.md)).
5. El agente comprueba los GET públicos y que las rutas nuevas redirigen sin sesión; responsable del proyecto hace el recorrido de S003-AC-14 con datos sintéticos marcados `[syn]` (no datos de clientes).

## 11. Riesgos

| Riesgo | Impacto | Mitigación |
|---|---|---|
| **Las tablas nuevas sin permisos o RLS en Supabase**: la app como `crm_poc_app` falla en Render, o la Data API las expone | Caída en evaluación o exposición de datos | Script de permisos versionado y probado en CI con el mismo rol (`auth-e2e`); orden migración → permisos → despliegue; comprobación posterior |
| **D7 (2026-11-10) depende de 003 y 004**: el 003 es L y la supervisión incluye dos checkpoints visuales y la fase B | Hito en riesgo | Sin funciones extra (D-003-2…4); checkpoints visuales agrupables si responsable del proyecto lo prefiere; si el 003 no cierra antes del 2026-11-05, comunicar a responsable del producto con datos (PRD-OPE-005) |
| **D3 y D7 con la cuenta de responsable del producto** siguen dependiendo de P-01 (etapa 2), P-11 y P-17; Render confirmó el despliegue LIVE de `0bab896` (Sprint 002), pero la validación visual manual en la URL sigue pendiente | responsable del producto no puede comprobar el hito | Resolverlos antes de la fase B del 003; completar y registrar la validación manual del 002 |
| Normalización de teléfonos simplificada (sin `libphonenumber`) | Números extranjeros válidos mal clasificados | Solo E.164 genérico con `+`; caso límite documentado; se revisa si llega un caso real |
| Conflicto de identificador revela que un correo ya existe | Enumeración interna | Aceptable: solo usuarios autenticados del equipo; sin API pública |
| Carga del Kanban con muchas oportunidades | Lentitud o tarjetas inaccesibles | 50 por columna con «Cargar más» por cursor e índices compuestos (§3.2.1); volumen del MVP bajo |
| Arranque en frío de Render y Server Actions tras inactividad | Primera acción lenta | Limitación conocida del plan Free; abrir la URL antes de una revisión |
| Ampliar la fase `auth-e2e` alarga el job de CI (hoy ~3,4 min solo la renovación del token) | CI más lenta | Fase `crm` acotada a un recorrido; el timeout del job es de 30 min |

## 12. Evidencia necesaria

`docs/testing/sprint-003-evidence.md` con: PR y SHA; runs de CI; SQL de `0002` y del script de permisos revisados; salida resumida de integración, `auth-e2e.sh docker`, `compose-smoke` y `pooler-smoke`; informe de axe; capturas sintéticas (lista, ficha, formulario con error, pipeline expandido, compacto, 1024 y 375 px, detalle con historial, conflicto); checklist de design-system §9. Tras B: comprobación SQL de solo lectura, SHA desplegado y recorrido de S003-AC-14.

## 13. Estimación

| Dimensión | Estimación |
|---|---|
| Agente | ~12–15 h en incrementos (tamaño **L**), la mayor parte autónoma; incluye «Cargar más» y las comprobaciones de permisos añadidas en la revisión |
| Supervisión (responsable del proyecto) | ~3–4 h: aprobación del plan (30–45 min), dos checkpoints visuales (2 × 20–30 min), revisión del PR y del SQL (45–60 min), fase B con migración, permisos y despliegue (45–60 min) |
| Calendario | ~1.5–2 días efectivos con 2.5–3 h/día de supervisión. Supera el «1–1.5 días» del plan maestro por el script de permisos de Supabase y la fase E2E con el rol de mínimo privilegio, que el plan maestro no contemplaba |

Estimaciones orientativas, no garantías. Si se aprueba hoy (2026-11-02), el 003 podría cerrarse hacia el 2026-11-04/05 y dejar ~3 días hábiles al 004 antes del D7.

## 14. Autorizaciones posteriores requeridas

1. ~~Aprobación de este plan, de D-003-1…7 y de los esquemas del §3.~~ **Concedida el 2026-11-02.** `/implement-sprint 003` se ejecuta cuando este plan esté integrado en `main`.
2. Merge del PR de implementación.
3. Migración `0002` y script de permisos en Supabase alojado (cada uno por separado).
4. Despliegue manual en Render.
5. Para que responsable del producto lo pruebe con su cuenta: P-01 (etapa 2), P-11 y P-17.

## 15. Checkpoints

| Fecha | Paso | Estado | Notas |
|---|---|---|---|
| 2026-11-02 | Plan | Propuesto | Base `main` @ `0bab896`; Sprint 002 fusionado (pull request); pull request |
| 2026-11-02 | Aprobación | Aprobado | responsable del proyecto aprueba alcance, D-003-1…7, esquemas del §3, arquitectura de datos y pruebas, y pide tres ajustes: normalización telefónica sin ambigüedades (§5.2, §5.2.1), «Cargar más» por columna con keyset (§3.2.1) y orden y verificación real de permisos de Supabase (§5.4). Incorporados en el pull request |
| 2026-11-02 | Tareas 1–5 | Hecho | Rama `feature/003-contactos-oportunidades`. Migración `0002_business_tables` (con el disparador de `activities`); `sprint-003-app-grants.sql`, `-check.sql` y `scripts/supabase-app-role-check.mjs` en `supabase-local-setup.mjs` (orden §5.4), probados también con roles emulados (positivos y negativos); `src/crm/` (normalización, reglas, contactos, oportunidades, Kanban keyset). Unitarias 43/43 y de integración 70/70 en PostgreSQL 17 efímero. Siguiente: componentes y pantallas (6–7) |
| 2026-11-02 | Tareas 6–14 | Hecho | Navegación, contactos, oportunidades, pipeline con «Cargar más», E2E `crm` (6/6) y `compose-smoke` con `0002`. Checkpoints visuales 1 y 2 entregados juntos en el PR con capturas a 1440/1024/375 (como en el Sprint 002). Corregido un desbordamiento a 1024 px en el pipeline. Detalle en [evidencias](../../testing/sprint-003-evidence.md) |
| 2026-11-02 | Tareas 15–16 | Hecho | Documentación (`modelo-datos` §3.1, design-system §10, evidencias); verificación completa y PR. Sin merge, migraciones en Supabase alojado ni despliegue |
| 2026-11-02 | Revisión pull request | Hecho | Observaciones de responsable del proyecto: cursor con fechas imposibles rechazado sin consultar; E2E de edición de contacto y conflicto en dos pestañas (`crm` 8/8); filas afectadas en `supabase-app-role-check.mjs`; disparador `BEFORE TRUNCATE` en `activities` (en `0002`, que no se ha aplicado fuera de entornos locales). Detalle en [evidencias](../../testing/sprint-003-evidence.md#revisión-de-responsable-del-proyecto-pull-request) |
| 2026-11-02 | Merge y fase B | Hecho | pull request fusionado (`c11df8e`, CI de `main` 4/4). Respaldo `pg_dump` validado; `0002` aplicada en Supabase `supabase-project-placeholder` (3 migraciones, hash `1c58238ac6e2`); permisos y RLS comprobados (`sprint-003 grants: OK`); despliegue manual `SERVICE_OR_DEPLOYMENT_ID_REDACTED` de `c11df8e` en Render, live; GET públicos: `/api/health` 200, `/api/health/db` 200, `/login` 200, `/app/contactos` y `/app/pipeline` 307 → `/login`. S003-AC-14 hecho por responsable del proyecto y comprobado en PostgreSQL. S003-AC-15 pendiente (Sprint 004, P-01, P-11, P-17). Detalle en [evidencias](../../testing/sprint-003-evidence.md#fase-b--publicación-2026-11-02) |
