#!/usr/bin/env bash
# Usage: ci-nightly-gate.sh <sha>. Nightly (schedule) gate for the ci workflow; prints code=… for $GITHUB_OUTPUT.
# Asks the GitHub Actions API for the head commit of the last *successful* scheduled ci run on main. Only success counts,
# so a failed or cancelled night is retried with the same commit. Same commit, or only documentation changed since
# that commit (scripts/ci-changes.sh, the same filter as pull requests) → code=false (no job beyond `changes` starts).
# Code changed, no previous run, API error, a commit missing from the clone or an unexpected answer → full battery.
# A skipped night is also a successful run: the next night diffs from it, and everything it skipped was documentation.
# Needs GH_TOKEN with actions:read, GH_REPO (owner/name) and full history; the run in progress is never "success".
set -uo pipefail

sha="${1:-}"
full() { echo "nightly: $1 → full battery" >&2; printf 'code=true\n'; exit 0; }
skip() { echo "nightly: $1 → skip" >&2; printf 'code=false\n'; exit 0; }

[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || full "no current commit"
tested="$(gh api "repos/${GH_REPO:-}/actions/workflows/ci.yml/runs?event=schedule&branch=main&status=success&per_page=1" \
  --jq '.workflow_runs[0].head_sha // ""' 2>/dev/null)" || full "could not query the last successful nightly run"
[[ "$tested" =~ ^[0-9a-f]{40}$ ]] || full "no successful nightly run on record"
[[ "$tested" == "$sha" ]] && skip "main is still ${sha:0:12}, already tested by a successful nightly run"

changed="$("$(dirname "$0")/ci-changes.sh" "$tested" "$sha" 2>/dev/null)" || full "could not diff ${tested:0:12}..${sha:0:12}"
[[ "$changed" == "code=false" ]] && skip "only documentation changed since ${tested:0:12}"
full "code changed from ${tested:0:12} to ${sha:0:12}"
