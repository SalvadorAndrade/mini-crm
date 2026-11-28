-- Sprint 004, fase B paso 4: comprobación de SOLO LECTURA después de aplicar 0003_followups. Una sola consulta; cada
-- fila es una comprobación con su valor esperado. Se complementa con sprint-003-app-grants-check.sql (permisos y RLS).
-- d1/d2: comparar con el inventario del paso 1 (los recuentos no deben cambiar; aquí se dejan como informativos).
with
mig as (select count(*) as n, (array_agg(hash order by created_at desc))[1] as last_hash from drizzle.__drizzle_migrations),
checks(ord, check_name, value, expected) as (
  values
    (1, 's1 migraciones aplicadas',    (select n::text from mig), '4'),
    (2, 's1 hash de la última (0003)', (select last_hash from mig), '638fafadd99e43760c36a81c5be55942e9703b20ecf7c522b33f1fb0268c231f'),
    (3, 's2 valores de activity_type',
       (select string_agg(e.enumlabel, ',' order by e.enumsortorder) from pg_enum e where e.enumtypid = 'public.activity_type'::regtype),
       'created,stage_changed,owner_changed,nota,llamada,correo,mensaje,reunion,otra,next_contact_changed,closed_lost,reopened'),
    (4, 's3 columnas nuevas',
       (select string_agg(column_name || ':' || data_type, ',' order by column_name) from information_schema.columns
        where table_schema = 'public' and table_name = 'opportunities'
          and column_name in ('next_contact_at', 'last_followup_at', 'lost_reason', 'lost_at', 'won_at')),
       'last_followup_at:timestamp with time zone,lost_at:timestamp with time zone,lost_reason:text,next_contact_at:timestamp with time zone,won_at:timestamp with time zone'),
    (5, 's4 los seis CHECK de 0003',
       (select string_agg(conname, ',' order by conname) from pg_constraint
        where contype = 'c' and conrelid in ('public.activities'::regclass, 'public.opportunities'::regclass)
          and conname in ('activities_kind_type_check', 'activities_body_check', 'opportunities_lost_check',
                          'opportunities_not_lost_check', 'opportunities_won_check', 'opportunities_closed_next_contact_check')),
       'activities_body_check,activities_kind_type_check,opportunities_closed_next_contact_check,opportunities_lost_check,opportunities_not_lost_check,opportunities_won_check'),
    (6, 's4 activities_body_check ya no es la de 0002',
       (select (pg_get_constraintdef(oid) like 'CHECK (\nCASE%' or pg_get_constraintdef(oid) like 'CHECK (%CASE%')::text
        from pg_constraint where conrelid = 'public.activities'::regclass and conname = 'activities_body_check'), 'true'),
    (7, 's5 índices parciales',
       (select string_agg(indexname, ',' order by indexname) from pg_indexes
        where schemaname = 'public' and indexname in ('opportunities_open_next_contact_idx', 'opportunities_open_followup_ref_idx')),
       'opportunities_open_followup_ref_idx,opportunities_open_next_contact_idx'),
    (8, 's6 disparadores de inmutabilidad',
       (select string_agg(tgname || '=' || tgenabled::text, ',' order by tgname) from pg_trigger
        where tgrelid = 'public.activities'::regclass and not tgisinternal), 'activities_immutable=O,activities_no_truncate=O'),
    (9, 'd3 filas previas con columnas nuevas no nulas',
       (select count(*)::text from public.opportunities
        where next_contact_at is not null or last_followup_at is not null or lost_reason is not null or lost_at is not null or won_at is not null), '0'),
    (10, 'd1 oportunidades (= inventario del paso 1)', (select count(*)::text from public.opportunities), null),
    (11, 'd2 actividades (= inventario del paso 1)',   (select count(*)::text from public.activities), null)
)
select check_name, value, expected, case when expected is null then null else value is not distinct from expected end as ok
from checks order by ord;
