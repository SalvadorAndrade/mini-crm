#!/usr/bin/env bash
# Usage: ci-changes.sh <base> [head]. Decides whether app/Compose CI jobs must run. Prints code=true|false.
# code: documentation only (*.md anywhere, or docs/** except the versioned SQL that CI applies) → false.
# An unknown base or an empty diff → code=true: when in doubt, run the app and Compose checks.
set -euo pipefail

base="${1:-}"
head="${2:-HEAD}"
if [[ -z "$base" || "$base" =~ ^0+$ ]] || ! git cat-file -e "$base^{commit}" 2>/dev/null; then
  printf 'code=true\n'
  exit 0
fi

files="$(git diff --name-only "$base" "$head")"
if [[ -z "$files" ]]; then
  printf 'code=true\n'
  exit 0
fi

code=false
while IFS= read -r f; do
  case "$f" in
    docs/*.sql) code=true ;;
    *.md | docs/*) ;;
    *) code=true ;;
  esac
done <<< "$files"

echo "code=$code"
