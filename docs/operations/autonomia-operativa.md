# Política de autonomía operativa — Mini CRM

**Aprobada por responsable del proyecto:** 2026-11-04\
**Vigencia:** Sprints 005–013, exclusivamente en el entorno de evaluación del Mini CRM.

## 1. Objetivo

Evitar aprobaciones manuales repetitivas para operaciones rutinarias del MVP. Claude Code puede ejecutar el ciclo de desarrollo de extremo a extremo —implementar, probar, versionar, integrar y desplegar— siempre dentro del repositorio y de los recursos de evaluación identificados en este documento.

Esta política no delega decisiones de negocio, no amplía el alcance funcional aprobado y no concede acceso autónomo a sistemas productivos del sistema de origen.

## 2. Recursos cubiertos

- Repositorio privado: `SalvadorAndrade/mini-crm`.
- Rama de integración: `main` y ramas de trabajo del mismo repositorio.
- Base de datos: proyecto Supabase de evaluación `supabase-project-placeholder`.
- Aplicación: servicio Render de evaluación `mini-crm`, URL `https://crm.example.test`.
- PostgreSQL/Docker local y recursos efímeros creados para pruebas del Mini CRM.

Antes de cada operación remota, el agente debe verificar que el recurso coincide con estos identificadores. Si el destino es distinto o no puede confirmarse, detenerse.

## 3. Operaciones autorizadas sin aprobación individual

### GitHub
- Crear ramas y commits; hacer push de ramas del proyecto.
- Crear y actualizar pull requests.
- Fusionar PR a `main` cuando se cumplan todas estas condiciones:
  1. CI obligatorio completamente verde sobre el HEAD exacto.
  2. Diff revisado y limitado al alcance del Mini CRM.
  3. Sin conflictos, secretos, datos personales reales ni cambios a sistemas productivos.
  4. Sin checks omitidos ni uso de mecanismos para saltarse protecciones.
- No se permite force-push a `main`, reescribir historia compartida ni eliminar ramas protegidas.

### Supabase de evaluación
- Aplicar migraciones Drizzle aditivas y cambios de esquema propios del CRM.
- Crear o modificar tablas, columnas, índices, constraints, funciones y grants del rol de aplicación del CRM.
- Ejecutar consultas de diagnóstico y verificaciones de RLS/permisos.
- Modificar datos sintéticos creados para pruebas del Mini CRM.

Precondiciones para cada migración:
1. Probarla primero en PostgreSQL local/CI con la versión compatible.
2. Inspeccionar el SQL generado y confirmar que el destino es el proyecto de evaluación.
3. Comprobar compatibilidad con los datos existentes.
4. Respaldos (responsable del proyecto, 2026-11-04): una migración aditiva rutinaria se aplica sin respaldo completo de PostgreSQL; la protegen las pruebas locales/CI, el SQL versionado y la corrección hacia adelante. Crear un respaldo verificable (código de salida correcto, SHA-256 y `pg_restore --list`) solo antes de operaciones destructivas, cambios de datos sensibles o el paso a producción.
5. Aplicar una sola migración controlada y ejecutar postchecks de esquema, datos, permisos y RLS.
6. Registrar SHA de migración, resultado y evidencia sin secretos ni datos personales.

Los respaldos no sustituyen una estrategia de migración compatible. Preferir cambios aditivos y correcciones hacia adelante.

### Render de evaluación
- Desplegar automáticamente después de integrar a `main` un commit con CI verde.
- Verificar que el despliegue corresponde al SHA esperado y termina en `Live`.
- Ejecutar health checks y pruebas HTTP de las rutas afectadas.
- Si falla, diagnosticar y corregir; si el servicio queda inutilizable, volver al último despliegue funcional de la aplicación, siempre que sea compatible con el esquema actual.
- Mantener el autodeploy de Render desactivado: el agente controla el despliegue después de validar CI y merge.

## 4. Operaciones que siguen requiriendo autorización expresa

- `DROP`, `TRUNCATE`, purgas o eliminaciones masivas de datos de negocio.
- Restaurar un respaldo sobre una base existente o cualquier rollback destructivo de base de datos.
- Eliminar el proyecto Supabase, el servicio Render, repositorios, volúmenes persistentes o recursos compartidos.
- Borrar usuarios reales, credenciales, secretos, allowlists o cambiar contraseñas administrativas.
- Cambiar configuración global de autenticación, dominios, SMTP, políticas de acceso generales o controles de seguridad que puedan bloquear al equipo.
- Desactivar RLS, relajar políticas para hacer pasar una prueba o conceder privilegios amplios como `service_role`, superusuario o `BYPASSRLS`.
- Cualquier acción sobre producción de la plataforma y API del sistema de origen, Crisp o n8n productivo.

Los datos sintéticos pueden limpiarse solo mediante los scripts de purga documentados, con comprobación estricta del prefijo/namespace y del entorno. Una purga general sigue requiriendo autorización.

## 5. Límites de integración con n8n y Crisp

La autonomía de este documento no autoriza cambios productivos en n8n ni Crisp.

- Se permite construir y probar workflows `CRM -` en n8n local, con fixtures sintéticos.
- No modificar, importar, activar, desactivar ni ejecutar workflows en la instancia productiva sin la autorización operativa correspondiente.
- La excepción documentada para `workflow de Crisp existente (identificador omitido)` no elimina la restricción explícita de responsable del producto para cambios productivos ni habilita el uso de conversaciones reales.
- Signup y compra se prueban con eventos sintéticos. Su conexión productiva permanece reservada al Sprint 014 y requiere autorización de responsable del producto.

## 6. Reglas de seguridad y calidad

- Nunca imprimir ni versionar secretos, URLs de conexión, tokens, cookies o credenciales.
- No usar datos reales de clientes en fixtures, pruebas, capturas o evidencia.
- No saltarse CI, revisiones de seguridad ni controles de autorización de este documento.
- No ejecutar comandos destructivos como atajo para corregir errores.
- Cada cambio debe tener requisito, criterio de aceptación, prueba y evidencia.
- Si una operación falla, el agente puede diagnosticar y repetir tras corregir la causa; no puede repetir ciegamente una operación con efectos parciales o inciertos.
- Ante destino ambiguo, pérdida de integridad, exposición de secretos o posible impacto productivo, detenerse y reportar.

## 7. Relación con configuración local de Claude Code

`.claude/settings.local.json` es configuración local, ignorada por Git. Esta política documenta la autorización de responsable del proyecto, pero no modifica por sí misma las reglas efectivas de Claude Code. La configuración local debe permitir las operaciones autorizadas y conservar bloqueos/confirmaciones para las operaciones restringidas del §4–5. No se deben cambiar políticas globales de la máquina.

## 8. Registro

La autorización se registra en el historial del proyecto y se aplica desde el Sprint 005 hasta el cierre del Sprint 013. Cualquier ampliación a producción, al Sprint 014 o a otros proyectos requiere una autorización nueva.
