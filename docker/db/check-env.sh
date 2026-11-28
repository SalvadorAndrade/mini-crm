#!/bin/sh
# Entrypoint of the portable PostgreSQL (docker/db/Dockerfile): refuses to start, before initdb and on every start, with
# a missing, short, placeholder or shared password, so that a server cannot come up with development values by
# accident. Then hands over to the official entrypoint. Never prints the values.
set -eu

fail() {
  echo "crm-db: REFUSED to start: $1. Generate each password (e.g. \`openssl rand -hex 24\`) in .env; see .env.example." >&2
  exit 1
}

for name in POSTGRES_PASSWORD CRM_OWNER_PASSWORD CRM_APP_PASSWORD; do
  eval "value=\${$name:-}"
  test -n "$value" || fail "$name is not set"
  test "${#value}" -ge 16 || fail "$name is shorter than 16 characters"
  case "$value" in
    *change_me* | *local_only* | *password* | *postgres* | *crm_owner* | *crm_app*) fail "$name looks like a placeholder" ;;
  esac
done
test "$POSTGRES_PASSWORD" != "$CRM_OWNER_PASSWORD" && test "$POSTGRES_PASSWORD" != "$CRM_APP_PASSWORD" &&
  test "$CRM_OWNER_PASSWORD" != "$CRM_APP_PASSWORD" || fail "the three passwords must be different"

exec docker-entrypoint.sh "$@"
