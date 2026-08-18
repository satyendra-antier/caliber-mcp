# 1. Manual report (before any AI)

Written only from the QA paste. No race-condition language, no debounce, no stack.

**Title:** Apply Coupon double-click during in-flight request shows -$4.50 and whitescreens checkout

**Repro**
1. Checkout in Chrome 124 on macOS, cart has 2 items.
2. Type promo `SAVE20`.
3. Click **Apply Coupon** twice quickly, before the first apply UI finishes loading.
4. Watch cart total, console, Place Order, and whether the page stays up.

**Expected:** `SAVE20` applies once. Total is a valid non-negative amount. Checkout still works.

**Actual:**
- Total flashes **-$4.50**.
- Console prints **`NaN`** in the discount calc right after the double-click.
- Place Order greys out; QA says the **order was not placed**.
- Then a **blank white screen**; full refresh to recover.
- Slow single click: discount once, total correct (0/5 failures).

**Severity: Major (S2)**  
Wrong money on screen + checkout crash. Not Critical on present evidence: no placed order, no charge confirmation, no PII/security event in the notes.

**Priority: P2**  
Trigger is a normal impatient double-click (3/3). Revenue path. Workaround: refresh + single click. Not P1 while a one-click path still completes.

**Environment:** Chrome 124, macOS, checkout coupon, `SAVE20`, 2-item cart.

**Repro rate:** 3/3 double-click-before-load; 0/5 single click.

**What notes do not contain (must stay blank until someone checks):**
- HTTP status / coupon API path
- Whether the server applied SAVE20 twice anyway
- Payment-provider capture
- User id / session id
