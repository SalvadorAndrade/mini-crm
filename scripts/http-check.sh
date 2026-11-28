#!/usr/bin/env bash
# Read-only HTTP check of the Mini CRM: one GET per path against a fixed origin, no body sent, no redirects followed,
# no ~/.curlrc. Prints "<path> <status>" plus "-> <Location>" on redirects and the body of /api/health* (max 200 chars).
# Usage: scripts/http-check.sh <render|local> <path> [<path> ...]   (1–10 paths, e.g. /api/health /app/seguimientos)
set -euo pipefail

usage() { echo "usage: $0 <render|local> <path> [<path> ...]  (1-10 paths, each /[A-Za-z0-9/_.-]* with optional ?[A-Za-z0-9=&/_.-]*)" >&2; exit 2; }

case "${1:-}" in
  render) BASE="https://crm.example.test" ;;
  local) BASE="http://localhost:3000" ;;
  *) usage ;;
esac
shift
[ "$#" -ge 1 ] && [ "$#" -le 10 ] || usage

# Validate every argument before sending anything: absolute path, safe characters, no "..", no "//", no options.
for path in "$@"; do
  if [[ ! "$path" =~ ^/[A-Za-z0-9/_.-]*(\?[A-Za-z0-9=\&/_.-]*)?$ ]] || [[ "$path" == *..* ]] || [[ "$path" == *//* ]]; then
    echo "http-check: invalid path: $path" >&2
    exit 2
  fi
done

for path in "$@"; do
  out="$(curl -q --silent --show-error --max-time 60 --proto '=https,http' --max-redirs 0 --request GET \
    --write-out '\n%{http_code} %{redirect_url}' "${BASE}${path}")"
  meta="${out##*$'\n'}"
  body="${out%$'\n'*}"
  line="${path} ${meta%% *}"
  location="${meta#* }"
  [ -n "$location" ] && line="${line} -> ${location}"
  case "$path" in /api/health*) line="${line} ${body:0:200}" ;; esac
  echo "$line"
done
