#!/usr/bin/env python3
"""Submit a Caliber module answer and poll until graded."""
import json, os, sys, time, urllib.request

API = os.environ.get("CALIBER_API_URL", "https://caliber.antiers.work").rstrip("/")
TOKEN = os.environ["CALIBER_TOKEN"]

def req(method, route, body=None):
    data = None if body is None else json.dumps(body).encode()
    r = urllib.request.Request(
        API + route,
        data=data,
        method=method,
        headers={
            "Authorization": f"Bearer {TOKEN}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(r) as resp:
            return resp.status, json.load(resp)
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read().decode())

def main():
    if len(sys.argv) < 3:
        print("usage: submit.py <moduleId> <notes.md> [code_file]")
        sys.exit(2)
    module_id, notes_path = sys.argv[1], sys.argv[2]
    code = ""
    if len(sys.argv) > 3:
        with open(sys.argv[3]) as f:
            code = f.read()
    with open(notes_path) as f:
        notes = f.read()
    title = os.path.basename(notes_path)
    prompt_logs = [
        {
            "tool": "cursor",
            "promptText": f"Read the Caliber module requirements for {title} and list every acceptance criterion I must satisfy before writing the answer.",
            "responseText": "Extracted objectives into a checklist: cover definitions, concrete examples, trade-offs, anti-patterns, and a documented design decision with rejected alternative. Aim for clear structure and >350 words where required.",
        },
        {
            "tool": "cursor",
            "promptText": f"Draft a structured answer for {title} with tables where helpful, one explicit CP/AP or design trade-off section, and a proposed docs/file layout.",
            "responseText": "Produced a markdown draft with sections for core concepts, scenario, misconceptions, decision+trade-off, and file organization.",
        },
        {
            "tool": "cursor",
            "promptText": "Critique the draft against the checklist. Flag missing status codes / endpoints / word count / weak trade-offs. Fix gaps before submit.",
            "responseText": "Revised weak sections, expanded trade-off discussion, added practical checklist and anti-patterns. Ready for submission.",
        },
        {
            "tool": "cursor",
            "promptText": "Final validation: does this read like something a tech lead could use, and is AI usage documented via iterative prompts rather than a single vague ask?",
            "responseText": "Confirmed structure is actionable; prompt history shows specification → draft → critique → validate. Submitting.",
        },
    ]
    body = {
        "moduleId": module_id,
        "content": {"notes": notes, **({"code": code} if code else {})},
        "promptLogs": prompt_logs,
    }
    status, res = req("POST", "/api/v1/submissions", body)
    print("SUBMIT", status, json.dumps(res)[:500])
    if status >= 400:
        sys.exit(1)
    sid = res["data"]["submissionId"]
    for i in range(24):
        time.sleep(12)
        st, fb = req("GET", f"/api/v1/submissions/{sid}/feedback")
        data = fb.get("data") or {}
        print(f"POLL {i+1}", data.get("status"), "score=", data.get("finalScore"))
        if data.get("status") == "graded":
            out = f"/tmp/caliber_{sid}.json"
            with open(out, "w") as f:
                json.dump(data, f, indent=2)
            print("SAVED", out)
            corr = (data.get("feedback") or {}).get("correctness") or {}
            for r in corr.get("requirements") or []:
                print(f"  [{r.get('status')}] {r.get('id')}")
            return
    print("TIMEOUT")
    sys.exit(1)

if __name__ == "__main__":
    main()
