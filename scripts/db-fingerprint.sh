#!/usr/bin/env sh
# Prints "<schema>.<table>|<rows>|<md5>" for every table of the Compose database (docker/db/fingerprint.sql). Read-only.
# Compare the output before a backup and after its restore: identical lines mean identical data.
# Usage: [COMPOSE_PROJECT=<project>] scripts/db-fingerprint.sh
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
dc() { docker compose --project-directory "$ROOT" ${COMPOSE_PROJECT:+-p "$COMPOSE_PROJECT"} "$@"; }

dc exec -T db sh -c 'psql -X -q -tA -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$ROOT/docker/db/fingerprint.sql"
