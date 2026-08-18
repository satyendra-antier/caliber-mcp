# 4. Comparison (required)

## AI kept (matches notes)
2 items, SAVE20, double-click before load, -$4.50, console NaN, grey Place Order, white screen, refresh, Chrome 124 / macOS, 3/3 vs 0/5.

## Hallucinations (not in notes)
1. **Critical** — notes never show capture, data loss, or a security breach. Order explicitly not placed.
2. **P1** — ignores the working single-click path.
3. **Root cause = race** — engineering guess. QA did not inspect network or server.
4. **Fix = debounce + idempotency** — not in notes.
5. **"100% reproducible"** in the P1 line — only true for the double-click-before-load trigger.

## What I had that the draft buried
- **No order placed** as the impact ceiling for *proven* harm.
- Timing as the isolation variable (second click before first apply finishes).
- `NaN` is a **symptom**, not a diagnosis.
- Missing backend evidence is not permission to ignore money risk — it is a **question for payments**.

## Self-critique pass (second prompt)
I asked the model which field it was least sure about without re-reading the notes. It pointed at **root cause / fix**. That matches the hallucinations. I still discarded Critical/P1.
