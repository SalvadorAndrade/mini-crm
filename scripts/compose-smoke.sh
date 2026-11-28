#!/usr/bin/env sh
# Smoke test for the Docker Compose deployment: build, health, migrations from another directory, roles and least
# privilege, restart policy and loopback port, DB readiness (available, frozen, removed, recovered), persistence across
# container recreation, and backup → restore into a new empty database with identical data (sprint-013.md T-2/T-4).
# Local only: uses throwaway credentials and dedicated compose projects; never point at shared databases.
set -eu

# Throwaway passwords generated per run (compose.yaml has no defaults); the shell environment wins over a local .env.
for name in POSTGRES_PASSWORD CRM_OWNER_PASSWORD CRM_APP_PASSWORD; do export "$name=$(openssl rand -hex 24)"; done

PROJECT="${COMPOSE_SMOKE_PROJECT:-crm-smoke}"
RESTORE_PROJECT="${PROJECT}-restore"
PORT="${APP_PORT:-3300}"
RESTORE_PORT="${RESTORE_APP_PORT:-3302}"
export APP_PORT="$PORT"
BASE="http://localhost:${PORT}"
dc() { docker compose -p "$PROJECT" "$@"; }
dr() { docker compose -p "$RESTORE_PROJECT" "$@"; }
BACKUP_DIR=$(mktemp -d)

cleanup() {
  dc unpause db >/dev/null 2>&1 || true
  dc --profile tools down -v --remove-orphans >/dev/null 2>&1 || true
  dr down -v --remove-orphans >/dev/null 2>&1 || true
  rm -rf "$BACKUP_DIR"
}
trap cleanup EXIT

# Prints "<http code> <seconds>" and keeps the body in $BODY_FILE.
BODY_FILE=$(mktemp)
probe() { curl -sS -m 10 -o "$BODY_FILE" -w '%{http_code} %{time_total}' "${BASE}$1" || true; }

# expect_db <code> <body>: /api/health/db answers with that code and exact body in at most 3 s (S001-AC-04).
expect_db() {
  set -- "$1" "$2" "$(probe /api/health/db)"
  code=${3% *}
  secs=${3#* }
  echo "/api/health/db -> ${code} in ${secs}s: $(cat "$BODY_FILE")"
  test "$code" = "$1"
  test "$(cat "$BODY_FILE")" = "$2"
  awk -v t="$secs" 'BEGIN { exit !(t <= 3) }'
}

expect_live() {
  out=$(probe /api/health)
  test "${out% *}" = "200"
  test "$(cat "$BODY_FILE")" = '{"status":"ok"}'
  echo "/api/health -> 200 (liveness independent of the database)"
}

# Waits up to ~20 s for the readiness endpoint to recover without restarting the app.
wait_db_ok() {
  i=0
  until out=$(probe /api/health/db) && test "${out% *}" = "200"; do
    i=$((i + 1))
    test "$i" -lt 20 || { echo "readiness did not recover"; return 1; }
    sleep 1
  done
  expect_db 200 '{"status":"ok"}'
}

echo "== build and start"
dc up --build -d --wait app
app_id=$(dc ps -q app)

echo "== no development passwords: Compose requires them, the db image refuses weak ones"
if (unset POSTGRES_PASSWORD CRM_OWNER_PASSWORD CRM_APP_PASSWORD; docker compose --env-file /dev/null -p "$PROJECT-noenv" config -q) 2>/dev/null; then
  echo "compose accepted missing passwords"; exit 1
fi
echo "compose without passwords: refused"
# refused_db <label> <superuser pw> <owner pw> <app pw>: the image must exit before initdb, without printing the values.
refused_db() {
  if out=$(docker run --rm -e POSTGRES_PASSWORD="$2" -e CRM_OWNER_PASSWORD="$3" -e CRM_APP_PASSWORD="$4" mini-crm-db:17 2>&1); then
    echo "db started with $1"; exit 1
  fi
  echo "$out" | grep -q "REFUSED to start" || { echo "unexpected output for $1: $out"; exit 1; }
  case "$out" in *"$2"* | *"$3"* | *"$4"*) echo "a password was printed"; exit 1 ;; esac
  echo "db with $1: refused"
}
refused_db "a short password" "$POSTGRES_PASSWORD" "short-pw-123" "$CRM_APP_PASSWORD"
refused_db "a placeholder" "change_me_local_only_0123456789" "$CRM_OWNER_PASSWORD" "$CRM_APP_PASSWORD"
refused_db "two equal passwords" "$POSTGRES_PASSWORD" "$CRM_APP_PASSWORD" "$CRM_APP_PASSWORD"

echo "== health"
expect_live

echo "== static assets from public/ are in the image (official logo)"
for asset in /brand/mini-crm-logo.svg /brand/mini-crm-mark.svg; do
  out=$(probe "$asset")
  test "${out% *}" = "200" || { echo "$asset -> ${out% *}"; exit 1; }
  echo "$asset -> 200"
done

# Bootstrap superuser of the container (its own environment), or another role with as_role.
psql() { dc exec -T db sh -c 'psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tAc "$1"' sh "$1"; }
as_role() { dc exec -T db sh -c 'psql -X -v ON_ERROR_STOP=1 -U "$1" -d "$POSTGRES_DB" -tAc "$2"' sh "$1" "$2"; }
# Same as psql on the restore project; optional second argument: the role.
rpsql() { dr exec -T db sh -c 'psql -X -v ON_ERROR_STOP=1 -U "${2:-$POSTGRES_USER}" -d "$POSTGRES_DB" -tAc "$1"' sh "$1" "${2:-}"; }
# expect_denied <role> <sql>: the statement must fail with a permission error (42501) or an RLS/ownership error.
expect_denied() {
  if out=$(as_role "$1" "$2" 2>&1); then echo "NOT DENIED for $1: $2"; exit 1; fi
  echo "$out" | grep -Eq "permission denied|must be owner" || { echo "unexpected error for $1: $out"; exit 1; }
  echo "denied for $1: $2"
}

echo "== migrations (default working directory)"
# Build only the migrate image: `run --build` would rebuild db too and recreate its (running) container.
dc --profile tools build migrate
dc --profile tools run --rm migrate
test "$(psql "SELECT to_regclass('drizzle.__drizzle_migrations') IS NOT NULL")" = "t"
echo "migration tracking table present"
# Sprint 003: migration 0002 creates the business tables and the immutability triggers in plain PostgreSQL.
for table in contacts contact_identifiers opportunities activities; do
  test "$(psql "SELECT to_regclass('public.${table}') IS NOT NULL")" = "t" || { echo "missing table ${table}"; exit 1; }
done
test "$(psql "SELECT count(*) FROM pg_trigger WHERE tgname IN ('activities_immutable', 'activities_no_truncate')")" = "2"
echo "business tables and activities triggers present (0002)"
# Sprint 004: migration 0003 adds the follow-up columns, the partial indexes and the new activity types.
test "$(psql "SELECT count(*) FROM information_schema.columns WHERE table_name = 'opportunities' AND column_name IN ('next_contact_at', 'last_followup_at', 'lost_reason', 'lost_at', 'won_at')")" = "5"
test "$(psql "SELECT count(*) FROM pg_indexes WHERE indexname IN ('opportunities_open_next_contact_idx', 'opportunities_open_followup_ref_idx')")" = "2"
test "$(psql "SELECT count(*) FROM pg_enum WHERE enumtypid = 'activity_type'::regtype AND enumlabel IN ('nota', 'llamada', 'correo', 'mensaje', 'reunion', 'otra', 'next_contact_changed', 'closed_lost', 'reopened')")" = "9"
echo "follow-up columns, partial indexes and activity types present (0003)"
# Sprint 007: migration 0006 adds sales, attributions, the signup columns and two system activity types.
for table in sales attributions; do
  test "$(psql "SELECT to_regclass('public.${table}') IS NOT NULL")" = "t" || { echo "missing table ${table}"; exit 1; }
done
test "$(psql "SELECT count(*) FROM information_schema.columns WHERE table_name = 'contacts' AND column_name IN ('external_account_id', 'signed_up_at')")" = "2"
test "$(psql "SELECT count(*) FROM pg_enum WHERE enumtypid = 'activity_type'::regtype AND enumlabel IN ('signed_up', 'purchase_attributed')")" = "2"
echo "sales, attributions and signup columns present (0006)"

echo "== roles: owner owns everything, the app has least privilege (D-6)"
test "$(psql "SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = current_database()")" = "crm_owner"
test "$(psql "SELECT count(*) FROM pg_tables WHERE schemaname IN ('public', 'drizzle') AND tableowner <> 'crm_owner'")" = "0"
test "$(psql "SELECT rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb FROM pg_roles WHERE rolname = 'crm_app'")" = "f"
# Every table of the public schema must be readable by the app: a new table without grants fails here.
missing=$(psql "SELECT string_agg(c.relname, ', ') FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT has_table_privilege('crm_app', c.oid, 'SELECT')")
test -z "$missing" || { echo "crm_app cannot read: $missing (add them to docker/db/app-grants.sql)"; exit 1; }
echo "crm_owner owns the database and tables; crm_app reads every public table"
smoke_contact=$(as_role crm_app "INSERT INTO contacts (display_name) VALUES ('[syn] smoke app role') RETURNING id" | head -1)
test -n "$smoke_contact"
echo "crm_app can write business data: contacts ${smoke_contact}"
expect_denied crm_app "TRUNCATE activities"
expect_denied crm_app "DELETE FROM activities"
expect_denied crm_app "UPDATE activities SET body = body"
expect_denied crm_app "ALTER TABLE activities DISABLE TRIGGER activities_immutable"
expect_denied crm_app "DELETE FROM contacts"
expect_denied crm_app "UPDATE users SET role = 'admin'"
expect_denied crm_app "CREATE TABLE public.smoke_ddl (id int)"
expect_denied crm_app "DROP TABLE contacts"

echo "== restart policy and loopback-only port (PRD-RNF-005, D-6)"
for svc in db app; do
  policy=$(docker inspect -f '{{.HostConfig.RestartPolicy.Name}}' "$(dc ps -q "$svc")")
  test "$policy" = "unless-stopped" || { echo "$svc restart policy: $policy"; exit 1; }
done
test "$(dc port app 3000)" = "127.0.0.1:${PORT}" || { echo "app port: $(dc port app 3000)"; exit 1; }
echo "db and app: restart unless-stopped; app published on 127.0.0.1:${PORT} only"
dc restart app
dc up -d --wait app
expect_live
echo "app answers after a container restart"
# From here on the app container must not change: readiness has to recover without restarting it.
app_id=$(dc ps -q app)

echo "== migrations from another working directory (F-03)"
out=$(dc --profile tools run --rm -w /tmp migrate node /app/scripts/migrate.mjs 2>&1)
echo "$out"
echo "$out" | grep -q "migrations: up to date"

echo "== database readiness"
expect_db 200 '{"status":"ok"}'

echo "== frozen database: connections and queries hang (slow query / slow connection)"
dc pause db
expect_db 503 '{"status":"unavailable"}'
expect_live
dc unpause db
wait_db_ok

echo "== persistence across db container recreation (F-01)"
marker="smoke-$(date +%s)"
psql "CREATE TABLE IF NOT EXISTS smoke_persistence (marker text PRIMARY KEY)"
psql "INSERT INTO smoke_persistence VALUES ('${marker}')"
business_id=$(psql "INSERT INTO contacts (display_name) VALUES ('[syn] ${marker}') RETURNING id" | head -1)
followup_id=$(psql "WITH o AS (INSERT INTO opportunities (contact_id, title, next_contact_at) VALUES ('${business_id}', '[syn] ${marker}', now() + interval '1 day') RETURNING id)
  INSERT INTO activities (opportunity_id, kind, type, body) SELECT id, 'manual', 'llamada', '[syn] ${marker}' FROM o RETURNING opportunity_id" | head -1)
old_db_id=$(dc ps -q db)
dc rm -sf db

echo "== database removed"
expect_db 503 '{"status":"unavailable"}'
expect_live

dc up -d --wait db
new_db_id=$(dc ps -q db)
test -n "$new_db_id"
test "$new_db_id" != "$old_db_id"
echo "db container recreated: ${old_db_id%"${old_db_id#????????????}"} -> ${new_db_id%"${new_db_id#????????????}"}"
found=$(psql "SELECT marker FROM smoke_persistence WHERE marker = '${marker}'")
test "$found" = "$marker"
echo "persisted: $found"
test "$(psql "SELECT display_name FROM contacts WHERE id = '${business_id}'")" = "[syn] ${marker}"
echo "business row persisted: contacts ${business_id}"
test "$(psql "SELECT count(*) FROM opportunities o JOIN activities a ON a.opportunity_id = o.id WHERE o.id = '${followup_id}' AND o.next_contact_at IS NOT NULL AND a.type = 'llamada'")" = "1"
echo "follow-up persisted: opportunities ${followup_id}"

echo "== readiness recovers without restarting the app"
wait_db_ok
test "$(dc ps -q app)" = "$app_id"
expect_live

echo "== backup (pg_dump custom, SHA-256, pg_restore --list)"
source_fp=$(COMPOSE_PROJECT="$PROJECT" ./scripts/db-fingerprint.sh)
COMPOSE_PROJECT="$PROJECT" ./scripts/backup.sh "$BACKUP_DIR"
dump=$(ls "$BACKUP_DIR"/crm-*.dump)
test "$(stat -c '%a' "$dump" 2>/dev/null || stat -f '%Lp' "$dump")" = "600"
echo "backup file permissions: 600"

echo "== restore into a new, empty database (another compose project)"
dr up -d --wait db
restore_out=$(COMPOSE_PROJECT="$RESTORE_PROJECT" ./scripts/restore.sh "$dump")
printf '%s\n' "$restore_out"
printf '%s\n' "$restore_out" | grep "roles required by the archive exist:" | grep -q "crm_app" \
  && printf '%s\n' "$restore_out" | grep "roles required by the archive exist:" | grep -q "crm_owner" \
  || { echo "role check did not list crm_app and crm_owner"; exit 1; }
restored_fp=$(COMPOSE_PROJECT="$RESTORE_PROJECT" ./scripts/db-fingerprint.sh)
test "$source_fp" = "$restored_fp" || { echo "fingerprints differ"; printf '%s\n' "$source_fp" > "$BACKUP_DIR/a"; printf '%s\n' "$restored_fp" > "$BACKUP_DIR/b"; diff "$BACKUP_DIR/a" "$BACKUP_DIR/b" || true; exit 1; }
echo "restored data identical to the source: $(printf '%s\n' "$restored_fp" | wc -l | tr -d ' ') tables"
test "$(rpsql "SELECT count(*) FROM contacts WHERE id = '${business_id}'" crm_app)" = "1"
test "$(rpsql "SELECT count(*) FROM pg_trigger WHERE tgname IN ('activities_immutable', 'activities_no_truncate') AND tgenabled <> 'D'")" = "2"
echo "restored: owners and grants (crm_app reads), activities triggers enabled"
APP_PORT="$RESTORE_PORT" dr up -d --wait app
test "$(curl -sS -m 10 "http://localhost:${RESTORE_PORT}/api/health/db")" = '{"status":"ok"}'
echo "app on the restored database: /api/health/db 200"

echo "== restore refuses a non-empty target and a modified archive"
if COMPOSE_PROJECT="$RESTORE_PROJECT" ./scripts/restore.sh "$dump" >/dev/null 2>&1; then echo "restore over data was not refused"; exit 1; fi
echo "restore over existing data: refused"
cp "$dump" "$BACKUP_DIR/tampered.dump"
printf 'x' >> "$BACKUP_DIR/tampered.dump"
sed "s/$(basename "$dump")/tampered.dump/" "$dump.sha256" > "$BACKUP_DIR/tampered.dump.sha256"
dr down -v >/dev/null 2>&1
dr up -d --wait db
if COMPOSE_PROJECT="$RESTORE_PROJECT" ./scripts/restore.sh "$BACKUP_DIR/tampered.dump" >/dev/null 2>&1; then echo "tampered archive was not refused"; exit 1; fi
echo "modified archive (SHA-256 mismatch): refused"
rpsql "DROP ROLE crm_app" >/dev/null
if out=$(COMPOSE_PROJECT="$RESTORE_PROJECT" ./scripts/restore.sh "$dump" 2>&1); then echo "restore without crm_app was not refused"; exit 1; fi
echo "$out" | grep -q "roles needed by the archive are missing in the target: crm_app" || { echo "unexpected: $out"; exit 1; }
test "$(rpsql "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public'")" = "0"
echo "target without a role the archive needs: refused before restoring anything"

echo "SMOKE: PASS"
