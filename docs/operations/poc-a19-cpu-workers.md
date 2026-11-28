# A-19 — CPU del Worker: Free frente a Paid (dictamen técnico)

> **HISTÓRICO.** Entorno vigente: [Render Free + Supabase](render-evaluacion.md).

Fecha: 2026-10-31. Worker `mini-crm`, versión `[identificador de infraestructura omitido]` (código de `2bed45b`; sin cambios de código hasta `688201a`). Solo lecturas: `wrangler tail` (sesión OAuth existente, sin token de API), peticiones GET públicas y de salud, `wrangler check startup` en local. Sin despliegues, sin cambios de plan ni de facturación, sin escrituras en Supabase.

> **Decisión (responsable del proyecto, 2026-10-31):** presupuesto de infraestructura de 0 MXN; **Workers Paid descartado**, sin activar facturación. Con ello, Workers Free es **NO-GO** para la arquitectura actual; las alternativas están en [investigacion-hosting-gratuito.md](investigacion-hosting-gratuito.md). El análisis de Paid se conserva como referencia.

Etiquetas: **[V]** verificado (documentación oficial o medición), **[I]** inferencia, **[S]** supuesto.

## 1. Límites oficiales vigentes

Fuentes: [Limits](https://developers.cloudflare.com/workers/platform/limits/) y [Pricing](https://developers.cloudflare.com/workers/platform/pricing/) (consultadas el 2026-10-31).

| Límite | Free | Paid (Standard) |
|---|---|---|
| CPU por petición HTTP | 10 ms, no configurable [V] | 30 s por defecto, hasta 5 min con `limits.cpu_ms` [V] |
| Tolerancia | Cada isolate tiene «built-in flexibility» si se supera el límite «infrequently»; si se supera «consistently», la ejecución se termina [V] | Ídem, sobre el límite configurado [V] |
| Error al exceder | 1102 «Worker exceeded resources limits»; `outcome = exceededCpu` en Tail/Logpush [V]; `status = exceededResources` en analítica GraphQL, que agrupa también el 1027 (límite diario) ([metrics](https://developers.cloudflare.com/workers/observability/metrics-and-analytics/)) | Ídem |
| Arranque (ámbito global) | 1 s, error 10021; independiente del límite por petición [V] | Ídem |
| Memoria por isolate | 128 MB [V] | 128 MB [V] |
| Tamaño del bundle | 64 MiB sin comprimir; sin límite comprimido [V] | Ídem |
| Subpeticiones por invocación | 50 [V] | 10 000 [V] |
| Peticiones | 100 000/día (error 1027) [V] | 10 M/mes incluidas, +0,30 USD por millón [V] |
| CPU facturable | — | 30 M ms/mes incluidos, +0,02 USD por millón de ms [V] |
| Duración (tiempo de pared) | Sin cargo [V] | Sin cargo ni límite [V] |
| Hyperdrive | Incluido; 100 000 consultas/día [V] | Incluido; consultas ilimitadas [V] |
| Workers Logs (hasta el 30-11-2026) | 200 000 eventos/día, 3 días [V] | 20 M eventos/mes, +0,60 USD por millón, 7 días [V] |
| Logs desde el 1-12-2026 ([Observability pricing](https://developers.cloudflare.com/observability/pricing/)) | 0,5 GB/día de ingesta, 7 días; la ingesta se detiene al límite [V] | 50 GB de ingesta y 12 GB-mes de almacenamiento incluidos; +0,25 USD/GB y +0,10 USD/GB-mes [V] |
| Mínimo mensual | 0 | 5 USD por cuenta [V] (impuestos no incluidos [I]) |

## 2. `cpuTime`, `wallTime` y `exceededResources`

- `cpuTime`: tiempo en que la CPU ejecuta código del Worker; **excluye** la espera de red (Hyperdrive, Supabase Auth) [V]. Es lo que se compara con el límite y lo que se factura en Paid.
- `wallTime`: tiempo total de la invocación, incluida la espera de E/S. No se limita ni se factura [V]. En las mediciones `cpuTime ≤ wallTime` siempre; la diferencia grande solo aparece en `/api/health/db` (p. ej. 109/258 ms: espera a PostgreSQL) [V].
- Ambos en milisegundos [I: el changelog solo ilustra `wallTime` en ms; la coherencia `cpu ≤ wall` y los órdenes de magnitud lo confirman].
- `outcome` (Tail): `ok` o `exceededCpu`/`exceededMemory`. `status` (GraphQL, `cf-cpu-report.sh`): `exceededResources` agrupa CPU, memoria, arranque y el límite diario de Free.

## 3. Mediciones

| Muestra | Ventana UTC | Tráfico | Eventos | `outcome` | `cpuTime` (ms) |
|---|---|---|---|---|---|
| T1 | 23:17:45–23:18:07 | `poc-verify-real.sh` ×4: 9 rutas distintas, conexiones nuevas, tras un periodo sin tráfico | 36 de 36 | 36 `ok` | media 97; mediana 27; p95 364; máx 562; 91 % > 10 |
| T2 | 23:28:33–23:28:55 | 25 GET seguidos por ruta en una sola conexión (`/login`, `/api/health`, `/signup`, `/set-password`, `/app`, `/api/health/db`) | 46 de 150 (Tail muestrea con volumen) | 46 `ok` | media 10; mediana 9; p95 18; máx 44; 41 % > 10 |

T2 por ruta (isolate caliente): `/login` 9–18 (mediana 13); `/signup` 8–18 (13); `/app` sin sesión 9–11; `/api/health` 3–9 (4); `/api/health/db` 4–9 tras un primer 44.

Arranque, en local (`wrangler check startup`, mismo bundle de 8,5 MiB / 1,8 MiB gzip): 44,8 ms de CPU activa en el ámbito global [V, local; la CPU de Cloudflare difiere].

En total: 82 eventos, 0 excepciones, 0 «Cannot perform I/O on behalf of a different request», 0 interrumpidos.

## 4. Diagnóstico

1. **Por qué 562 ms sin interrupción.** El límite de Free no se aplica petición a petición de forma estricta: Cloudflare tolera excesos «infrecuentes» por isolate [V]. Con el poco tráfico de la prueba, los excesos no fueron lo bastante sostenidos como para que terminara alguna invocación [I]. No es una garantía: la documentación prevé terminar las ejecuciones cuando el exceso es constante [V].
2. **Arranque en frío / carga de módulos (picos de 150–562 ms).** Los picos aparecen en la primera petición de cada ruta en un isolate (T1: conexiones nuevas y repartidas tras inactividad) y desaparecen con el isolate caliente (T2). No se deben al ámbito global (≈ 45 ms en local, y se mide aparte con el límite de 1 s), sino a la carga perezosa del código de cada ruta de Next/OpenNext durante la primera petición, que sí cuenta en `cpuTime` [I: patrón por ruta medido; mecanismo de carga no perfilado en Cloudflare].
3. **Ejecución recurrente.** En caliente, el renderizado de páginas (`/login`, `/signup`) cuesta 9–18 ms, **por encima de 10 ms de forma habitual**; las rutas de API (`/api/health`, `/api/health/db`) quedan en 3–9 ms [V]. Es decir, aun sin arranques en frío, Free se superaría de forma constante en las páginas.
4. **Carga prevista.** Con 5 usuarios internos el tráfico es bajo y los isolates se enfrían a menudo, de modo que la proporción de primeras cargas (las más caras) será alta [I]. El escenario realista se parece más a T1 que a T2.

**Conclusión sobre Free:** NO-GO. El 63 % de las 82 muestras supera 10 ms, y las páginas lo superan incluso en caliente. Que no se haya observado ningún 1102 no basta para garantizar el servicio.

## 5. Free frente a Paid para la carga del Mini CRM

La especificación no fija volúmenes; los escenarios son **supuestos [S]** de orden de magnitud. CPU media: 50 ms (media de las 82 muestras) y 100 ms (próxima a T1, con predominio de primeras cargas).

| Escenario [S] | Peticiones/mes | CPU/mes (50 ms / 100 ms) | Free | Paid: costo mensual estimado |
|---|---|---|---|---|
| Evaluación: 5 usuarios × ~200 peticiones/día + ~100 eventos/día (Crisp, alta, compra) | ~33 000 | 1,7 M / 3,3 M ms | Peticiones OK; **CPU no** | **5,00 USD** (dentro de lo incluido) |
| MVP con más uso: ~20 000 peticiones/día | ~600 000 | 30 M / 60 M ms | Peticiones OK; **CPU no** | 5,00 / **5,60 USD** (30 M ms de excedente × 0,02) |
| Techo de Free: 100 000 peticiones/día | ~3 M | 150 M / 300 M ms | Al límite diario; **CPU no** | **7,40 / 10,40 USD** |

Hyperdrive no añade costo en ningún escenario (Paid: consultas ilimitadas). Logs: con este volumen, muy por debajo de lo incluido antes y después del 1-12-2026 [I]. Sin cargo por duración. Impuestos aparte [I].

## 6. Dictamen

- **¿Resuelve Paid el problema sin cambios de código?** Sí, en lo que respecta a la CPU [I, a partir de límites oficiales y mediciones]: el máximo medido (562 ms) es menos del 2 % del límite por defecto de Paid (30 s), sin tocar `limits.cpu_ms`, y el resto de límites relevantes (arranque 1 s, memoria 128 MB, bundle 64 MiB) son iguales en ambos planes y se cumplen con amplio margen. El cambio de plan es de cuenta; que no exija redesplegar está **por confirmar** al activarlo [I].
- **Límites que aplicarían:** 30 s de CPU por petición (configurable hasta 5 min); 10 M peticiones y 30 M ms de CPU al mes incluidos; arranque 1 s; 128 MB; Hyperdrive ilimitado.
- **Costo esperado:** **5 USD/mes** (mínimo de la cuenta) para la evaluación y el MVP previstos; hasta unos 5,60 USD con unas 20 000 peticiones/día y una CPU media pesimista; impuestos aparte.
- **Lo que Paid no resuelve:** la latencia de la primera carga (150–560 ms de CPU, más la espera de red) sigue igual; es un asunto de rendimiento, no de límite, y su optimización queda fuera de la PoC por decisión de responsable del proyecto.

## 7. Pendiente (no se ejecuta por decisión del 2026-10-31)

- **A-19 (responsable del proyecto, token propio):** `scripts/cf-cpu-report.sh 2026-10-30T00:00:00Z 2026-11-01T00:00:00Z` → P50/P99 agregados y `exceededResources`, incluidos los flujos con sesión de A-16. Confirmar en el panel el plan actual de la cuenta.
- **A-20:** con lo disponible (Tail en vivo), 82 eventos sin excepciones ni errores de E/S entre peticiones. Falta revisar los logs históricos con sesión (panel *Workers Logs*, búsqueda «Cannot perform I/O» y errores 1102), o repetir login → `/app` → logout mientras Claude mantiene `wrangler tail` abierto.
- Limitaciones: una sola ubicación (DFW), muestra pequeña, Tail muestreado en T2, sin rutas con sesión ni con POST.
