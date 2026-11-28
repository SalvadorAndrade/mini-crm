-- Row count and content hash of every table outside the system schemas (public, drizzle and, with GoTrue, auth), one
-- line per table: "<schema>.<table>|<rows>|<md5>". Read-only. Used by scripts/db-fingerprint.sh to prove that a restore
-- reproduces the backed-up data exactly; md5 is used as a checksum only, not for security.
select format(
  'select %L || ''|'' || count(*) || ''|'' || md5(coalesce(string_agg(t::text, %L order by t::text), %L)) from %I.%I t',
  n.nspname || '.' || c.relname, E'\n', '', n.nspname, c.relname)
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p')
  and n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast')
  and n.nspname not like 'pg_temp%'
order by n.nspname, c.relname
\gexec
