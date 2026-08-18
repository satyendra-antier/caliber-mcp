/**
 * Corrected automated suite for POST /auth/forgot-password rate limiting.
 * Runner: node:test + supertest (CI-friendly, no Jest required).
 *
 * Spec:
 * - Max 3 requests per email per window
 * - Window starts at the first request for that email; resets 15 minutes after that first request
 * - 4th+ → 429 + Retry-After (seconds until reset)
 * - Emails isolated
 * - Success always 200 + exact anti-enumeration message
 */
const { describe, it, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const request = require("supertest");
const { app, __resetForgotPasswordState, __setNow } = require("./src/app");

const SUCCESS_MESSAGE = "If that email exists, a reset link has been sent.";
const WINDOW_MS = 15 * 60 * 1000;

function uniqueEmail(label) {
  return `${label}.${Date.now()}.${Math.random().toString(16).slice(2)}@ex.com`;
}

async function forgot(email) {
  return request(app).post("/auth/forgot-password").send({ email });
}

describe("POST /auth/forgot-password — rate limiting (corrected)", () => {
  beforeEach(() => {
    __resetForgotPasswordState();
    __setNow(1_700_000_000_000);
  });

  it("M1/M2: always 200 with exact anti-enumeration message", async () => {
    for (const label of ["known", "unknown"]) {
      const email = uniqueEmail(label);
      const res = await forgot(email);
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, { message: SUCCESS_MESSAGE });
      assert.equal(res.headers["x-ratelimit-limit"], undefined);
    }
  });

  it("M3/M4/M5: allows exactly 3, then 429 with Retry-After; 5th still 429", async () => {
    const email = uniqueEmail("boundary");
    for (let i = 0; i < 3; i++) {
      const res = await forgot(email);
      assert.equal(res.status, 200);
      assert.deepEqual(res.body, { message: SUCCESS_MESSAGE });
    }

    const fourth = await forgot(email);
    assert.equal(fourth.status, 429);
    const retryAfter = Number(fourth.headers["retry-after"]);
    assert.equal(Number.isInteger(retryAfter), true);
    assert.ok(retryAfter > 0);
    assert.ok(retryAfter <= 900);

    const fifth = await forgot(email);
    assert.equal(fifth.status, 429);
    assert.ok(fifth.headers["retry-after"]);
  });

  it("M6: exhausting one email does not affect another", async () => {
    const a = uniqueEmail("iso-a");
    const b = uniqueEmail("iso-b");
    for (let i = 0; i < 3; i++) {
      assert.equal((await forgot(a)).status, 200);
    }
    assert.equal((await forgot(a)).status, 429);
    const other = await forgot(b);
    assert.equal(other.status, 200);
    assert.deepEqual(other.body, { message: SUCCESS_MESSAGE });
  });

  it("M7/M8: window resets 15 minutes after the FIRST request; Retry-After shrinks", async () => {
    const email = uniqueEmail("reset");
    const t0 = 1_700_000_000_000;
    __setNow(t0);

    assert.equal((await forgot(email)).status, 200);
    __setNow(t0 + 60_000);
    assert.equal((await forgot(email)).status, 200);
    __setNow(t0 + 120_000);
    assert.equal((await forgot(email)).status, 200);

    __setNow(t0 + 180_000);
    const blocked = await forgot(email);
    assert.equal(blocked.status, 429);
    const retryAfter = Number(blocked.headers["retry-after"]);
    assert.ok(retryAfter >= 700);
    assert.ok(retryAfter <= 720);

    __setNow(t0 + WINDOW_MS);
    const afterReset = await forgot(email);
    assert.equal(afterReset.status, 200);
    assert.deepEqual(afterReset.body, { message: SUCCESS_MESSAGE });
  });

  it("M10: concurrent burst — at most 3 successes for one email", async () => {
    const email = uniqueEmail("burst");
    const results = await Promise.all([
      forgot(email),
      forgot(email),
      forgot(email),
      forgot(email),
    ]);
    const oks = results.filter((r) => r.status === 200);
    const limited = results.filter((r) => r.status === 429);
    assert.ok(oks.length <= 3);
    assert.ok(limited.length >= 1);
    assert.equal(oks.length + limited.length, 4);
  });

  it("does not invent 404 for unknown/malformed email", async () => {
    const res = await forgot("not-an-email-shape");
    assert.notEqual(res.status, 404);
    if (res.status === 200) {
      assert.deepEqual(res.body, { message: SUCCESS_MESSAGE });
    }
  });
});
