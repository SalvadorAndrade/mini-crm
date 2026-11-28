-- Phase B lock watchdog (second admin connection). lock_timeout cannot reach the migrator through Supavisor, so this
-- cancels any migrator DDL statement that waits on a lock for more than 5 s or runs for more than 2 min, and logs it.
\set QUIET on
\pset tuples_only on
\pset format unaligned
select 'watchdog start ' || now()::time(0) || ' pid=' || pg_backend_pid();
select now()::time(0) || ' CANCEL pid=' || pid || ' wait=' || coalesce(wait_event_type || '/' || wait_event, '-')
       || ' running=' || (now() - query_start)::interval(0) || ' cancelled=' || pg_cancel_backend(pid)
       || ' q=' || left(regexp_replace(query, '\s+', ' ', 'g'), 60)
from pg_stat_activity
where pid <> pg_backend_pid() and backend_type = 'client backend' and usename = 'postgres' and state = 'active'
  and query ~* '(alter (type|table)|create (index|schema|table)|__drizzle_migrations)'
  and ((wait_event_type = 'Lock' and now() - query_start > interval '5 seconds') or now() - query_start > interval '2 minutes')
\watch 1
