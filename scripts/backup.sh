#!/usr/bin/env sh
# Backup of the Compose PostgreSQL (ADR-001 criterion 3, sprint-013.md T-4): the whole database (data, schema, owners and
# grants; with GoTrue also the auth schema) in pg_dump custom format. Not included: roles and other global objects, and
# the secrets in .env. Before it is reported as good: pg_dump exit code, non-empty file, a `pg_restore --list` of the
# archive with table data entries, and its SHA-256 written next to it.
# These checks only show that the file was written and that its table of contents is readable: `pg_restore --list` does
# not decode the data blocks and is not a restore. The evidence that a backup can be recovered is a restore into a new
# instance and the comparison of its fingerprints (scripts/restore.sh, compose-smoke.sh, servidor-docker.md §5).
# Writes <dir>/crm-<UTC timestamp>.dump and .dump.sha256 with permissions 600 in a 700 directory; a failed backup leaves
# no file behind. Backups contain personal data and are not encrypted: keep them off the repository and copy them off
# the server.
# Usage: [COMPOSE_PROJECT=<project>] scripts/backup.sh [<dir>]   (default dir: ./backups, ignored by Git)
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
dc() { docker compose --project-directory "$ROOT" ${COMPOSE_PROJECT:+-p "$COMPOSE_PROJECT"} "$@"; }
sha256() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1"; else shasum -a 256 "$1"; fi; }

DIR="${1:-$ROOT/backups}"
umask 077
mkdir -p "$DIR"
chmod 700 "$DIR"
NAME="crm-$(date -u +%Y%m%dT%H%M%SZ).dump"
FILE="$DIR/$NAME"

fail() {
  rm -f "$FILE" "$FILE.sha256"
  echo "backup: FAILED ($1); nothing was kept" >&2
  exit 1
}

dc exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom' > "$FILE" || fail "pg_dump"
test -s "$FILE" || fail "empty archive"

# The table of contents must be readable and list table data (it does not decode the data: see the header).
entries=$(dc exec -T db pg_restore --list < "$FILE") || fail "pg_restore --list"
tables=$(printf '%s\n' "$entries" | grep -c " TABLE DATA " || true)
test "$tables" -gt 0 || fail "no table data in the archive"

hash=$(sha256 "$FILE" | cut -d' ' -f1)
printf '%s  %s\n' "$hash" "$NAME" > "$FILE.sha256"

echo "backup: OK $FILE"
echo "  size:   $(wc -c < "$FILE" | tr -d ' ') bytes"
echo "  sha256: $hash"
echo "  tables with data entries: $tables"
