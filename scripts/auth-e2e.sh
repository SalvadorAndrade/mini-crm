#!/usr/bin/env sh
# Auth E2E on Docker Compose with a disposable local Supabase stack (Auth, Mailpit, PostgreSQL).
set -eu
TARGET="${1:-docker}"
test "$TARGET" = docker || { echo "usage: auth-e2e.sh docker"; exit 2; }
SUPABASE=./node_modules/.bin/supabase
export E2E_RUN_ID="${E2E_RUN_ID:-$(date +%s)}"
export E2E_ADMIN_DB_URL="postgresql://postgres:postgres@127.0.0.1:54322/postgres"
# Sprint 004 (D-004-12): fixtures with past dates are inserted as the application role, never as an administrator.
export E2E_APP_DB_URL="postgresql://crm_poc_app:crm_app_local_only@127.0.0.1:54322/postgres"
export E2E_SUPABASE_API="http://127.0.0.1:54321"
export E2E_MAILPIT="http://127.0.0.1:54324"
export E2E_STATE_FILE=".e2e/e2e-persist-state.json"
# The app talks to the Supabase stack, but compose.yaml still starts its db, whose passwords have no default.
for name in POSTGRES_PASSWORD CRM_OWNER_PASSWORD CRM_APP_PASSWORD; do export "$name=$(openssl rand -hex 24)"; done
dc() { docker compose -p crm-auth-e2e -f compose.yaml -f compose.e2e.yaml "$@"; }
cleanup() { dc down --remove-orphans >/dev/null 2>&1 || true; rm -f "$E2E_STATE_FILE"; }
trap cleanup EXIT
wait_http() {
  i=0
  until curl -fsS -o /dev/null "$1"; do
    i=$((i + 1))
    test "$i" -lt 90 || { echo "timeout waiting for $1"; return 1; }
    sleep 1
  done
}
echo "== local Supabase stack (Auth, Mailpit, PostgreSQL)"
"$SUPABASE" start >/dev/null
"$SUPABASE" db reset --no-seed >/dev/null 2>&1 || "$SUPABASE" db reset >/dev/null
keys=$("$SUPABASE" status -o env)
SUPABASE_PUBLISHABLE_KEY=$(printf '%s\n' "$keys" | sed -n 's/^PUBLISHABLE_KEY="\{0,1\}\([^"]*\)"\{0,1\}$/\1/p')
E2E_SUPABASE_SECRET_KEY=$(printf '%s\n' "$keys" | sed -n 's/^SECRET_KEY="\{0,1\}\([^"]*\)"\{0,1\}$/\1/p')
test -n "$SUPABASE_PUBLISHABLE_KEY" || { echo "no publishable key from supabase status"; exit 1; }
export SUPABASE_PUBLISHABLE_KEY E2E_SUPABASE_SECRET_KEY
node scripts/supabase-local-setup.mjs
mkdir -p .e2e
PORT="${E2E_APP_PORT:-3302}"
export APP_PORT="$PORT"
export DATABASE_URL="postgres://crm_poc_app:crm_app_local_only@host.docker.internal:54322/postgres"
export SUPABASE_URL="http://host.docker.internal:54321"
BASE="http://localhost:${PORT}"
export E2E_BASE_URL="$BASE"
export APP_URL="$BASE"
echo "== start Docker app"
dc up --build --no-deps -d --wait app
wait_http "$BASE/api/health"
curl -fsS "$BASE/api/health/db"; echo
echo "== auth E2E"
E2E_PHASE=main npx playwright test e2e/auth-supabase.spec.ts
echo "== restart Docker app: sessions persist in Supabase Auth"
dc restart app
dc up --no-deps -d --wait app
wait_http "$BASE/api/health"
E2E_PHASE=after-restart npx playwright test e2e/auth-supabase.spec.ts
echo "== CRM E2E (Sprint 003): contacts, opportunities, pipeline as crm_poc_app with RLS"
E2E_PHASE=crm npx playwright test e2e/crm.spec.ts
echo "== Follow-ups E2E (Sprint 004): activities, next date, lists, closing and reopening as crm_poc_app with RLS"
E2E_PHASE=crm npx playwright test e2e/followups.spec.ts
echo "== Crisp panel E2E (Sprint 005): conversation link and AI snapshot on the opportunity detail as crm_poc_app with RLS"
E2E_PHASE=crm npx playwright test e2e/crisp-panel.spec.ts
echo "== Conversion E2E (Sprint 009): purchase in the opportunity, sales in the contact, recent ganada in the pipeline"
E2E_PHASE=crm npx playwright test e2e/conversion.spec.ts
echo "== Dashboard E2E (Sprint 011): indicators move with synthetic rows, period tabs, operation links"
E2E_PHASE=crm npx playwright test e2e/dashboard.spec.ts
echo "== Admin E2E (Sprint 012): 403 for a user, allowlist entry, deactivation and reactivation, events view"
E2E_PHASE=crm npx playwright test e2e/admin.spec.ts
echo "== Purchase review E2E (Sprint 014): Compras por validar, confirmation with captured date, rejection with reason"
E2E_PHASE=crm npx playwright test e2e/purchase-review.spec.ts
echo "== shell E2E (Sprint 002): authenticated layout, accessibility, responsive"
E2E_PHASE=shell npx playwright test e2e/shell.spec.ts
echo "AUTH E2E (docker): PASS"
