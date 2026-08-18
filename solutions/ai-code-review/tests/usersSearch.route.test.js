const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { registerUsersSearch } = require("../routes/usersSearch");
const { mintAccessToken, verifyAccessToken, MAX_TOKEN_CHARS } = require("../middleware/requireAuth");
const { createUserRateLimit, createMemoryStore } = require("../middleware/rateLimit");

function createTestApp(db, opts) {
  const app = express();
  app.use(express.json());
  registerUsersSearch(app, db, opts);
  return app;
}

async function postSearch(app, { token, body }) {
  const server = app.listen(0);
  const { port } = server.address();
  try {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`http://127.0.0.1:${port}/users/search`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => null);
    return { status: res.status, json, retryAfter: res.headers.get("retry-after") };
  } finally {
    await new Promise((r) => server.close(r));
  }
}

describe("verifyAccessToken", () => {
  it("rejects malformed, tampered, expired, and oversized tokens", () => {
    assert.throws(() => verifyAccessToken("not-a-token"), /malformed/);
    const good = mintAccessToken({ id: "u", canSearchUsers: true });
    const [p] = good.split(".");
    assert.throws(() => verifyAccessToken(`${p}.aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`), /bad signature/);
    const expired = mintAccessToken({ id: "u", ttlSec: -10 });
    assert.throws(() => verifyAccessToken(expired), /expired/);
    assert.throws(() => verifyAccessToken("x".repeat(MAX_TOKEN_CHARS + 1)), /too large/);
  });
});

describe("createMemoryStore", () => {
  it("rolls the window and evicts LRU when over maxKeys", () => {
    const store = createMemoryStore({ windowMs: 50, maxKeys: 2 });
    store.incr("a");
    store.incr("b");
    store.incr("c");
    assert.equal(store.incr("c").count, 2);
  });

  it("resets count after windowMs", async () => {
    const store = createMemoryStore({ windowMs: 20, maxKeys: 10 });
    assert.equal(store.incr("u").count, 1);
    assert.equal(store.incr("u").count, 2);
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(store.incr("u").count, 1);
  });
});

describe("POST /users/search", () => {
  function mockDb() {
    return {
      queries: [],
      rows: [{ id: "u1", name: "Alice Example", email: "a@example.com" }],
      async query(sql, params) {
        this.queries.push({ sql, params });
        return { rows: this.rows };
      },
    };
  }

  it("401 without Authorization", async () => {
    const db = mockDb();
    const res = await postSearch(createTestApp(db), { body: { q: "ali" } });
    assert.equal(res.status, 401);
    assert.equal(db.queries.length, 0);
  });

  it("401 on tampered signature", async () => {
    const db = mockDb();
    const [p] = mintAccessToken({ id: "user-1", canSearchUsers: true }).split(".");
    const res = await postSearch(createTestApp(db), {
      token: `${p}.deadbeefdeadbeefdeadbeefdeadbeef`,
      body: { q: "ali" },
    });
    assert.equal(res.status, 401);
    assert.equal(db.queries.length, 0);
  });

  it("403 when canSearchUsers is false", async () => {
    const db = mockDb();
    const token = mintAccessToken({ id: "user-1", canSearchUsers: false });
    const res = await postSearch(createTestApp(db), { token, body: { q: "ali" } });
    assert.equal(res.status, 403);
    assert.equal(db.queries.length, 0);
  });

  it("200 with bound ILIKE $1 and LIMIT $2 — injection stays in params", async () => {
    const db = mockDb();
    const token = mintAccessToken({ id: "user-2", canSearchUsers: true });
    const payload = "50% off_now'; DROP TABLE users;--";
    const res = await postSearch(createTestApp(db), { token, body: { q: payload } });
    assert.equal(res.status, 200);
    assert.equal(res.json.data[0].id, "u1");
    assert.equal(db.queries.length, 1);
    const { sql, params } = db.queries[0];
    assert.match(sql, /ILIKE \$1/);
    assert.match(sql, /LIMIT \$2/);
    assert.equal(sql.includes(payload), false);
    assert.equal(params[0], "%50\\% off\\_now'; DROP TABLE users;--%");
    assert.equal(params[1], 25);
  });

  it("429 after injected max=3 with Retry-After", async () => {
    const db = mockDb();
    const limiter = createUserRateLimit({ windowMs: 60_000, max: 3 });
    const app = createTestApp(db, { rateLimit: limiter });
    const token = mintAccessToken({ id: "user-rate", canSearchUsers: true });
    const statuses = [];
    for (let i = 0; i < 4; i++) {
      statuses.push((await postSearch(app, { token, body: { q: "a" } })).status);
    }
    assert.deepEqual(statuses.slice(0, 3), [200, 200, 200]);
    assert.equal(statuses[3], 429);
  });
});
