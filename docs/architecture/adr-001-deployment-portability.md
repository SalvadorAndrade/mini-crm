# ADR-001 — Hosting de evaluación y portabilidad

**Estado:** decisión de planificación aprobada por responsable del proyecto; diseño técnico detallado pendiente.
**Fecha:** 2026-10-23

## Contexto
El Mini CRM debe disponer de una URL evaluable para responsable del producto, con un presupuesto operativo mínimo, sin quedar cautivo de una plataforma. El requisito de despliegue en cualquier servidor se interpreta como capacidad de despliegue en un servidor compatible que cumpla prerrequisitos documentados; no significa compatibilidad universal con cualquier sistema operativo.

## Decisión
- **Entorno de evaluación:** frontend/aplicación en Vercel y servicios de datos en Supabase, inicialmente en niveles gratuitos, sujetos a elegibilidad y términos de uso.
  - **Actualización 2026-11-01:** Vercel Hobby se descartó (uso no comercial) y Cloudflare Workers Free fue NO-GO (CPU). La aplicación se evalúa en **Render Free con la imagen Docker** y Supabase ([runbook](../operations/render-evaluacion.md)); el resto de la decisión no cambia.
- **Base de datos:** preferir PostgreSQL y migraciones versionadas, sin depender de funcionalidades no portables sin alternativa documentada.
- **Despliegue alternativo:** entregar `compose.yaml` (Docker Compose), Dockerfile(s) necesarios, `.env.example`, migraciones, instrucciones de inicialización, backups/restauración y procedimiento de arranque y verificación. Entregado en el Sprint 013; ver «Estado de la portabilidad».
- **Autenticación, archivos y tareas programadas:** antes de implementar servicios gestionados de Supabase/Vercel, definir equivalente operativo o documentar cómo autoalojar las dependencias necesarias. No afirmar portabilidad hasta probarla.
- **Seguridad:** secretos fuera del repositorio, separación de ambientes, permisos mínimos, HTTPS y controles de acceso.
- **Producción:** ninguna intervención ni cambio sin autorización de responsable del producto.

## Cuotas y límites
- Mantener un presupuesto de consumo por servicio y verificar límites, condiciones comerciales y elegibilidad vigentes antes de contratar/desplegar; no asumir que el plan gratuito permite todos los usos empresariales.
- GitHub: CI selectivo, cachés y retención acotada de artefactos; controlar minutos, almacenamiento y transferencias.
- Render (antes Vercel): evitar polling; controlar horas de instancia, salida de datos, minutos de build y la suspensión por inactividad del plan Free.
- Supabase: índices y paginación, consultas eficientes; controlar base de datos, conexiones, egreso, almacenamiento y actividad.
- n8n: preferir eventos, reintentos acotados y deduplicación; considerar el costo de ejecuciones.
- Definir alertas o revisiones periódicas del consumo y comportamiento al aproximarse a cuotas; no se fijan umbrales numéricos sin comprobar los planes.

## Criterios de aceptación posteriores
1. Demo accesible por URL con persistencia y autenticación.
2. Despliegue reproducible en un servidor de prueba con Docker Compose, base de datos inicializada y variables documentadas.
3. Prueba de respaldo/restauración y flujo crítico en el despliegue alternativo.
4. Registro de cuotas verificadas y medidas para no sobrepasarlas.

## Alternativas consideradas
Registradas en la consolidación de 2026-10-24, sin cambiar la decisión:
- **Cloudflare (Workers/Pages con D1), mencionado por responsable del producto como opción gratuita:** no ofrece PostgreSQL gestionado y complicaría la equivalencia con Docker.
- **Solo un servidor propio con Docker:** sin URL de evaluación inmediata ni capa gratuita gestionada. Se conserva como despliegue alternativo.
- **Supabase como plataforma completa** (Auth, Storage, Edge Functions): crea dependencia de servicios exclusivos. Solo se usa su PostgreSQL ([ADR-004](adr-004-sesiones-autorizacion.md), [modelo de datos](modelo-datos.md#9-portabilidad-vercelsupabase--dockerpostgresql)).

## Estado de la portabilidad (2026-11-11, Sprint 013)
- **Despliegue alternativo entregado** ([runbook](../operations/servidor-docker.md)): `compose.yaml` con:
  - PostgreSQL propio y roles separados (dueño/migraciones y app con mínimo privilegio);
  - contraseñas obligatorias;
  - `restart: unless-stopped` y la app solo en loopback;
  - migraciones explícitas, imágenes etiquetadas por versión para el rollback;
  - `backup.sh`/`restore.sh` (solo hacia una base vacía, en una transacción) y huellas para verificar.
- **Criterios 2 y 3, probados sin la autenticación**
  ([evidencia](../testing/sprint-013-evidence.md#t-6--instalación-en-vm-linux-limpia-2026-11-11)), en dos VM Ubuntu
  24.04 limpias:
  - instalación desde cero;
  - flujo crítico por webhooks (12/12);
  - persistencia tras reiniciar el servidor;
  - actualización y rollback;
  - respaldo en una VM y restauración en la otra con huella idéntica y la app funcionando.
- **Límite vigente: la autenticación.** Ver el detalle a continuación.

**Detalle del límite de la autenticación:**
- La app usa Supabase Auth. Las cuentas y el hook de la allowlist viven en ese proyecto, así que un servidor propio sin
  Supabase no permite iniciar sesión, y el respaldo no incluye las cuentas.
- Autoalojarla (GoTrue, proxy con TLS y SMTP) se pospuso el 2026-11-11 (D-8 del Sprint 013).
- Su compatibilidad ya está probada: GoTrue v2.197.0 sobre PostgreSQL 17 sin la imagen de Supabase, con allowlist, JWT
  y el cliente de la app.
- Los requisitos para respaldarla y restaurarla están documentados (runbook §5.2).
- P-18 sigue abierto solo por esto.
- **Mientras no se retome, no se afirma portabilidad completa.**

## Consecuencias y pendientes
El camino principal optimiza la rapidez del MVP; el despliegue alternativo agrega trabajo que debe presupuestarse en sprints. Confirmar stack final, modelo de autenticación, persistencia de archivos, recursos mínimos del servidor y estrategia de monitoreo. No atribuir estas elecciones tecnológicas a responsable del producto: son decisiones de implementación de responsable del proyecto.
