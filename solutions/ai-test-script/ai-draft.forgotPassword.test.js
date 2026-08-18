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
