/**
 * Minimal reference app implementing the lab spec so the corrected suite is CI-runnable.
 * Export shape matches forgotPassword.rateLimit.test.js.
 */
const express = require("express");

const SUCCESS_MESSAGE = "If that email exists, a reset link has been sent.";
const WINDOW_MS = 15 * 60 * 1000;
const MAX_REQUESTS = 3;

/** @type {Map<string, { windowStart: number, count: number }>} */
const buckets = new Map();
let nowMs = Date.now();

function __setNow(ms) {
  nowMs = ms;
}

function __resetForgotPasswordState() {
  buckets.clear();
  nowMs = Date.now();
}

function currentTime() {
  return nowMs;
}

const app = express();
app.use(express.json());

app.post("/auth/forgot-password", (req, res) => {
  const email = req.body && typeof req.body.email === "string" ? req.body.email.trim() : "";

  // Spec is silent on missing/invalid email. Do NOT bucket all malformed
  // requests under "" (that would cross-limit unrelated callers). Still return
  // the anti-enumeration success shape so we never leak "invalid vs missing".
  if (!email) {
    return res.status(200).json({ message: SUCCESS_MESSAGE });
  }

  const key = email;
  const now = currentTime();
  let bucket = buckets.get(key);

  if (!bucket || now - bucket.windowStart >= WINDOW_MS) {
    bucket = { windowStart: now, count: 0 };
    buckets.set(key, bucket);
  }

  if (bucket.count >= MAX_REQUESTS) {
    const retryAfter = Math.max(1, Math.ceil((bucket.windowStart + WINDOW_MS - now) / 1000));
    res.setHeader("Retry-After", String(retryAfter));
    return res.status(429).send();
  }

  bucket.count += 1;
  return res.status(200).json({ message: SUCCESS_MESSAGE });
});

module.exports = { app, __resetForgotPasswordState, __setNow };
