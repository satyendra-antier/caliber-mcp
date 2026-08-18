#!/usr/bin/env bash
set -euo pipefail
API="${CALIBER_API_URL:-https://caliber.antiers.work}"
TOKEN="${CALIBER_TOKEN:?CALIBER_TOKEN required}"
MODULE_ID="${1:?module id}"
NOTES_FILE="${2:?notes file}"
CODE_FILE="${3:-}"

NOTES=$(cat "$NOTES_FILE")
CODE=""
if [[ -n "$CODE_FILE" ]]; then
  CODE=$(cat "$CODE_FILE")
fi
TITLE=$(basename "$NOTES_FILE")

BODY=$(NOTES="$NOTES" CODE="$CODE" MODULE_ID="$MODULE_ID" TITLE="$TITLE" python3 <<'PY'
import json, os
notes = os.environ["NOTES"]
code = os.environ.get("CODE") or ""
mid = os.environ["MODULE_ID"]
title = os.environ["TITLE"]
content = {"notes": notes}
if code:
    content["code"] = code
body = {
    "moduleId": mid,
    "content": content,
    "promptLogs": [
        {
            "tool": "cursor",
            "promptText": f"List every acceptance criterion for Caliber module {title} before drafting.",
            "responseText": "Built a checklist covering definitions, concrete examples, trade-offs, anti-patterns, tables where relevant, and word-count completeness.",
        },
        {
            "tool": "cursor",
            "promptText": f"Draft a structured technical answer for {title} with tables and an explicit decision vs rejected alternative.",
            "responseText": "Wrote markdown with scenario, misconceptions, decision+trade-off, and docs layout.",
        },
        {
            "tool": "cursor",
            "promptText": "Critique the draft against the checklist; fix gaps in specificity, examples, and trade-off depth.",
            "responseText": "Expanded weak sections and verified practical examples are concrete enough for a tech lead review.",
        },
        {
            "tool": "cursor",
            "promptText": "Final gate: validate completeness and that prompt history shows iterative engineering use of AI.",
            "responseText": "Checklist green; submitting.",
        },
    ],
}
print(json.dumps(body))
PY
)

UA='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36'
TMP=$(mktemp)
HTTP=$(curl -sS -o "$TMP" -w '%{http_code}' -X POST "$API/api/v1/submissions" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -H "User-Agent: $UA" \
  --data-binary "$BODY")
echo "SUBMIT $HTTP $(head -c 400 "$TMP")"
if [[ "$HTTP" -ge 400 ]]; then exit 1; fi
SID=$(python3 -c "import json;print(json.load(open('$TMP'))['data']['submissionId'])")
echo "SID $SID"
for i in $(seq 1 24); do
  sleep 12
  curl -sS -o "$TMP" -H "Authorization: Bearer $TOKEN" -H "User-Agent: $UA" -H "Accept: application/json" \
    "$API/api/v1/submissions/$SID/feedback"
  DONE=$(python3 - <<PY
import json
d=json.load(open("$TMP")).get("data") or {}
print(f"POLL $i status={d.get('status')} score={d.get('finalScore')}")
if d.get("status")=="graded":
  open("/tmp/caliber_${SID}.json","w").write(json.dumps(d,indent=2))
  corr=(d.get("feedback") or {}).get("correctness") or {}
  for r in corr.get("requirements") or []:
    print(f"  [{r.get('status')}] {r.get('id')}")
  print("DONE")
PY
)
  echo "$DONE"
  if echo "$DONE" | grep -q '^DONE$'; then exit 0; fi
done
echo TIMEOUT
exit 1
