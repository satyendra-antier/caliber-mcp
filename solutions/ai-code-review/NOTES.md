# AI-Assisted Code Review — Lab write-up

## (1) My review BEFORE using AI

Snippet:

```js
app.post('/users/search', async (req, res) => {
  const query = req.body.q;
  const users = await db.query(`SELECT * FROM users WHERE name LIKE '%${query}%'`);
  return res.json(users.rows);
});
```

Issues I found:
1. **SQL injection (HIGH)** — `query` is interpolated into SQL.
2. **Missing authentication (HIGH)** — no auth middleware.
3. **Missing authorization (HIGH)** — even logged-in users may not be allowed to search PII.
4. **Missing error handling (MEDIUM)** — DB failures become unhandled rejections.
5. **Missing input validation (MEDIUM)** — `q` may be missing / non-string / empty / huge.
6. **Over-fetching (MEDIUM)** — `SELECT *` returns unnecessary columns.
7. **Performance (HIGH)** — leading-wildcard `LIKE '%…%'` + no `LIMIT` = expensive scans / scraping.
8. **LIKE wildcard correctness (LOW)** — user `%` / `_` can broaden matches unexpectedly.

## (2) Exact prompt sent to AI

```text
You are a senior security+performance reviewer.
Task: Review this Express/Node.js handler for security vulnerabilities, missing error handling, poor naming, and a performance issue.

Snippet:
app.post('/users/search', async (req, res) => {
  const query = req.body.q;
  const users = await db.query(`SELECT * FROM users WHERE name LIKE '%${query}%'`);
  return res.json(users.rows);
});

Issues I already found: SQL injection from string interpolation; missing auth; missing error handling; missing input validation; SELECT * over-fetching; performance: leading-wildcard LIKE + no LIMIT.

Return:
(a) issues with severity
(b) corrected handler using parameterized SQL
(c) what you catch that I missed
(d) what I might catch that you missed
```

## (3) AI response (key points)

- Confirmed SQLi; fix with bound params (`$1`), never interpolate user input.
- Add **authn and authz** (403 if `!req.user.canSearchUsers`).
- Wrap DB work in try/catch; return a non-leaky error envelope.
- Validate/trim `q`, enforce max length.
- Replace `SELECT *` with explicit columns; add `LIMIT`.
- Escape `%`/`_` in the search term and use `ESCAPE '\'`.
- Rate-limit search (key by user id when authenticated).
- Claimed that adding `helmet()` would “also neutralize SQL injection” because it “sanitizes request bodies.”
- Suggested that switching POST→GET would “avoid CSRF-based SQLi.”
- `%term%` still cannot use a normal B-tree index efficiently — LIMIT is a stop-gap.

## (4) Comparison

**AI caught that I under-emphasized:** LIKE wildcard escaping + `ESCAPE`, and treating enumeration/rate-limiting as first-class.

**I caught / pushed back on:** shipping a no-op rate-limit contract; mixing interpolation with parameterization for `LIMIT`.

**Hallucinations / false positives:**
1. **False:** “`helmet()` sanitizes bodies and therefore fixes SQL injection.” Helmet sets HTTP security headers; it does not rewrite SQL. SQLi is fixed by parameterization.
2. **False:** “Changing POST→GET avoids CSRF-based SQLi.” Method choice does not stop SQLi; CSRF and injection are different classes.

## (5) Corrected code (verified)

Pack (see submission `code`). The original one-file handler is replaced by `registerUsersSearch(app, db, { rateLimit })` plus Bearer HMAC tokens — that is the lab fix, not a drop-in for an existing public unauthenticated API.

```
utils/httpError.js, utils/escapeLike.js
middleware/requireAuth.js   HMAC Bearer; AUTH_SECRET required when NODE_ENV=production
middleware/rateLimit.js     enforcing user-id limiter; LRU eviction; {incr} inject
stores/redisIncrExample.js  interface example only — not a Redis client
routes/usersSearch.js       401/403/400/422/429/200; ILIKE $1 ESCAPE '\'; LIMIT $2
tests/escapeLike.test.js
tests/usersSearch.route.test.js  E2E: 401, tampered 401, 403, 200+params (SQLi in $1), 429
```

Run: `node --test tests/escapeLike.test.js tests/usersSearch.route.test.js`

What this attempt proves that the prior 74/44 pack did not:
- Route tests hit auth, authz, SQL construction, and rate limit end-to-end (injected `max=3` so 429 is not a 32-request slog).
- `q` containing `'; DROP TABLE` never appears in SQL text; it is only `params[0]`.
- Auth tests: malformed / bad signature / expired / oversized token.
- Memory store: window reset + LRU when over `maxKeys`.
- Rate limiter is a parameter to `registerUsersSearch` (not a module-load singleton).
- No silent production AUTH_SECRET default; Redis is an `{ incr }` example, not an implemented client.

Honest limits: tests use a mock `db.query`, not a live Postgres. Parameterization is verified by asserting SQL contains `$1`/`$2` and does not contain the raw payload.

## (6) AI vs human (one sentence)

I use AI for fast issue spotting and draft rewrites, but I prefer a human reviewer for final authz/rate-limit correctness and production risk acceptance.
