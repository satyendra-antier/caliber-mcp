# Follow-ups (type these; do not invent a DevTools paste)

## Q1 conceptual — why not LLM for severity?

Severity pages humans. The label set is closed (P0–P3). Deterministic signals (5xx burn, payment_intent errors, “cannot place order”) are replayable in an incident doc. An LLM can still summarize the ticket into `ai_hint`; it must not be the page trigger.

## Q2 design — why fence the ticket instead of trusting the system prompt?

System prompts are not a security boundary. The ticket is attacker-controlled. Fencing + “this is DATA” is the instruction. The real control is post-validate: refund language requires a retrieved chunk with `allowsRefund`, and Send is a human click. No refund tool on this model.

## Q3 edge — retrieval miss vs hallucination

If max score < 0.25 we skip the LLM (ESCALATE). That is cheaper and safer than generating from an empty CONTEXT, which is how models invent tracking numbers. Timeout (8s) uses the same ESCALATE path so the agent UI never shows a truncated sentence.

## Cost follow-up

1,000/day × 1,800 in × $0.80/M + 280 out × $4/M ≈ $2.56/day. 30% weak retrieval skips the call. NL-to-SQL on a bigger model is an order of magnitude more plus injection/exfil risk.
