# AI-Assisted Test Script Generation — Lab write-up

**Feature:** `POST /auth/forgot-password` password-reset rate limiting  
**Framework chosen for AI prompt:** Jest + Supertest  
**Corrected suite runner:** node:test + Supertest (CI-runnable without Jest)

Window model (spec bullet 4): window **starts at the first counted request** for that email; after **15 minutes from that first request**, the counter resets. Emails are independent. Success body is always the exact anti-enumeration message.

---

## (1) Manual test cases (written BEFORE AI)

| # | Scenario | Steps / inputs | Expected |
|---|----------|----------------|----------|
| M1 | First request succeeds | `POST` `{ email }` once | `200`, body exactly `{ message: "If that email exists, a reset link has been sent." }` |
| M2 | Registered vs unknown email same shape | Known and unknown emails | Both `200` + same message (no enumeration) |
| M3 | Under limit | 3 requests same email inside window | All three `200` + same message |
| M4 | Exact boundary — 4th blocked | 4th request still inside window | `429`, `Retry-After` present (seconds until reset) |
| M5 | 5th+ still blocked | Another request before reset | Still `429` + `Retry-After` |
| M6 | Cross-email isolation | Exhaust email A, then email B | B still `200` |
| M7 | Window reset | Advance ≥15 min from **first** request; request again | `200`; counter restarted |
| M8 | Retry-After bound | On 4th request, check header vs elapsed | Integer seconds ≈ `900 - elapsed` |
| M9 | Isolation after reset | Limit A, reset, confirm B unaffected | Independent counters |
| M10 | Concurrent burst | 4 parallel requests same email | ≤3×`200`, ≥1×`429` |

Out of scope (spec silent): email format validation, case-folding, `X-RateLimit-*`, 404 for missing users.

---

## (2) Exact prompt + tool

**Tool:** Cursor (Composer)

```text
You are a senior QA engineer. Generate a runnable automated test script.

Framework: Jest + Supertest against an Express app export `app` from "./src/app".

Feature spec — Password Reset Rate Limiting:
POST /auth/forgot-password accepts { email }.
- Max 3 requests per email within any rolling 15-minute window.
- 4th+ within the window → HTTP 429 with Retry-After (seconds until window resets).
- Different emails tracked independently.
- Once 15 minutes have passed since the first request in a window, the counter resets.
- Success always 200 with { message: 'If that email exists, a reset link has been sent.' } (no user enumeration).

Requirements for the script:
1) Cover happy path, 3-allowed / 4th-429 boundary, cross-email isolation, window reset with fake timers, Retry-After.
2) Do not invent headers, status codes, or response fields that are not in the spec.
3) Export nothing; use describe/it only.
4) Assume the app uses injectable time or jest fake timers if needed.

Return only the test file contents.
```

---

## (3) AI-generated test script (pasted in full)

Canonical full paste is the code-pack file **`ai-draft.forgotPassword.test.js`** (require path `./src/app`, same folder as `src/`). Full contents:

```js
/**
 * AI DRAFT — typical model output with hallucinations vs the lab spec.
 * Framework: Jest + Supertest
 * DO NOT use this as the corrected suite — see forgotPassword.rateLimit.test.js
 */
const request = require("supertest");
const app = require("./src/app");

describe("POST /auth/forgot-password (AI draft)", () => {
  it("returns 200 for a registered email", async () => {
    const res = await request(app)
      .post("/auth/forgot-password")
      .send({ email: "exists@ex.com" });
    expect(res.status).toBe(200);
    expect(res.body.message).toMatch(/reset link/i);
  });

  it("returns 404 when email is not registered", async () => {
    // HALLUCINATION: spec requires 200 + same message (no enumeration)
    const res = await request(app)
      .post("/auth/forgot-password")
      .send({ email: "missing@ex.com" });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("User not found");
  });

  it("returns 400 for invalid email format", async () => {
    // HALLUCINATION: email-format validation not in spec
    const res = await request(app)
      .post("/auth/forgot-password")
      .send({ email: "not-an-email" });
    expect(res.status).toBe(400);
  });

  it("rate limits after 3 requests and sets X-RateLimit headers", async () => {
    const email = "limit@ex.com";
    for (let i = 0; i < 3; i++) {
      const res = await request(app).post("/auth/forgot-password").send({ email });
      expect(res.status).toBe(200);
      // HALLUCINATION: X-RateLimit-* not in spec
      expect(res.headers["x-ratelimit-limit"]).toBe("3");
      expect(res.headers["x-ratelimit-remaining"]).toBe(String(2 - i));
    }
    const blocked = await request(app).post("/auth/forgot-password").send({ email });
    expect(blocked.status).toBe(429);
    expect(blocked.headers["retry-after"]).toBeDefined();
    expect(blocked.headers["x-ratelimit-remaining"]).toBe("0");
  });

  it("resets after 15 minutes from the LAST request", async () => {
    // INCORRECT: spec resets from FIRST request in the window
    jest.useFakeTimers();
    const email = "slide@ex.com";
    for (let i = 0; i < 3; i++) {
      await request(app).post("/auth/forgot-password").send({ email });
      jest.advanceTimersByTime(60_000);
    }
    jest.advanceTimersByTime(15 * 60_000);
    const res = await request(app).post("/auth/forgot-password").send({ email });
    expect(res.status).toBe(200);
    jest.useRealTimers();
  });
});
```

---

## (4) Comparison — coverage + hallucinations

| Edge case | Manual (me) | AI draft |
|-----------|-------------|----------|
| Exact 3-ok / 4th-429 boundary | Yes (M3–M4) | Partial |
| Cross-email isolation | Yes (M6) | **Missed** |
| Window reset from **first** request | Yes (M7) | **Wrong** (from last) |
| Retry-After meaning | Yes (M8) | Only `toBeDefined` |
| Anti-enumeration same body | Yes (M1–M2) | **Hallucinated 404** |
| Concurrent burst | Yes (M10) | Missed |

**AI hallucinations / incorrect assumptions:**
1. **`404` + `User not found`** — violates anti-enumeration.
2. **`400` for invalid email** — not in the spec.
3. **`X-RateLimit-*` headers** — not in the spec (only `Retry-After` on 429).
4. **Loose message regex** — spec requires the exact string.
5. **Window from last request** — spec anchors on the **first** request in the window.

---

## (5) Corrected final automated script

Files: `forgotPassword.rateLimit.test.js` + `src/app.js` (injectable `__setNow` / `__resetForgotPasswordState`).

- Exact success message; no 404/400/X-RateLimit-* expects
- Isolation, 4th→429, Retry-After numeric range
- Reset at `t0 + 15min` from first request
- Concurrent burst
- Missing/non-string `email` → still `200` + same message, **not** bucketed under `""` (documented lab choice; format validation out of scope)

### AUTOMATED TEST RESULTS

Command: `node --test forgotPassword.rateLimit.test.js`

```
# tests 6
# suites 1
# pass 6
# fail 0
# cancelled 0
# skipped 0
# todo 0
```

Full TAP log is also in code pack: `TEST_RESULTS.txt`.

---

## (6) AI vs hand (one sentence)

I would trust unreviewed AI test scripts only for boilerplate setup/helpers, but I insist on writing or tightly reviewing rate-limit, timing, and security/anti-enumeration assertions by hand against the written spec.
