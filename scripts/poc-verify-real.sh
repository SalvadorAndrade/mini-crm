#!/usr/bin/env sh
# Read-only HTTP checks of a deployed PoC (Workers URL or Docker on localhost). No credentials, no writes.
# Usage: scripts/poc-verify-real.sh https://<worker>.workers.dev
set -eu
BASE="${1:?usage: poc-verify-real.sh <base-url>}"
fail=0
check() { if eval "$2"; then echo "PASS  $1"; else echo "FAIL  $1"; fail=1; fi; }

h=$(mktemp); b=$(mktemp)
get() { curl -sS -m 10 -D "$h" -o "$b" -w '%{http_code} %{time_total}' "$BASE$1"; }

out=$(get /); check "/ -> 200 ($out)" '[ "${out% *}" = 200 ]'
check "/ X-Robots-Tag noindex" 'grep -qi "^x-robots-tag:.*noindex" "$h"'
check "/ no X-Powered-By" '! grep -qi "^x-powered-by" "$h"'

out=$(get /api/health); check "/api/health -> 200 {\"status\":\"ok\"} ($out)" '[ "${out% *}" = 200 ] && [ "$(cat "$b")" = "{\"status\":\"ok\"}" ]'
out=$(get /api/health/db); check "/api/health/db -> 200 {\"status\":\"ok\"} ($out)" '[ "${out% *}" = 200 ] && [ "$(cat "$b")" = "{\"status\":\"ok\"}" ]'

out=$(get /app); check "/app without session -> 307 to /login ($out)" '[ "${out% *}" = 307 ] && grep -qi "^location:.*/login" "$h"'
out=$(get /login); check "/login -> 200 ($out)" '[ "${out% *}" = 200 ]'
check "/login exposes no internals" '! grep -qiE "postgres(ql)?://|DATABASE_URL|sb_secret_|service_role|hyperdrive" "$b"'
out=$(get /signup); check "/signup -> 200 ($out)" '[ "${out% *}" = 200 ]'
out=$(get /forgot-password); check "/forgot-password -> 200 ($out)" '[ "${out% *}" = 200 ]'
out=$(get /set-password); check "/set-password without session -> 307 to /login ($out)" '[ "${out% *}" = 307 ] && grep -qi "^location:.*/login" "$h"'

out=$(get "/auth/confirm?code=forged")
check "email link return GET only renders the confirm button, no code is exchanged ($out)" '[ "${out% *}" = 200 ] && grep -q "Continuar" "$b"'

rm -f "$h" "$b"
[ "$fail" = 0 ] && echo "VERIFY: PASS" || { echo "VERIFY: FAIL"; exit 1; }
