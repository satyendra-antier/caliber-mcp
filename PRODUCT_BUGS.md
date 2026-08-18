# Project Caliber — Product Bug Report

**Reporter:** satyendra.pandey@antiersolutions.com (learner, Engineering team)  
**Environment:** `https://caliber.antiers.work` · MCP token (`typ: mcp`) · Caliber MCP server  
**Date:** 2026-08-12  
**Method:** Direct HTTP API probes + MCP tools (`caliber_modules`, `caliber_module_detail`, `caliber_submit`, `caliber_score`, `caliber_feedback`, `caliber_my_scores`)

---

## Summary

While completing L0 modules via MCP, we hit several API/MCP and scoring inconsistencies. The highest-impact issues are: **Live Defense cannot be done over MCP**, **pending probes globally block all submissions**, and **Engineering assignment content is blocked on MCP** even though submit still works.

Severity key: **P0** blocks progress · **P1** wrong scores / misleading state · **P2** DX / polish

---

## P0 — Blocks learner progress

### BUG-01 — Live Defense / probes not available via MCP

| Field | Detail |
|-------|--------|
| **Where** | MCP tool surface · `GET /api/v1/probes/pending` |
| **Expected** | MCP learners can list pending follow-ups and submit probe answers (or at least see probe IDs + status). |
| **Actual** | No `caliber_probe` / `caliber_pending_probes` tool. `GET /api/v1/probes/pending` → **403 `MCP_TOKEN_SCOPE`**. Live Defense is dashboard-only. |
| **Impact** | Labs finish with `finalScore: null` / `scoreProvisional: true`. Learner must leave Cursor and use the web UI within the probe window. |
| **Repro** | 1) Submit any L0 lab via MCP. 2) Wait until graded. 3) Call MCP score/feedback — `finalScore` is null. 4) `GET /api/v1/probes/pending` with MCP token → 403. |

### BUG-02 — `PROBES_PENDING` blocks submissions to unrelated modules

| Field | Detail |
|-------|--------|
| **Where** | `POST /api/v1/submissions` |
| **Expected** | Pending lab probes should block only that lab’s resubmit (or only labs), not every module. |
| **Actual** | With 2 pending Live Defenses, submitting an unrelated **concept** module (e.g. HTTP Status Codes) returns **403 `PROBES_PENDING`**: *"You have 2 follow-up questions waiting…"*. |
| **Impact** | Cannot redo failed concepts (e.g. Effective Prompting) or start Bug Report / Data Table until probes are answered in the dashboard. |
| **Repro** | 1) Have ≥1 graded lab with probe pending. 2) `POST /api/v1/submissions` for a different concept `moduleId`. 3) Observe 403. |

### BUG-03 — Engineering assignment content blocked over MCP

| Field | Detail |
|-------|--------|
| **Where** | `GET /api/v1/modules/{id}` · MCP `caliber_module_detail` |
| **Expected** | Either full brief available over MCP for Engineering, or clear docs that briefs are dashboard-only with a documented workaround. |
| **Actual** | L0 Engineering modules return `mcpContentBlocked: true`, `content: null` (verified: HTTP, Code Review, Bug Report, Data Table). Submit via MCP still works. |
| **Impact** | Agents cannot read the assignment; learners must copy-paste briefs from the dashboard. Defeats MCP-first workflow. |
| **Repro** | `caliber_module_detail` for any Engineering L0 module → `mcpContentBlocked: true`. |

---

## P1 — Scoring / state correctness

### BUG-04 — Labs marked `passed: true` before Live Defense

| Field | Detail |
|-------|--------|
| **Where** | Module list / module detail status fields |
| **Expected** | Until probe completes, pass should be provisional only (e.g. `passed: false` or `passed: null` while `scoreProvisional: true`). |
| **Actual** | AI Code Review (`composite` 74) and AI Test Script Gen (`composite` 82): `passed: true`, `finalScore: null`, `scoreProvisional: true`. |
| **Impact** | Dashboard/API imply the lab is already passed; a weak probe can still tank `finalScore` under `round(composite × 0.6 + probe × 0.4)`. |

### BUG-05 — Domain scores credit composite before probe finalizes

| Field | Detail |
|-------|--------|
| **Where** | `GET /api/v1/users/me/scores` |
| **Expected** | Domain score should use **final** module scores (or exclude provisional labs). |
| **Actual** | Formula empirically: `sum(passed module scores) / totalModulesInDomain`, using **composite** for provisional labs. Example: ai-fluency **19.5** = (74 + 82) / 8 before either probe completed. |
| **Impact** | Domain score can over- or under-state progress relative to eventual finals. |
| **Note** | Domain math itself is consistent once you treat “score” as composite for passed modules; the bug is using pre-probe composites while `finalScore` is still null. |

### BUG-06 — Speed dimension awards 100 at 0 elapsed minutes

| Field | Detail |
|-------|--------|
| **Where** | Submission feedback `feedback.speed` |
| **Expected** | Instant / 0-minute submits should not get a perfect speed score, or speed should be N/A when timing is unreliable. |
| **Actual** | Multiple submissions show `elapsedMinutes: 0`, `speed.score: 100`. Grader prose flags the same timing as suspicious and penalizes **aiFluency** instead. |
| **Impact** | Speed is a free 100; integrity signal is inconsistently applied across dimensions. Composite formula still weights speed (~15%). |
| **Examples** | HTTP (`bcd0571b-…`), Code Review (`dfc8256a-…`), Test Script (`e9bd3931-…`). |

### BUG-07 — Module can “pass” with a correctness requirement FAIL

| Field | Detail |
|-------|--------|
| **Where** | AI grading · AI-Assisted Code Review submission `dfc8256a-0895-429a-9b62-1d00f48787fe` |
| **Expected** | Failing a core correctness requirement should prevent a passing composite, or at least document that weighted scores can still pass. |
| **Actual** | Requirement *"Corrected version of the code with all issues fixed"* = **FAIL**; still `compositeScore: 74`, module `passed: true`. |
| **Impact** | Rubric status and pass outcome disagree; learners cannot trust FAIL rows as hard gates. |

---

## P2 — API / MCP developer experience

### BUG-08 — Module query filters ignored on API

| Field | Detail |
|-------|--------|
| **Where** | `GET /api/v1/modules?track=L0` · `?level=0` · `?team=engineering` |
| **Expected** | Query params filter the list. |
| **Actual** | All three return the full set of **34** modules (filters ignored server-side). |

### BUG-09 — MCP `caliber_modules` `track` filter is wrong

| Field | Detail |
|-------|--------|
| **Where** | Local MCP server `mcp-server/src/index.js` (client-side filter after `GET /api/v1/modules`) |
| **Expected** | `track: "L0"` → modules with `level === 0` (or documented track aliases). |
| **Actual** | Filters `domainSlug` / `domain` with `.includes("l0")` → **0 modules**. |
| **Fix suggestion** | Map `L0`/`L1`/`L2` to `level`, or filter `domainSlug` only when the arg looks like a domain slug. |

### BUG-10 — MCP token cannot list submissions or load submission detail

| Field | Detail |
|-------|--------|
| **Where** | Token scope |
| **Actual (403 `MCP_TOKEN_SCOPE`)** | `GET /api/v1/submissions`, `GET /api/v1/submissions/{id}`, `GET /api/v1/users/me/submissions`, `GET /api/v1/me/scores` (wrong path alias), `GET /api/v1/probes/pending`. |
| **Works** | `GET /api/v1/modules`, `GET /api/v1/modules/{id}`, `POST /api/v1/submissions`, `GET /api/v1/submissions/{id}/feedback`, `GET /api/v1/users/me/scores`. |
| **Impact** | Agents must keep submission IDs in memory; cannot discover pending work or audit history via MCP alone. |

### BUG-11 — Undocumented 20,000-character limit per `content` field

| Field | Detail |
|-------|--------|
| **Where** | `POST /api/v1/submissions` body validation |
| **Actual** | Each field under `content` (e.g. `notes`, `code`) must be ≤ **20,000** characters. MCP tool schema/docs do not mention this. |
| **Impact** | Multi-file packs via `filePaths` concatenate into `code` and fail with `VALIDATION_ERROR` without clear guidance. |

### BUG-12 — Absolute filesystem paths embedded in MCP uploads

| Field | Detail |
|-------|--------|
| **Where** | MCP `caliber_submit` when using `filePaths` |
| **Actual** | Packaged code headers use absolute paths (e.g. `/home/…/solutions/...`). Graders sometimes flag path noise / env leakage. |
| **Fix suggestion** | Use repo-relative paths in file banners. |

### BUG-13 — Coaching unavailable on labs

| Field | Detail |
|-------|--------|
| **Where** | Lab feedback payloads |
| **Actual** | Labs often return `summaries.coaching: "Coaching unavailable"` / empty `coaching` object; concepts (e.g. HTTP) receive full coaching. |
| **Impact** | Uneven learning feedback for the modules that need defense most. |

### BUG-14 — Submission metadata flags without MCP remediation path

| Field | Detail |
|-------|--------|
| **Where** | `latestSubmission.metadata` on module detail |
| **Observed** | e.g. `reviewFlags: ["near_cutoff", "mcp_unverified"]`, `integrityScore: 100` on Code Review. |
| **Impact** | Flags are opaque over MCP; no tool to explain or clear `mcp_unverified`. |

---

## Verified scoring behavior (not bugs — reference)

Documented here so product can confirm intent vs defect:

| Rule | Observed |
|------|----------|
| Concept / concept_check final | `finalScore = compositeScore` |
| Lab final (after probe) | `finalScore ≈ round(composite × 0.6 + probeScore × 0.4)` |
| Lab before probe | `finalScore = null`, `scoreProvisional = true` |
| Domain score | `sum(scores of modules with passed=true) / count(modules in domain)` |
| Composite (approx.) | `≈ round(0.32×correctness + 0.28×quality + 0.25×aiFluency + 0.15×speed)` — fits REST 70, Test Script 82, Code Review 74 |

---

## Suggested product fixes (priority order)

1. **Expose probes over MCP** (list + answer) or extend token scope for `/probes/*`.
2. **Scope `PROBES_PENDING`** to the module(s) with open probes, not the entire submit surface.
3. **Unblock Engineering briefs for MCP** (or return a structured rubric summary when full content must stay gated).
4. **Don’t set `passed: true` until `finalScore` is set**; exclude provisional labs from domain numerator (or use final only).
5. **Fix speed scoring** when `elapsedMinutes` is 0 / untrusted; document integrity vs dimension weights.
6. **Honor `level` / `team` query filters** on `GET /api/v1/modules`; fix MCP `track` mapping.
7. **Document the 20k `content` field limit** in API + MCP tool descriptions; prefer relative paths in packs.
8. **Clarify pass policy** when a correctness requirement is FAIL but weighted composite ≥ threshold.

---

## Account snapshot at report time

| Module | Composite | Final | Notes |
|--------|-----------|-------|-------|
| HTTP Status Codes | 82 | 82 | Pass |
| CAP Theorem | 71 | 71 | Pass |
| REST API Design | 70 | 70 | Pass |
| React Architecture | 74 | 74 | Pass |
| Effective Prompting | 61 | 61 | Fail — redo blocked by PROBES_PENDING |
| CI/CD Pipelines | 76 | 76 | Pass |
| AI Code Review | 74 | null | Probe pending · SID `dfc8256a-0895-429a-9b62-1d00f48787fe` |
| AI Test Script Gen | 82 | null | Probe pending · SID `e9bd3931-0d42-40c8-86f0-6c3efa4249c7` |
| AI Bug Report | — | — | Not started · brief MCP-blocked |
| Data Table Component | — | — | Not started · brief MCP-blocked |

**Domain scores (API):** system-design 11.83 · backend 21.71 · frontend 10.57 · devops 12.67 · ai-fluency 19.5

---

## Attachment note

Repro scripts used local MCP token against production API. Submission IDs and feedback endpoints above are sufficient for backend investigation without sharing the JWT in this document.
