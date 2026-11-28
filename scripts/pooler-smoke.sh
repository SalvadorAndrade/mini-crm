#!/usr/bin/env sh
# Readiness through a local transaction-mode pgbouncer with DB_PREPARE=false (D-001-4, S001-AC-03).
# It reproduces the pooling mode, not Supabase's Supavisor: the evaluation environment is still verified after deploy.
# Local only: throwaway credentials and a dedicated compose project.
set -eu

# Throwaway passwords generated per run (compose.yaml has no defaults); the shell environment wins over a local .env.
for name in POSTGRES_PASSWORD CRM_OWNER_PASSWORD CRM_APP_PASSWORD; do export "$name=$(openssl rand -hex 24)"; done

PROJECT="${POOLER_SMOKE_PROJECT:-crm-pooler-smoke}"
PORT="${POOLER_APP_PORT:-3301}"
export POOLER_APP_PORT="$PORT"
dc() { docker compose -p "$PROJECT" --profile pooler "$@"; }

cleanup() { dc down -v --remove-orphans >/dev/null 2>&1 || true; }
trap cleanup EXIT

echo "== build and start db, pgbouncer (transaction mode) and app-pooler"
dc up --build -d --wait app-pooler

echo "== readiness through the pooler (several requests reuse pooled server connections)"
i=0
while [ "$i" -lt 5 ]; do
  body=$(curl -fsS -m 5 "http://localhost:${PORT}/api/health/db")
  test "$body" = '{"status":"ok"}'
  i=$((i + 1))
done
echo "/api/health/db -> 200 x5: $body"

test "$(dc exec -T pgbouncer sh -c 'grep -E "^pool_mode" /etc/pgbouncer/pgbouncer.ini')" = "pool_mode = transaction"
echo "pgbouncer pool_mode = transaction"

echo "POOLER SMOKE: PASS"
