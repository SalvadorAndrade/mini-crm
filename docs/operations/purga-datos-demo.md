# Purga controlada de datos de demo `[syn-demo]`

**Origen:** [Sprint 004, D-004-8 y §5.7](../planning/sprints/sprint-004.md#57-purga-controlada-de-datos-de-demo-corrección-obligatoria-4). **Ámbito:** solo bases de datos locales (loopback) de desarrollo y CI. **No se ejecuta en Supabase alojado**: el script rechaza cualquier host que no sea `127.0.0.1` o `localhost`, y usarlo fuera de local exigiría cambiar el plan y una autorización expresa de responsable del proyecto. La limpieza del entorno de evaluación antes del uso real es otra decisión ([P-20](../specs/00-registro-decisiones.md)), cuya primera alternativa es reconstruir el entorno con las migraciones validadas.

## Qué borra y qué no

- **Solo** los contactos cuyo `display_name` empieza por `[syn-demo]`, sus identificadores, sus oportunidades y las actividades de esas oportunidades. Es el conjunto que crea `scripts/seed-demo.mjs`.
- Nada más: ningún otro contacto, oportunidad, actividad ni usuario.

## Validaciones previas (si alguna falla, no borra nada)

1. Todas las oportunidades de los contactos `[syn-demo]` tienen título `[syn-demo]`.
2. Todos sus identificadores son sintéticos: correos `@example.test` o teléfonos `+5255000…`.
3. Ninguna oportunidad `[syn-demo]` pertenece a un contacto sin marca.

## Procedimiento

1. **Ensayo (por defecto, no escribe):**
   ```sh
   PURGE_DEMO_DB_URL=postgres://<propietario>@127.0.0.1:<puerto>/<base> node scripts/purge-demo.mjs
   ```
   Valida e imprime los recuentos del conjunto, por ejemplo `--confirm=2c-12o-26a-4i` (contactos, oportunidades, actividades, identificadores).
2. **Revisión:** comprobar que los recuentos corresponden a lo esperado.
3. **Ejecución con confirmación explícita:**
   ```sh
   PURGE_DEMO_DB_URL=… node scripts/purge-demo.mjs --confirm=2c-12o-26a-4i
   ```
   Si los recuentos cambiaron entre el ensayo y la ejecución, aborta sin borrar.

## Garantías de la ejecución

- **Una sola transacción**, ejecutada por el **propietario** de las tablas (`crm_poc_app` no puede desactivar disparadores ni borrar): validación y recuento de nuevo → [`docs/operations/sql/purge-demo.sql`](sql/purge-demo.sql) (desactiva `activities_immutable`, borra actividades, oportunidades, identificadores y contactos marcados, y lo vuelve a activar) → comprobación de que no queda ninguna fila marcada y de que `activities_immutable` y `activities_no_truncate` existen y están activos → `commit`.
- Cualquier error provoca `rollback`: como el DDL de PostgreSQL es transaccional, los disparadores quedan activos.

## Pruebas

`src/crm/demo-data.int.test.ts`:
- el ensayo no escribe;
- una confirmación incorrecta no borra nada;
- un contacto marcado con una oportunidad sin marca aborta la purga;
- la ejecución borra exactamente el conjunto marcado, deja intactas las demás filas (mismo `md5`) y los disparadores activos; después el propietario sigue sin poder borrar actividades.
