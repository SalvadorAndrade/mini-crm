-- Sprint 005, publicación: comprobación de SOLO LECTURA antes de aplicar 0004_crisp_webhook y 0005_crisp_insights en
-- Supabase de evaluación. Una sola consulta; cada fila es una comprobación con su valor esperado (ok = true).
-- p3: el CHECK opportunities_crisp_session_check de 0004 fallaría si ya existiera una oportunidad con source = 'crisp'.
with
mig as (select count(*) as n, (array_agg(hash order by created_at desc))[1] as last_hash from drizzle.__drizzle_migrations),
checks(ord, check_name, value, expected) as (
  values
    (1, 'p1 migraciones aplicadas',    (select n::text from mig), '4'),
    (2, 'p1 hash de la última (0003)', (select last_hash from mig), '638fafadd99e43760c36a81c5be55942e9703b20ecf7c522b33f1fb0268c231f'),
    (3, 'p2 tablas de 0004 todavía ausentes',
       (select count(*)::text from information_schema.tables where table_schema = 'public' and table_name in ('integration_events', 'integration_failures')), '0'),
    (4, 'p3 oportunidades con source crisp', (select count(*)::text from public.opportunities where source = 'crisp'), '0'),
    (5, 'p4 columnas crisp_* todavía ausentes',
       (select count(*)::text from information_schema.columns where table_schema = 'public' and table_name = 'opportunities' and column_name like 'crisp\_%'), '0'),
    (6, 'p5 rol de la aplicación', (select count(*)::text from pg_roles where rolname = 'crm_poc_app' and not rolsuper and not rolbypassrls), '1'),
    (7, 'd1 oportunidades (informativo)', (select count(*)::text from public.opportunities), null),
    (8, 'd2 contactos (informativo)',     (select count(*)::text from public.contacts), null)
)
select check_name, value, expected, case when expected is null then null else value is not distinct from expected end as ok
from checks order by ord;
