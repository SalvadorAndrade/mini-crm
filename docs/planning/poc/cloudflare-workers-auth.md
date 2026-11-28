# PoC histórica: alternativa de despliegue con Cloudflare Workers

## Resumen

La evaluación exploró Cloudflare Workers con OpenNext y Hyperdrive para ejecutar la aplicación Next.js junto a PostgreSQL. El registro histórico conserva las comprobaciones locales de compatibilidad, las decisiones de seguridad y la comparación con el camino Docker/Render. Se omitieron IDs de cuentas, nombres de recursos, dominios, correos y referencias de commits.

## Resultados técnicos registrados

- Una versión inicial del adaptador OpenNext presentó incompatibilidad con la versión de Next.js usada por el proyecto. Una actualización menor corrigió el problema y permitió ejecutar localmente las rutas de salud con workerd y una base PostgreSQL local.
- Las pruebas históricas registraron respuestas saludables cuando la base estaba disponible y una respuesta de servicio no disponible cuando se detenía.
- Se revisaron autorización por recurso, sesiones, expiración y renovación, cookies seguras, límites de tamaño y reglas de acceso.
- El bundle del Worker quedó por debajo del límite comprimido de la opción gratuita en la medición registrada.
- Se prefirió una configuración operable localmente con Docker y un proveedor de PostgreSQL administrado; Workers Free quedó como alternativa evaluada, no como dependencia de la arquitectura actual.

## Decisión de arquitectura

El proyecto conserva el despliegue portable con Docker y PostgreSQL. La aplicación separa identidad autenticada de autorización por rol, y mantiene la lógica de negocio independiente de las APIs de un proveedor de edge. Los detalles de la decisión vigente están en [ADR-001: portabilidad de despliegue](../../architecture/adr-001-deployment-portability.md) y [ADR-002: stack de aplicación](../../architecture/adr-002-application-stack.md).

## Alcance de la evidencia

Estos resultados provienen de notas de la evaluación del proyecto de origen. No se repitieron durante la preparación de la copia de portafolio y no implican que haya un Worker activo. Los procedimientos con cuentas y servicios externos se reemplazaron por referencias a guías técnicas generalizadas:

- [PoC local de Cloudflare Workers](../../operations/poc-cloudflare-workers.md)
- [Investigación de hosting](../../operations/investigacion-hosting-evaluacion.md)
- [Notas de Supabase](../../operations/poc-a4-supabase.md)

No contiene tokens, URLs privadas ni identificadores de proveedores.
