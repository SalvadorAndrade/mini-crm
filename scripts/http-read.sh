#!/usr/bin/env bash
# Read-only HTTP client for development lookups: exactly one GET (default) or HEAD against an allowlisted host.
# Never sends a body, never follows redirects, ignores ~/.curlrc, no URL globbing. The only credential it can attach
# is the n8n API key, read from a fixed local file (never printed, never on argv), and only to the n8n API.
# Usage: scripts/http-read.sh [--head] [--auth n8n] [--out <file under ${TMPDIR:-/tmp}/mini-crm/>] <url>
# Prints the body (GET) or the response headers (HEAD) on stdout and "http-read: <METHOD> <status>" on stderr.
set -euo pipefail

usage() { echo "usage: $0 [--head] [--auth n8n] [--out <file under ${TMPDIR:-/tmp}/mini-crm/>] <https-url>" >&2; exit 2; }
fail() { echo "http-read: $*" >&2; exit 2; }

# Exact-host allowlist entry. Set it only to the trusted n8n instance that owns the API key.
N8N_ALLOWED_HOST="${N8N_ALLOWED_HOST:-n8n.example.test}"
N8N_KEY_FILE="${HOME}/.config/mini-crm/n8n-api-key"
OUT_ROOT="${TMPDIR:-/tmp}/mini-crm/"

method="GET"
auth=""
out=""
while [ "$#" -gt 1 ]; do
  case "$1" in
    --head) method="HEAD"; shift ;;
    --auth) [ "${2:-}" = "n8n" ] || fail "only '--auth n8n' is supported"; auth="n8n"; shift 2 ;;
    --out) out="${2:-}"; shift 2 ;;
    *) usage ;;
  esac
done
[ "$#" -eq 1 ] || usage
url="$1"

# scheme://host[:port]/path[?query] with a conservative character set: no spaces, quotes, "@", "#", "\" or globs.
if [[ ! "$url" =~ ^(https|http)://([a-z0-9.-]+)(:[0-9]{1,5})?(/[A-Za-z0-9/_.~%:,+=-]*)?(\?[A-Za-z0-9/_.~%:,+=\&-]*)?$ ]]; then
  fail "invalid url"
fi
scheme="${BASH_REMATCH[1]}"
host="${BASH_REMATCH[2]}"
port="${BASH_REMATCH[3]}"
path="${BASH_REMATCH[4]:-/}"
[[ "$url" == *..* ]] && fail "invalid url (..)"
# "//" anywhere after the scheme: no empty path segments and no URL embedded in the query.
[[ "${url#*://}" == *//* ]] && fail "invalid url (//)"

case "$host" in
  "$N8N_ALLOWED_HOST" | api.crisp.chat | api.render.com | crm.example.test | api.supabase.com | supabase.example.test) proto="=https"
    { [ "$scheme" = "https" ] && [ -z "$port" ]; } || fail "only https on the default port for $host" ;;
  localhost | 127.0.0.1) proto="=http,https" ;;
  *) fail "host not allowed: $host" ;;
esac

headers=()
if [ "$auth" = "n8n" ]; then
  [ "$scheme" = "https" ] && [ -z "$port" ] || fail "--auth n8n requires https on the default port"
  [ "$host" = "$N8N_ALLOWED_HOST" ] && [[ "$path" == /api/v1/* ]] || fail "--auth n8n only applies to the configured n8n host under /api/v1/"
  [ -f "$N8N_KEY_FILE" ] && [ -O "$N8N_KEY_FILE" ] || fail "n8n key file missing or not owned by you"
  [ -n "$(find "$N8N_KEY_FILE" -prune -perm 0600)" ] || fail "n8n key file must have mode 600"
  key="$(tr -d '\r\n' <"$N8N_KEY_FILE")"
  [ -n "$key" ] || fail "n8n key file is empty"
  # Header via a file descriptor so the key never appears in the process list or in the command line.
  exec 3< <(printf 'X-N8N-API-KEY: %s\n' "$key")
  unset key
  headers=(--header @/dev/fd/3)
fi

out_args=()
if [ -n "$out" ]; then
  [[ "$out" == "$OUT_ROOT"* ]] && [[ "$out" != *..* ]] || fail "--out must be a file under $OUT_ROOT"
  umask 077
  out_args=(--output "$out")
fi

if [ "$method" = "HEAD" ]; then
  mode=(--head)
else
  mode=(--request GET)
fi

exec curl -q --silent --show-error --globoff --max-time 60 --max-filesize 20000000 --proto "$proto" --max-redirs 0 \
  "${mode[@]}" ${headers[@]+"${headers[@]}"} ${out_args[@]+"${out_args[@]}"} \
  --write-out "%{stderr}\nhttp-read: ${method} %{http_code} %{redirect_url}\n" "$url"
