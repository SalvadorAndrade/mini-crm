-- Sprint 005, publicación: comprobación de SOLO LECTURA después de aplicar 0004_crisp_webhook y 0005_crisp_insights.
-- Una sola consulta; cada fila es una comprobación con su valor esperado (ok = true). Los permisos y la RLS se comprueban
-- con sprint-005-app-grants-check.sql (y sprint-003-app-grants-check.sql para las tablas de negocio).
with
mig as (select hash, row_number() over (order by created_at desc) as pos, count(*) over () as n from drizzle.__drizzle_migrations),
checks(ord, check_name, value, expected) as (
  values
    (1, 's1 migraciones aplicadas', (select max(n)::text from mig), '6'),
    (2, 's1 hash de 0005 (última)', (select hash from mig where pos = 1), '9a839552a0f39b023d2c17013896134fd3c2d6c88ebd4bdfb0393b07a5c05232'),
    (3, 's1 hash de 0004',          (select hash from mig where pos = 2), 'ecfcf85cd3b6746e1f3ea2f308ab2b4d8569ff92044f327fe19c1cd7641d9eb6'),
    (4, 's2 tablas de integración',
       (select string_agg(table_name, ',' order by table_name) from information_schema.tables
        where table_schema = 'public' and table_name in ('integration_events', 'integration_failures')),
       'integration_events,integration_failures'),
    (5, 's3 columnas crisp_* de opportunities',
       (select string_agg(column_name || ':' || data_type, ',' order by column_name) from information_schema.columns
        where table_schema = 'public' and table_name = 'opportunities' and column_name like 'crisp\_%'),
       'crisp_insights:jsonb,crisp_session_id:text,crisp_website_id:text'),
    (6, 's4 CHECK de 0004 y 0005',
       (select string_agg(conname, ',' order by conname) from pg_constraint
        where contype = 'c' and conname in ('opportunities_crisp_session_check', 'opportunities_crisp_snapshot_check',
          'integration_events_key_check', 'integration_events_sha256_check', 'integration_events_review_check',
          'integration_failures_status_check', 'integration_failures_code_check')),
       'integration_events_key_check,integration_events_review_check,integration_events_sha256_check,integration_failures_code_check,integration_failures_status_check,opportunities_crisp_session_check,opportunities_crisp_snapshot_check'),
    (7, 's5 índices únicos de idempotencia',
       (select string_agg(indexname, ',' order by indexname) from pg_indexes
        where schemaname = 'public' and indexname in ('integration_events_source_key', 'opportunities_crisp_session_id_key') and indexdef like 'CREATE UNIQUE%'),
       'integration_events_source_key,opportunities_crisp_session_id_key'),
    (8, 's6 valores de integration_source',
       (select string_agg(e.enumlabel, ',' order by e.enumsortorder) from pg_enum e where e.enumtypid = 'public.integration_source'::regtype),
       'crisp,signup,purchase'),
    (9, 'd1 oportunidades crisp (0 hasta la primera prueba)', (select count(*)::text from public.opportunities where source = 'crisp'), null),
    (10, 'd2 oportunidades (= d1 del precheck)', (select count(*)::text from public.opportunities), null)
)
select check_name, value, expected, case when expected is null then null else value is not distinct from expected end as ok
from checks order by ord;
