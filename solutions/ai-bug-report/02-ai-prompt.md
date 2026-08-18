# 2. Prompt sent to AI

**Tool:** Cursor (Claude)

```
You are drafting a tracker bug from QA notes. Use ONLY facts in the notes.
Do not invent product names, user IDs, stack traces, root causes, or fixes.
If a field is unknown, write "Not stated in notes".

Notes:
"checkout page, added 2x items to cart, applied promo code SAVE20, then double-clicked Apply Coupon again before page finished loading — cart total went to -$4.50. console showed 'NaN' in the discount calc right after. tried again slower (single click) and it worked fine, discount applied once, total correct. only happens on the fast double-click. browser: chrome 124 on macos. happened 3/3 times when I deliberately double-clicked, 0/5 times with single clicks. order was NOT actually placed (button greyed out after) but the total shown to the user briefly was negative before the page errored out with a blank white screen needing a refresh."

Return: Title, Steps to Reproduce, Expected, Actual, Severity (one sentence why), Priority (one sentence why), Environment, Reproduction Rate, Evidence.
```
