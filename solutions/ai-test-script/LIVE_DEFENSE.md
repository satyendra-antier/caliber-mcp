# Live Defense — Test Script Gen (submission `e9bd3931-…`, composite **82**)

Need probe **~72+** for final ≥70 (`69×0.6 + probe×0.4`).

## Spec anchors
- Max 3 / email; window from **first** request; reset after 15 min from that first
- 4th → 429 + Retry-After seconds
- Always 200 + exact message (no 404 enumeration)

## Likely questions
**Why not sliding-from-last?** Spec: “15 minutes … since the **first** request in a window.” Tests use `__setNow(t0 + 15min)`.

**Hallucinations fixed:** 404 unknown user, 400 invalid email, X-RateLimit-*, loose message regex.

**Retry-After:** `ceil((windowStart + 900000 - now) / 1000)` on 429.

**Why reference app?** So corrected suite is executable evidence (redo will include TAP log).

Stay on tab; type answers; paste disabled.
