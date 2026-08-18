#!/usr/bin/env bash
# Helper for Caliber follow-up probes AFTER a new graded submission.
# Requires a WEB session JWT (not the MCP token).
#
# Usage:
#   export CALIBER_WEB_TOKEN='...'   # from browser Authorization header
#   ./scripts/probe_flow.sh <submissionId> start
#   ./scripts/probe_flow.sh <submissionId> status
#
# Answering must be done in the Caliber UI (or via probe/answer with real
# browser keystroke telemetry). This script only starts/checks status —
# it will not forge keystroke/automation payloads.
set -euo pipefail
API="${CALIBER_API_URL:-https://caliber.antiers.work}/api/v1"
TOKEN="${CALIBER_WEB_TOKEN:?set CALIBER_WEB_TOKEN to your browser Bearer token}"
SID="${1:?submissionId}"
CMD="${2:-status}"
UA='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Safari/537.36'

auth=(-H "Authorization: Bearer $TOKEN" -H "Accept: application/json" -H "User-Agent: $UA")

case "$CMD" in
  status)
    curl -sS "${auth[@]}" "$API/submissions/$SID" | python3 -c "
import sys,json
d=json.load(sys.stdin).get('data') or {}
print('composite', d.get('compositeScore'), 'probeScore', d.get('probeScore'), 'final', d.get('finalScore'))
print('probeState', d.get('probeState'), 'transcript_len', len(d.get('probeTranscript') or []))
"
    ;;
  start)
    # checkpoint.heldMs must be >= 900 (UI hold ~1s)
    curl -sS "${auth[@]}" -H "Content-Type: application/json" \
      -X POST --data '{"checkpoint":{"heldMs":950}}' \
      "$API/submissions/$SID/probe/start" | python3 -m json.tool
    ;;
  *)
    echo "usage: $0 <submissionId> status|start" >&2
    exit 2
    ;;
esac
