'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

const { createTtlStore } = require('../src/cache/ttl-store');
const { createSingleflight } = require('../src/feed/singleflight');
const { createFeedCache, SOFT_TTL_MS, HARD_TTL_MS, EARLY_REFRESH_WINDOW_MS } = require('../src/feed/cache-aside');
const { feedKey } = require('../src/feed/keys');
const {
  invalidateFeedsOnNewPost,
  filterBlockedAuthors,
  MAX_FOLLOWER_INVALIDATIONS,
} = require('../src/feed/on-write');
const { globalFeedKey } = require('../examples/global-key-antipattern');
const { CacheError } = require('../src/errors');

function setup({ loadFromDb, random, logger, clock }) {
  const now = clock || (() => Date.now());
  const store = createTtlStore({ now });
  const singleflight = createSingleflight();
  const feed = createFeedCache({ store, loadFromDb, singleflight, random, logger });
  return { store, feed, now, singleflight };
}

describe('cache-aside getHomeFeed', () => {
  it('rejects with CacheError code invalid_user_id (async fn cannot assert.throws)', async () => {
    const { feed } = setup({ loadFromDb: async () => [] });
    await assert.rejects(
      () => feed.getHomeFeed(''),
      (err) => err instanceof CacheError && err.code === 'invalid_user_id'
    );
  });

  it('loads DB on miss then serves cache', async () => {
    let db = 0;
    const { feed } = setup({
      loadFromDb: async () => {
        db += 1;
        return [{ id: 'p1', authorId: 'u2' }];
      },
    });
    const first = await feed.getHomeFeed('u1');
    const second = await feed.getHomeFeed('u1');
    assert.equal(first.source, 'db');
    assert.equal(second.source, 'cache');
    assert.equal(db, 1);
  });
});

describe('cache stampede', () => {
  it('coalesces concurrent misses into one DB query (singleflight)', async () => {
    let db = 0;
    let release;
    const gate = new Promise((r) => {
      release = r;
    });
    const { feed } = setup({
      loadFromDb: async () => {
        db += 1;
        await gate;
        return [{ id: 'p1', authorId: 'u2' }];
      },
    });
    const pending = Array.from({ length: 20 }, () => feed.getHomeFeed('hot-user'));
    release();
    const results = await Promise.all(pending);
    assert.equal(db, 1);
    assert.ok(results.every((r) => r.items[0].id === 'p1'));
  });

  it('serves stale after soft TTL and rebuilds once (SWR — second stampede control)', async () => {
    let t = 1_000;
    let db = 0;
    const { feed } = setup({
      clock: () => t,
      loadFromDb: async () => {
        db += 1;
        return [{ id: `gen-${db}`, authorId: 'u2' }];
      },
    });
    await feed.getHomeFeed('u1', { now: t });
    t += SOFT_TTL_MS + 1;
    const stale = await feed.getHomeFeed('u1', { now: t });
    assert.equal(stale.source, 'stale');
    assert.equal(stale.items[0].id, 'gen-1');
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(db, 2);
  });
});

describe('probabilistic early refresh', () => {
  it('triggers rebuild inside the early window when random says yes', async () => {
    let t = 1_000;
    let db = 0;
    const { feed } = setup({
      clock: () => t,
      random: () => 0,
      loadFromDb: async () => {
        db += 1;
        return [{ id: `g${db}`, authorId: 'a' }];
      },
    });
    await feed.getHomeFeed('u1', { now: t });
    t += SOFT_TTL_MS - EARLY_REFRESH_WINDOW_MS + 10;
    const hit = await feed.getHomeFeed('u1', { now: t });
    assert.equal(hit.source, 'cache');
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(db, 2);
  });
});

describe('invalidation on write vs TTL', () => {
  it('deletes author and follower keys so the next read is a DB miss', async () => {
    let db = 0;
    const { feed, store } = setup({
      loadFromDb: async (id) => {
        db += 1;
        return [{ id: `for-${id}`, authorId: 'author' }];
      },
    });
    await feed.getHomeFeed('author');
    await feed.getHomeFeed('follower-1');
    invalidateFeedsOnNewPost(store, { authorId: 'author', followerIds: ['follower-1'] });
    const again = await feed.getHomeFeed('author');
    assert.equal(again.source, 'db');
    assert.ok(db >= 3);
  });

  it('truncates celebrity fan-out and warns instead of deleting millions of keys', () => {
    const warnings = [];
    const store = createTtlStore();
    const followerIds = Array.from({ length: MAX_FOLLOWER_INVALIDATIONS + 10 }, (_, i) => `f${i}`);
    const result = invalidateFeedsOnNewPost(
      store,
      { authorId: 'celeb', followerIds },
      { logger: { warn: (...args) => warnings.push(args) } }
    );
    assert.equal(result.truncated, true);
    assert.equal(result.deleted, 1 + MAX_FOLLOWER_INVALIDATIONS);
    assert.equal(warnings.length, 1);
  });
});

describe('consistency bug: blocklist vs cached feed', () => {
  it('detects a blocked author still present in a cached page (metric hook)', () => {
    const hits = [];
    const filtered = filterBlockedAuthors(
      [
        { id: 'p1', authorId: 'ok' },
        { id: 'p2', authorId: 'blocked-user' },
      ],
      ['blocked-user'],
      { onBlockedHit: (item) => hits.push(item.id) }
    );
    assert.deepEqual(
      filtered.map((x) => x.id),
      ['p1']
    );
    assert.deepEqual(hits, ['p2']);
  });
});

describe('logger fallback and anti-pattern key', () => {
  it('does not throw if logger has no warn (falls back to console.warn)', async () => {
    const { feed } = setup({ loadFromDb: async () => [], logger: {} });
    const r = await feed.getHomeFeed('u1');
    assert.equal(r.source, 'db');
  });

  it('per-user keys are not the global antipattern key', () => {
    assert.notEqual(feedKey('u1'), globalFeedKey());
  });

  it('hard TTL drop is a miss not stale', () => {
    let t = 0;
    const store = createTtlStore({ now: () => t });
    store.set('k', [1], { softTtlMs: 10, hardTtlMs: 20 });
    t = 21;
    const got = store.get('k');
    assert.equal(got.hit, false);
  });
});
