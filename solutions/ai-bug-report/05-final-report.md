# 5. Ticket to file

**Title:** [Checkout] Double-click Apply Coupon before first response → UI total -$4.50, NaN, white screen

| Field | Value |
|---|---|
| Component | Checkout / coupon apply |
| Severity | Major (S2) for **proven** UI/checkout break. **Conditional Critical** only if payments confirm a double SAVE20 or a charge. |
| Priority | P2 until payments audit returns; escalate to P1 if double-apply is confirmed server-side |
| Repro | 3/3 double-click-before-load; 0/5 single click |

**Summary**
Second click on Apply Coupon while the first apply is still loading shows **-$4.50**, logs **`NaN`**, greys Place Order (QA: **order not placed**), then a white screen until refresh.

**Repro**
1. Chrome 124 / macOS, checkout, **2 items**.
2. Enter **SAVE20**.
3. Double-click Apply Coupon **before** the first apply finishes loading.
4. Record total, console, Place Order, page state.

**Expected:** one apply, non-negative correct total, checkout usable.  
**Actual:** -$4.50; `NaN`; Place Order grey; white screen; refresh required.

**Impact**
- User: bad price, stuck until refresh.
- Business: coupon conversion / trust. **No confirmed charge in QA notes.**

**Known unknown (do not close as "no money impact")**
QA never had backend or payment-provider logs. The UI can fail after the client has already fired two apply calls. **Payments/checkout backend must confirm whether SAVE20 was applied twice (or a payment intent opened) despite the white screen.** If yes: treat as over-discount / possible overcharge, audit those sessions, rollback, and raise to Critical/P1.

**Triage routing**
| Queue | Why first | Confirm before "Confirmed" |
|---|---|---|
| **Checkout frontend** | Double-click + white screen + NaN are client-visible | HAR or screen recording of double-click-before-load; button not disabled during in-flight apply |
| **Payments / checkout API owner** | Money path; UI crash does not prove the server no-op'd | Coupon-apply logs for the session: one vs two applies; any capture |
| **Not first** | Email/marketing | No signal in notes |

QA attaches screen recording on verify. Frontend does not mark Done until payments answers the double-apply question or explicitly signs off "single apply in logs."

**Out of scope until evidence exists:** named API path, stack, debounce vs idempotency as *the* fix.

**Fix acceptance**
- Rapid re-click cannot apply SAVE20 more than once per user intent (client **and** server).
- Total never negative; no `NaN`.
- Checkout does not white-screen.
- Payments can show at most one apply per intent in logs for the repro.
