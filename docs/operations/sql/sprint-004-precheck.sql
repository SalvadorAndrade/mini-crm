-- Sprint 004, fase B paso 1: comprobación de SOLO LECTURA antes de aplicar 0003_followups.
-- Una sola consulta (sin escrituras ni DDL); cada fila es una comprobación con su valor esperado. Detenerse si alguna
-- fila tiene ok = false. Datos: solo recuentos y nombres de objetos; ningún dato personal.
--
-- Las seis restricciones CHECK de 0003 y cómo se cubren:
--   1 activities_kind_type_check    → d1 (ninguna actividad manual: antes de 0003 no existe ningún tipo manual)
--   2 activities_body_check         → d2 (sistema sin texto) + d1; además s5 (hoy existe con la definición de 0002)
--   3 opportunities_lost_check      → d3 (ninguna perdida: no tendría lost_at ni lost_reason)
--   4 opportunities_not_lost_check  → s2 (las columnas no existen: se añaden NULL, sin DEFAULT, y la cumplen)
--   5 opportunities_won_check       → d4 (ninguna ganada: no tendría won_at)
--   6 opportunities_closed_next_contact_check → d3 + d4 y s2 (next_contact_at nace NULL)
with
mig as (select count(*) as n, (array_agg(hash order by created_at desc))[1] as last_hash from drizzle.__drizzle_migrations),
enum_labels as (
  select string_agg(e.enumlabel, ',' order by e.enumsortorder) as labels
  from pg_enum e where e.enumtypid = 'public.activity_type'::regtype
),
checks(ord, check_name, value, expected) as (
  values
    (1,  's1 migraciones aplicadas',            (select n::text from mig), '3'),
    (2,  's1 hash de la última (0002)',         (select last_hash from mig), '1c58238ac6e24154ebcd1a329f94adf6b34f588e7112de73ceb4bade393cc0fc'),
    (3,  's3 valores de activity_type',         (select labels from enum_labels), 'created,stage_changed,owner_changed'),
    (4,  's2 columnas de 0003 ya presentes',
       (select count(*)::text from information_schema.columns
        where table_schema = 'public' and table_name = 'opportunities'
          and column_name in ('next_contact_at', 'last_followup_at', 'lost_reason', 'lost_at', 'won_at')), '0'),
    (5,  's4 CHECK nuevos de 0003 ya presentes',
       (select count(*)::text from pg_constraint
        where (conrelid = 'public.activities'::regclass and conname = 'activities_kind_type_check')
           or (conrelid = 'public.opportunities'::regclass and conname in
               ('opportunities_lost_check', 'opportunities_not_lost_check', 'opportunities_won_check',
                'opportunities_closed_next_contact_check'))), '0'),
    (6,  's5 activities_body_check (def. 0002)',
       (select pg_get_constraintdef(oid) from pg_constraint
        where conrelid = 'public.activities'::regclass and conname = 'activities_body_check'),
       'CHECK (((kind = ''manual''::activity_kind) OR (body IS NULL)))'),
    (7,  's6 índices parciales de 0003 ya presentes',
       (select count(*)::text from pg_indexes
        where schemaname = 'public' and indexname in ('opportunities_open_next_contact_idx', 'opportunities_open_followup_ref_idx')), '0'),
    (8,  's7 disparadores de inmutabilidad',
       (select string_agg(tgname || '=' || tgenabled::text, ',' order by tgname) from pg_trigger
        where tgrelid = 'public.activities'::regclass and not tgisinternal), 'activities_immutable=O,activities_no_truncate=O'),
    (9,  'd1 actividades manuales',             (select count(*)::text from public.activities where kind = 'manual'), '0'),
    (10, 'd2 actividades de sistema con texto', (select count(*)::text from public.activities where kind <> 'manual' and body is not null), '0'),
    (11, 'd3 oportunidades perdida',            (select count(*)::text from public.opportunities where stage = 'perdida'), '0'),
    (12, 'd4 oportunidades ganada',             (select count(*)::text from public.opportunities where stage = 'ganada'), '0'),
    (13, 'l1 bloqueos en espera (opp./act.)',
       (select count(*)::text from pg_locks l join pg_class c on c.oid = l.relation
        where c.relnamespace = 'public'::regnamespace and c.relname in ('opportunities', 'activities') and not l.granted), '0')
)
select check_name, value, expected, value is not distinct from expected as ok from checks order by ord;

-- Inventario informativo para la evidencia (no bloquea; se espera solo system/created|stage_changed|owner_changed):
-- select kind, type::text, count(*) from public.activities group by 1, 2 order by 1, 2;
-- select stage, count(*) from public.opportunities group by 1 order by 1;
