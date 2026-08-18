# Bug Report lab — how to read this pack

This pack is split on purpose. The previous single-file dump mixed the meta write-up with the tracker ticket. Reviewers should open:

1. `01-manual-report.md` — human report from QA notes only (before AI)
2. `02-ai-prompt.md` — exact constrained prompt + tool name
3. `03-ai-draft.md` — full AI output, including invented fields
4. `04-comparison.md` — hallucinations vs omissions
5. `05-final-report.md` — ticket to file, including payments known-unknown + triage routing
6. `06-when-to-trust-ai.md` — one-sentence filing rule

I did **not** let the AI draft set severity. Notes say the order was not placed, so I stay at Major/P2 for what we can prove. Missing payment logs do **not** let us drop severity; they add a blocking audit question (SAVE20 may have hit the backend twice before the white screen). That is a known unknown, not "out of scope, ignore."
