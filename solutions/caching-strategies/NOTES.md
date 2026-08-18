# Caching the home feed (800ms query, 500 QPS)

Uncached, 500 requests/s × 0.8s service time ≈ **400 concurrent DB queries** on that statement. A cache is the right lever. A cache without a stampede plan, a TTL, and a write story is how you take a slow endpoint and turn it into **periodic outages**. This pack is an in-memory Redis stand-in (`createTtlStore`); we did not run 500 QPS against production.

## Patterns (where each sits)

**Cache-aside (lazy loading)** — app owns the cache. Read: get → miss → DB → set. Write: DB first, then delete (or update) the key. This is the default for a **computed** home feed (joins, ranking, fan-in). Concrete implementation: `src/feed/cache-aside.js` `getHomeFeed`.

```
function getHomeFeed(userId):
  cached = redis.GET feed:v1:{userId}
  if cached: return cached
  items = db.queryFeed(userId)          # 800ms
  redis.SET feed:v1:{userId} items EX 20
  return items
```

The version in code also has **soft TTL 20s / hard TTL 60s**, singleflight, and probabilistic early refresh. Pseudocode above is the pattern; the extra lines are why 500 QPS does not melt the DB when the key expires.

**Read-through** — cache library loads on miss (app calls cache only). Same latency math, worse fit here: ranking logic and blocklists live in the app, not in Redis.

**Write-through** — every write hits cache and DB together. Good for a **row** you always read by primary key (user profile). Bad for a feed: a new post is not “the feed blob”; it would force you to recompute or splice every follower’s cached list on the write path.

**Write-back (write-behind)** — cache acknowledges, DB later. Throughput win for counters. **Do not** use it for feed durability or anything you would page on. A crash loses posts.

## TTL vs invalidation

Too short (1s): still ~500 DB/s, cache is decoration. Too long (hours): users see deleted posts, people they blocked, old ranking. We use **soft 20s** (fresh enough for a home feed) and **hard 60s** (SWR ceiling).

Invalidation on write (`invalidateFeedsOnNewPost`) deletes the author’s key and up to **500** follower keys. Celebrity fan-out of millions of deletes **is** the case where caching+invalidation makes the write path worse than the slow read. Remainder of followers wait for TTL. That is explicit, not an accident.

## Stampede (thundering herd) — two controls we actually run

When `feed:v1:{hot-user}` expires, 500 concurrent requests can all miss and all run the 800ms query → 400 extra DB connections for one key.

1. **Singleflight / request coalescing** — one in-flight promise per key (`createSingleflight`). Test: 20 parallel misses → **one** DB call. In Redis across processes: `SET lock:feed:… NX PX 1000` and others wait or serve stale.
2. **Stale-while-revalidate + probabilistic early refresh** — after soft TTL we still return the blob (`source: 'stale'`) and rebuild once in the background. In the last 4s of soft TTL, a fraction of requests refresh **before** expiry so the key never hits zero (xfetch-style). Tested with a injected clock and `random`.

(A third, not coded: jittered TTLs so 10k keys do not expire on the same second after a flush.)

## Consistency bug (real) and how we detect it

**Scenario:** Viewer blocks author B. Block row is in Postgres. A’s home feed is still `feed:v1:A` for up to 20s (or 60s hard). A refreshes and **still sees B’s post**. Same class of bug: unfriend, take-down, “remove from feed.”

**Detect:** do not trust the cache as the authorization layer. At serve time `filterBlockedAuthors` drops blocked ids and fires `onBlockedHit` → metric `feed.cached_blocked_author` + sample to logs. Alert if that counter is non-zero for 5m. QA: block, immediately reload, expect filter even before TTL. After `invalidate` of A’s key, the next miss is a clean DB read.

**Wrong key is worse than staleness:** `feed:global` (see `examples/global-key-antipattern.js`, not imported by feed code) makes 800ms look solved and leaks another user’s ranking. Caching made the product wrong.

## Recommendation for this home feed

| Choice | Why |
|---|---|
| Cache-aside Redis, key `feed:v1:{userId}` | Computed read, per-user ranking |
| Soft 20s / hard 60s | Hit ratio at 500 QPS; bounded staleness |
| Singleflight + SWR | Stampede on expiry |
| Invalidate author + ≤500 followers on post | Own timeline updates now; celebrities TTL |
| Serve-time blocklist filter | Privacy bug detectable |
| Not write-back | Would drop posts |
| Not a 5-minute TTL without SWR | Stampede every expiry |

When caching makes it **worse:** caching 5xx (outage becomes sticky), caching a personalized feed under one key, flushing Redis at deploy (synchronized expiry), storing multi-MB feeds (serialization > 800ms).

## Honesty

No Redis cluster and no 500 QPS load test in this submit. `npm test` / `node --test tests/caching.test.js` is the evidence (singleflight, SWR, early refresh, fan-out truncate, block metric, logger fallback).
