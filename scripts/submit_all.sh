#!/usr/bin/env bash
# Submit all improved L0 modules in sequence. Stops on PROBES_PENDING or first error.
# Usage: CALIBER_TOKEN=... ./scripts/submit_all.sh
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ -z "${CALIBER_TOKEN:-}" ]]; then
  echo "CALIBER_TOKEN required (Profile → Settings → MCP token, or .cursor/mcp.json)" >&2
  exit 1
fi

TARGETS=(
  bug-report
  data-table
  prompting
  cap
  rest
  react
  code-review
)

echo "=== Caliber batch submit: ${#TARGETS[@]} modules ==="
for t in "${TARGETS[@]}"; do
  echo ""
  echo ">>> Submitting: $t"
  if ! ./scripts/submit_focus.sh "$t"; then
    echo "FAILED on $t — stopping batch." >&2
    exit 1
  fi
  echo ">>> Done: $t"
  sleep 3
done

echo ""
echo "=== Batch complete ==="
echo "Skipped (already passing / no local redo): http, cicd, test-script"
echo "All improved modules submitted."
