#!/usr/bin/env sh
# Restores a backup made by scripts/backup.sh **only into a new, empty Compose database** (sprint-013.md T-4): it never
# overwrites data. Typical use: a fresh project or server whose db service has just initialised its volume (roles from
# docker/db/init/), without running the migrations and without starting any other service. Steps:
#   1. SHA-256 check against <dump>.sha256: detects accidental corruption or truncation, NOT tampering (whoever can
#      change the archive can change the .sha256 next to it); see servidor-docker.md §5.
#   2. Refusal if the target has any table or schema of its own.
#   3. Refusal if a role the archive needs (owner, grantee, policy role) does not exist in the target: roles are global
#      objects that pg_dump does not carry; the target's init creates them.
#   4. pg_restore in a single transaction (all or nothing, this database only) as the bootstrap superuser, keeping owners
#      and grants.
# Prints the fingerprint of the restored data (scripts/db-fingerprint.sh): comparing it with the source is the evidence
# that the restore is complete, not the steps above.
# Usage: [COMPOSE_PROJECT=<target project>] scripts/restore.sh <file.dump>
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
dc() { docker compose --project-directory "$ROOT" ${COMPOSE_PROJECT:+-p "$COMPOSE_PROJECT"} "$@"; }
sha256() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1"; else shasum -a 256 "$1"; fi; }
psql_q() { dc exec -T db sh -c 'psql -X -q -tA -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "$1"' sh "$1"; }

FILE="${1:?usage: scripts/restore.sh <file.dump>}"
test -f "$FILE" || { echo "restore: $FILE not found" >&2; exit 1; }
test -f "$FILE.sha256" || { echo "restore: $FILE.sha256 not found; refusing an unverified archive" >&2; exit 1; }

expected=$(cut -d' ' -f1 < "$FILE.sha256")
actual=$(sha256 "$FILE" | cut -d' ' -f1)
test "$expected" = "$actual" || { echo "restore: SHA-256 mismatch; the archive is corrupt or was changed" >&2; exit 1; }
echo "restore: SHA-256 OK (matches the .sha256 next to it; not a proof of origin)"

# Empty target: no relation and no schema besides the ones PostgreSQL creates. A migrated or used database is refused.
objects=$(psql_q "select (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace
                           where n.nspname not in ('pg_catalog', 'information_schema', 'pg_toast') and n.nspname not like 'pg_temp%')
                        + (select count(*) from pg_namespace
                           where nspname not in ('public', 'pg_catalog', 'information_schema', 'pg_toast') and nspname not like 'pg_t%')")
if [ "$objects" != "0" ]; then
  echo "restore: REFUSED, the target database is not empty ($objects objects). Restore only into a new, empty database." >&2
  exit 1
fi
echo "restore: target database is empty"

# Roles referenced by the archive's owners, grants, default privileges and policies (pg_dump writes each on one line).
roles=$(dc exec -T db pg_restore --schema-only -f - < "$FILE" \
  | grep -E '^(ALTER .* OWNER TO |GRANT .* TO |ALTER DEFAULT PRIVILEGES FOR ROLE |CREATE POLICY .* TO )' \
  | sed -E 's/.* (TO|FOR ROLE) "?([A-Za-z_][A-Za-z0-9_$]*).*/\2/' | grep -vx PUBLIC | sort -u | tr '\n' ' ')
roles=${roles% }
missing=$(psql_q "select coalesce(string_agg(r, ' ' order by r), '') from unnest(string_to_array('$roles', ' ')) r
                  where r not in (select rolname from pg_roles)")
if [ -n "$missing" ]; then
  echo "restore: REFUSED, roles needed by the archive are missing in the target: $missing (create them first: docker/db/init/)" >&2
  exit 1
fi
echo "restore: roles required by the archive exist: $roles"

dc exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --exit-on-error --single-transaction' < "$FILE"
echo "restore: OK (single transaction)"

echo "== fingerprint of the restored data"
COMPOSE_PROJECT="${COMPOSE_PROJECT:-}" "$ROOT/scripts/db-fingerprint.sh"
