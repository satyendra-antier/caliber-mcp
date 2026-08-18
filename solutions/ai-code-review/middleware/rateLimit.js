// Enforcing limiter keyed by authenticated user id (not X-Forwarded-For).
// Default: in-process Map — single instance only.
// Multi-instance: inject { incr(key) } e.g. stores/redisIncrExample.js (interface demo, not a real Redis client).

const { sendError } = require("../utils/httpError");

function createMemoryStore({ windowMs, maxKeys = 10_000 } = {}) {
  /** @type {Map<string, { windowStart: number, count: number, lastAccessed: number }>} */
  const buckets = new Map();

  function prune(now) {
    for (const [key, bucket] of buckets) {
      if (now - bucket.windowStart > windowMs) buckets.delete(key);
    }
    while (buckets.size > maxKeys) {
      let victim = null;
      let oldest = Infinity;
      for (const [key, bucket] of buckets) {
        if (bucket.lastAccessed < oldest) {
          oldest = bucket.lastAccessed;
          victim = key;
        }
      }
      if (!victim) break;
      buckets.delete(victim);
    }
  }

  return {
    kind: "memory-lab-only",
    incr(key) {
      const now = Date.now();
      prune(now);
      let bucket = buckets.get(key);
      if (!bucket || now - bucket.windowStart > windowMs) {
        bucket = { windowStart: now, count: 1, lastAccessed: now };
        buckets.set(key, bucket);
        return { count: 1 };
      }
      bucket.count += 1;
      bucket.lastAccessed = now;
      return { count: bucket.count };
    },
  };
}

function createUserRateLimit({ windowMs = 60_000, max = 30, store } = {}) {
  const activeStore = store || createMemoryStore({ windowMs });
  if (!store && process.env.NODE_ENV === "production") {
    console.warn(
      "[rateLimit] In-process memory store in production is per-instance only. Inject { incr } (Redis) for a shared limit."
    );
  }

  return async function rateLimitByUser(req, res, next) {
    if (!req.user?.id) {
      return sendError(res, 401, "UNAUTHENTICATED", "Authentication required", {});
    }
    const key = `users-search:${req.user.id}`;
    const { count } = await Promise.resolve(activeStore.incr(key));
    if (count > max) {
      res.setHeader("Retry-After", String(Math.ceil(windowMs / 1000)));
      return sendError(res, 429, "RATE_LIMITED", "Too many requests. Please retry later.", {
        windowMs,
        max,
      });
    }
    req.rateLimit = { key, count, max, windowMs };
    return next();
  };
}

module.exports = { createUserRateLimit, createMemoryStore };
