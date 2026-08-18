# 3. Full AI draft (unedited)

**Title:** Coupon double-apply on rapid double-click causes negative cart total and checkout crash

**Steps to Reproduce:**
1. Navigate to the checkout page.
2. Add two items to the shopping cart.
3. Enter promotional code `SAVE20`.
4. Double-click Apply Coupon before the first coupon application request completes.
5. Observe the displayed cart total and open the browser developer console.

**Expected Result:**
SAVE20 applied exactly once. Cart total a valid non-negative amount. User continues checkout.

**Actual Result:**
Cart total **-$4.50**. Console **`NaN`** in the discount calculation. Place-order control disabled (order not placed). Negative total then **blank white screen**; full refresh to recover.

**Severity:** **Critical** — Negative cart total during checkout is a pricing-integrity incident even if no order completes.

**Priority:** **P1** — Blocks checkout and is 100% reproducible with a common double-click on a slow button.

**Environment:** Chrome 124, macOS, checkout coupon, SAVE20, 2 items.

**Reproduction Rate:** 3/3 double-click before load; 0/5 single click.

**Evidence:** Console `NaN`; visual -$4.50; greyed Place Order; white screen until refresh.

**Root Cause (suspected):** Race — two in-flight coupon requests apply the discount twice and break arithmetic.

**Suggested Fix:** Debounce Apply Coupon; disable until the API returns; server-side idempotency on coupon apply.
