# Live Defense — type these (paste is disabled)

Stay on the tab. 10 minutes from `startedAt`. Submission `e87c5715-9b9f-4465-b5e9-ff04da892139`.

---

## If they ask: walk q = "50% off_" through escaping + SQL

```
escapeLikeTerm order: backslash first, then %, then _.
Input has no backslash.
  "50% off_" → replace % → "50\% off_" → replace _ → "50\% off\_"
likePattern = `%${escaped}%`  →  %50\% off\_%

SQL text (user input is NOT concatenated):
  SELECT id, name, email FROM users
  WHERE name ILIKE $1 ESCAPE '\'
  ORDER BY name ASC
  LIMIT $2
binds: [ "%50\% off\_%" , 25 ]

ESCAPE '\' makes \% and \_ literals, so it matches names containing the substring 50% off_
Order is required: if you escape %/_ before \, a user backslash can break later escapes (input "\%").
```

---

## If they ask: implement / explain requireAuth

Status: missing header 401, empty Bearer 401, malformed/bad sig/expired/too long 401.
403 is NOT here — that is canSearchUsers on the route.

```
const crypto = require("crypto");
const MAX_TOKEN_CHARS = 4096;
const AUTH_SECRET = process.env.AUTH_SECRET;
if (!AUTH_SECRET && process.env.NODE_ENV === "production") {
  throw new Error("AUTH_SECRET is required in production");
}
const secret = AUTH_SECRET || "lab-only-auth-secret-change-me";

function b64urlDecode(str) {
  const pad = "=".repeat((4 - (str.length % 4)) % 4);
  return Buffer.from((str + pad).replace(/-/g, "+").replace(/\//g, "/"), "base64");
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (typeof header !== "string" || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication required", details: {} } });
  }
  const token = header.slice(7).trim();
  if (!token || token.length > MAX_TOKEN_CHARS) {
    return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Invalid token", details: {} } });
  }
  try {
    const [payloadB64, sig] = token.split(".");
    if (!payloadB64 || !sig) throw new Error("malformed");
    const expected = crypto.createHmac("sha256", secret).update(payloadB64).digest("base64url");
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new Error("bad signature");
    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
    if (typeof payload.exp === "number" && payload.exp < Math.floor(Date.now() / 1000)) throw new Error("expired");
    req.user = { id: payload.id, canSearchUsers: Boolean(payload.canSearchUsers) };
    return next();
  } catch {
    return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Invalid token", details: {} } });
  }
}
```

Fix the b64urlDecode replace typo if you copy the short version: `replace(/-/g, "+").replace(/_/g, "/")`.

---

## If they ask: rate limit — what breaks first, then Map limiter

Without a limit: CPU/DB first (leading-wildcard ILIKE scans + scrape loops), then pool exhaustion. Enumeration of names also succeeds.

Enforcement is keyed by req.user.id (not X-Forwarded-For). Memory Map is single-instance only.

IMPORTANT: rateLimit runs BEFORE canSearchUsers, so a 403 still increments the counter.

```
function createUserRateLimit({ windowMs = 60000, max = 30 } = {}) {
  const buckets = new Map();
  return function rateLimitByUser(req, res, next) {
    if (!req.user?.id) {
      return res.status(401).json({ error: { code: "UNAUTHENTICATED", message: "Authentication required", details: {} } });
    }
    const key = "users-search:" + req.user.id;
    const now = Date.now();
    let b = buckets.get(key);
    if (!b || now - b.windowStart > windowMs) {
      b = { windowStart: now, count: 1, lastAccessed: now };
    } else {
      b.count += 1;
      b.lastAccessed = now;
    }
    buckets.set(key, b);
    if (b.count > max) {
      res.setHeader("Retry-After", String(Math.ceil(windowMs / 1000)));
      return res.status(429).json({ error: { code: "RATE_LIMITED", message: "Too many requests", details: { max, windowMs } } });
    }
    return next();
  };
}
```

---

After all questions submit in the UI, reply “probes done”.
