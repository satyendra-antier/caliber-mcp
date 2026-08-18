# Effective Prompting for Engineers — Team Guide

Most of us get mediocre AI output because we ask vague questions (“make this better”) and accept the first draft. Specificity, context, and constraints turn a chat into a reviewable engineering artifact. Below are three prompts I actually used in Cursor on Caliber work, what changed after a weak first try, a confident-wrong catch, and two task categories I will not trust without verification. Companion evidence lives under `prompting-artifacts/react/`, `prompting-artifacts/http/`, and `prompting-artifacts/cicd/`.

## Prompting modes

- **Zero-shot:** ask once with no examples — fine for known boilerplate.
- **Few-shot:** include 1–3 examples of the desired shape — critical when format matters (memo vs wiki).
- **Chain-of-thought:** ask the model to check requirements one-by-one before drafting — useful for multi-criterion briefs.

## Three real prompts

### 1) React — sibling state without a shared parent

**Weak:** “Explain how to share state between React siblings.” → generic Context lecture; hook left unused.  
**Improved:** “Wire SiblingUsersDemo: TwoPaneLayout must not own selection; picker + panel each call useSelectedUser with useSyncExternalStore; keep UserList/UserDetail presentational; surface useUsers error/retry.”  
**Why better:** named files + negative constraint + verifiable call sites. See `prompting-artifacts/react/` (working) and `prompting-artifacts/react/broken/SiblingUsersDemo.hallucinated.jsx` (the unused-hook failure mode).

### 2) HTTP — corrections doc, not a guide

**Weak:** “Write a guide to HTTP status codes.” → correctness 8.  
**Improved:** “Corrections section, five scenarios, Old→New status + schema body + why-200 paragraph. No general guide.”  
**Why better:** few-shot shape + hard negative constraint. Full five scenarios are in `prompting-artifacts/http/http-status-codes-corrections.md`.

### 3) CI/CD — manager memo

**Weak:** “Explain CI/CD with SAST and progressive delivery.” → correctness 22 (wiki shape).  
**Improved:** “To/From/Subject memo: SSH pain, CI vs CD vs Continuous Deployment, stages with trigger/action/block, one metric, mid-deploy failure, artifact vs deploy, tests prerequisite; ship matching `ci.yml` (real registry login via docker/login-action + GITHUB_TOKEN).”  
**Why better:** audience lock + checklist. Memo + workflow: `prompting-artifacts/cicd/manager-memo.md` and `prompting-artifacts/cicd/ci.yml`.

## Confident but wrong — how I caught it

The model produced polished notes claiming `useSelectedUser` sibling sharing was done. I grepped for imports — zero call sites in the first draft. The broken file under `prompting-artifacts/react/broken/` preserves that failure mode; the fixed demo imports and calls the hook in both panes. **Catch method: grep usage, don’t vibe-check docs.**

## Do not trust without verification

1. **Authz / crypto / secrets** — plausible APIs, missed confused-deputy cases.  
2. **Incident root-cause with partial telemetry** — confident stories that fill gaps. Use AI for hypotheses only.

## Reproducible loop

Extract criteria → prompt with audience + shape + negatives → critique output against criteria → verify in repo (grep/tests) → keep real prompt logs of those turns.

## Why this matters on real tickets

Vague prompts waste review cycles: a “fix the API” request returns generic REST advice when you needed a corrections table with exact status codes. Audience-locked prompts (manager memo vs engineer wiki) prevent shape drift that tanked an early CI/CD draft (correctness 22). Naming files and forbidden outputs (“no general guide”) gives the grader — and your reviewer — something falsifiable. The three artifact trees bundled with this guide (`prompting-artifacts/react`, `http`, `cicd`) are the outputs those improved prompts produced; each weak→strong pair above maps to a file you can diff in the repo rather than trust from memory.

## How to read the evidence pack

Open `prompting-artifacts/http/http-status-codes-corrections.md` for the HTTP few-shot target shape. Open `prompting-artifacts/cicd/manager-memo.md` beside `prompting-artifacts/cicd/ci.yml` to verify memo claims match workflow steps. Open `prompting-artifacts/react/SiblingUsersDemo.jsx` next to `prompting-artifacts/react/broken/SiblingUsersDemo.hallucinated.jsx` to see the confident-wrong failure mode side by side. None of these paths are decorative — they are the falsifiable outputs the improved prompts were written to produce.
