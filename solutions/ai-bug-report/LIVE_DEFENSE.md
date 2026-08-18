# Live Defense — Bug Report (type these)

Stay on the tab. Do not switch windows.

## If they ask severity / missing backend logs

```
Proven harm in QA notes: wrong total (-$4.50), NaN, white screen, Place Order grey. Order was NOT placed. That is Major/P2, not Critical/P1.

Missing payment logs does not let me drop severity. It adds a known unknown: the client may have sent two apply requests before the crash. Payments must check whether SAVE20 applied twice or a capture started. If yes, escalate to Critical/P1, audit, rollback.

I would not file Critical on a guess. I also would not close as "no money impact" just because the UI died.
```

## If they ask why manual report first / hallucinations

```
Manual report first is the baseline. Without it I cannot see what the model invented.

AI draft (despite a no-invention prompt) added: Critical, P1, race-condition root cause, debounce+idempotency fix. Those are not in the QA paste.

I ran a second prompt: lowest-confidence field without re-reading notes. It admitted root cause/fix. I still kept Major/P2 for proven UI harm.
```

## If they ask triage / who owns next

```
Frontend first for double-click, NaN, white screen — confirm button stays enabled while apply is in flight.

Payments/checkout API next — coupon-apply count for that session (one vs two). Do not mark Confirmed until that answer exists or payments signs off.

QA attaches screen recording on verify. Debounce vs idempotency is a hypothesis, not the ticket's root cause.
```
