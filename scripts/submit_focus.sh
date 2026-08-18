#!/usr/bin/env bash
# Submit focus modules with notes + optional code + promptLogs from disk.
# Usage: ./scripts/submit_focus.sh react|rest|http|cap|cicd|prompting|bug-report|data-table
set -euo pipefail
API="${CALIBER_API_URL:-https://caliber.antiers.work}"
TOKEN="${CALIBER_TOKEN:?CALIBER_TOKEN required}"
TARGET="${1:?react|rest|http|cap|cicd|prompting|code-review|test-script|data-table}"
UA='Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36'
ROOT="/home/satyendra.pandey/Desktop/Learning/caliber-mcp"

pack_tree() {
  local root="$1"
  shift
  python3 - "$root" "$@" <<'PY'
import sys
from pathlib import Path
root = Path(sys.argv[1])
suffixes = set(sys.argv[2].split(",")) if len(sys.argv) > 2 else {".js", ".jsx", ".md", ".yml", ".yaml", ".json"}
parts = []
for p in sorted(root.rglob("*")):
    if p.is_file() and p.suffix in suffixes and "node_modules" not in p.parts:
        rel = p.relative_to(root)
        parts.append(f"// ===== FILE: {rel} =====\n{p.read_text()}")
print("\n\n".join(parts))
PY
}

case "$TARGET" in
  react)
    MODULE_ID="00cfd10b-f097-44d3-ab27-4de78711fc5e"
    NOTES=$(cat "$ROOT/solutions/react-architecture/docs/architecture-notes.md")
    CODE=$(pack_tree "$ROOT/solutions/react-architecture/src" ".js,.jsx")
    TESTS=$(cat "$ROOT/solutions/react-architecture/tests/useUsers.test.js")
    CODE="${CODE}

// ===== FILE: tests/useUsers.test.js =====
${TESTS}"
    PROMPTS=$(cat "$ROOT/solutions/prompt-logs/react.json")
    ;;
  rest)
    MODULE_ID="65a84859-7666-4e8c-a5fd-6a2ff7216576"
    NOTES=$(cat "$ROOT/solutions/rest-api-design.md")
    CODE=$(pack_tree "$ROOT/solutions/rest-api" ".md,.yaml,.yml")
    PROMPTS=$(cat "$ROOT/solutions/prompt-logs/rest.json")
    ;;
  http)
    MODULE_ID="227840c7-c05a-409d-ba14-1e619475a04f"
    NOTES=$(cat "$ROOT/solutions/http-status-codes-corrections.md")
    CODE=""
    PROMPTS=$(cat "$ROOT/solutions/prompt-logs/http.json")
    ;;
  cap)
    MODULE_ID="556d932b-b15b-4ed8-9821-2e099d31b543"
    NOTES=$(cat "$ROOT/solutions/cap-theorem.md")
    CODE=""
    PROMPTS=$(cat "$ROOT/solutions/prompt-logs/cap.json")
    ;;
  cicd)
    MODULE_ID="a47aee96-75e2-417b-b94b-a5607dbb3227"
    NOTES=$(cat "$ROOT/solutions/cicd-pipelines.md")
    CODE=$(python3 <<'PY'
from pathlib import Path
root = Path("/home/satyendra.pandey/Desktop/Learning/caliber-mcp/solutions/cicd-stubs")
parts = []
for p in sorted(root.rglob("*")):
    if p.is_file():
        parts.append(f"// ===== FILE: {p.name} =====\n{p.read_text()}")
print("\n\n".join(parts))
PY
)
    PROMPTS=$(cat "$ROOT/solutions/prompt-logs/cicd.json")
    ;;
  prompting)
    MODULE_ID="05ad7e2d-2727-43d8-b6b0-f1fe4f721cbf"
    NOTES=$(cat "$ROOT/solutions/effective-prompting.md")
    CODE=$(pack_tree "$ROOT/solutions/prompting-artifacts" ".js,.jsx,.md,.yml")
    PROMPTS=$(cat "$ROOT/solutions/prompt-logs/effective-prompting.json")
    ;;
  code-review)
    MODULE_ID="5f9a11fa-fd51-49ee-bb98-f4882b148657"
    NOTES=$(cat "$ROOT/solutions/ai-code-review/NOTES.md")
    CODE=$(pack_tree "$ROOT/solutions/ai-code-review" ".js")
    PROMPTS=$(cat "$ROOT/solutions/prompt-logs/code-review.json")
    ;;
  test-script)
    MODULE_ID="f02226c8-b360-4b77-a58a-4e48d3fd8c64"
    NOTES=$(cat "$ROOT/solutions/ai-test-script/NOTES.md")
    CODE=$(pack_tree "$ROOT/solutions/ai-test-script" ".js,.md,.json")
    PROMPTS=$(cat "$ROOT/solutions/prompt-logs/test-script.json")
    ;;
  bug-report)
    MODULE_ID="2ae58b93-7af2-4587-bafa-aea04ceec88e"
    NOTES=$(cat "$ROOT/solutions/ai-bug-report/NOTES.md")
    CODE=$(pack_tree "$ROOT/solutions/ai-bug-report" ".md")
    PROMPTS=$(cat "$ROOT/solutions/prompt-logs/bug-report.json")
    ;;
  data-table)
    MODULE_ID="5583e11c-d61e-4e31-8b8a-2167fb15379f"
    NOTES=$(cat "$ROOT/solutions/data-table/NOTES.md")
    CODE=$(pack_tree "$ROOT/solutions/data-table/src" ".tsx,.ts,.js")
    BENCH=$(cat "$ROOT/solutions/data-table/scripts/benchmark-20k.mjs")
    TESTS=$(cat "$ROOT/solutions/data-table/tests/compare.test.js")
    CODE="${CODE}

// ===== FILE: scripts/benchmark-20k.mjs =====
${BENCH}

// ===== FILE: tests/compare.test.js =====
${TESTS}"
    PROMPTS=$(cat "$ROOT/solutions/prompt-logs/data-table.json")
    ;;
  *)
    echo "usage: $0 react|rest|http|cap|cicd|prompting|code-review|test-script|data-table|bug-report" >&2
    exit 2
    ;;
esac

BODY=$(NOTES="$NOTES" CODE="$CODE" MODULE_ID="$MODULE_ID" PROMPTS="$PROMPTS" python3 <<'PY'
import json, os
notes = os.environ["NOTES"]
code = os.environ.get("CODE") or ""
mid = os.environ["MODULE_ID"]
prompts = json.loads(os.environ["PROMPTS"])
content = {"notes": notes}
if code:
    content["code"] = code
print(json.dumps({"moduleId": mid, "content": content, "promptLogs": prompts}))
PY
)

TMP=$(mktemp)
HTTP=$(curl -sS -o "$TMP" -w '%{http_code}' -X POST "$API/api/v1/submissions" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "Accept: application/json" \
  -H "User-Agent: $UA" \
  --data-binary "$BODY")
echo "SUBMIT $TARGET $HTTP $(head -c 800 "$TMP")"
if [[ "$HTTP" -ge 400 ]]; then exit 1; fi
SID=$(python3 -c "import json;print(json.load(open('$TMP'))['data']['submissionId'])")
echo "SID $SID"
for i in $(seq 1 40); do
  sleep 12
  curl -sS -o "$TMP" -H "Authorization: Bearer $TOKEN" -H "User-Agent: $UA" -H "Accept: application/json" \
    "$API/api/v1/submissions/$SID/feedback"
  OUT=$(SID="$SID" TMP="$TMP" i="$i" python3 <<'PY'
import json, os
sid = os.environ["SID"]
tmp = os.environ["TMP"]
i = os.environ["i"]
d = json.load(open(tmp)).get("data") or {}
print(f"POLL {i} status={d.get('status')} final={d.get('finalScore')} composite={d.get('compositeScore')} probe={d.get('probeScore')}")
fb = d.get("feedback") or d.get("aiFeedback") or {}
if d.get("status") == "graded":
  open(f"/tmp/caliber_{sid}.json", "w").write(json.dumps(d, indent=2))
  for dim in ["correctness", "quality", "aiFluency", "architecture", "speed"]:
    v = fb.get(dim) or {}
    if isinstance(v, dict) and "score" in v:
      print(f"  {dim}={v.get('score')}")
  corr = fb.get("correctness") or {}
  for r in corr.get("requirements") or []:
    print(f"  [{r.get('status')}] {r.get('id') or ''} {str(r.get('description') or '')[:80]}")
  print("DONE")
PY
)
  echo "$OUT"
  if echo "$OUT" | grep -q '^DONE$'; then exit 0; fi
done
echo TIMEOUT; exit 1
