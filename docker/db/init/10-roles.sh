#!/bin/sh
# First start of an empty data volume only (postgres image: /docker-entrypoint-initdb.d). Creates the two roles of the
# portable deployment (sprint-013.md D-6) and hands the database to the owner, so the bootstrap superuser is never used
# by the application or the migrations:
#   crm_owner  owns the database, the public schema and every table; runs the migrations and the grants.
#   crm_app    the application: DML through docker/db/app-grants.sql only; no DDL, TRUNCATE or trigger changes.
# Passwords come from the environment (.env, never versioned). Existing volumes are not touched: see servidor-docker.md.
set -eu

: "${CRM_OWNER_PASSWORD:?CRM_OWNER_PASSWORD is required}"
: "${CRM_APP_PASSWORD:?CRM_APP_PASSWORD is required}"

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" \
  -v owner_password="$CRM_OWNER_PASSWORD" -v app_password="$CRM_APP_PASSWORD" -v db="$POSTGRES_DB" <<'SQL'
create role crm_owner login password :'owner_password' nosuperuser nocreaterole nobypassrls;
create role crm_app login password :'app_password' nosuperuser nocreatedb nocreaterole nobypassrls noinherit;
alter database :"db" owner to crm_owner;
revoke create on database :"db" from public;
SQL
