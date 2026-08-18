# URL shortener — 100M creates/day, 10B redirects/day, legal vs analytics

This pack is a working in-process model of the design (allocate → cache → redirect → hard-delete). We did **not** run 115k QPS against Redis. Numbers below are arithmetic.

## 1. Back of the envelope

Writes: 100e6 / 86400 ≈ **1,160 creates/s** (peak ×3 ≈ 3.5k).  
Reads: 10e9 / 86400 ≈ **116,000 redirects/s** (peak ×3 ≈ 350k). Read/write ≈ 100:1.

Storage, 5 years of mappings: 100e6 × 365 × 5 = **1.825×10^11** rows. ~300 B/row (code, url, timestamps, link_id) ≈ **55 TB** data, ~**110 TB** with indexes/replication.

Clicks: 10e9/day × ~40 B compact event × 365 × 5 ≈ **730 TB–1 PB** in a column store. Redirect bandwidth: 10e9 × ~200 B response (301 + headers) ≈ **2 GB/s** average egress from the edge.

Default TTL 1 year: at steady state ~36.5B live mappings, not the full 182B (expired rows are dropped like legal deletes: mapping gone, analytics stay).

## 2. Short codes

**8-char base62 from CSPRNG**, unique index, retry up to 8 times (`allocateCode`). Space 62^8 ≈ 2.18×10^14 ≫ 1.83×10^11 five-year creates, so collision rate is insert-time not “namespace exhausted.” Hash(url) is rejected: same URL would collide by design and would **block** two tenants shortening the same destination, and a legal delete of one mapping would be ambiguous. Counters/Snowflake avoid collisions but leak volume and need a HA allocator. Random + unique is enough; the DB unique index is the source of truth, retries handle races.

## 3. Diagram

```
[DNS] → [Anycast / CDN / LB]
            │
            ▼
     [redirect fleet] ──GET code──► [Redis cluster]
            │ miss / negative
            ▼
     [mapping DB]  (primary + replicas, shard by code)
            │
            ├── 301 Location: destination
            └── click event ──► [Kafka] ──► [ClickHouse analytics]
                                              keyed by link_id only

[create fleet] → mapping DB + cache SET
[legal worker] → DELETE mapping, DEL cache, audit(link_id, code, complaint)
                 does NOT write destination URL
```

## 4. Redirect flow (cache miss)

Create path also **SETs the cache** (so the first owner redirect is a hit). A true miss is after eviction or another DC. Test: `cache.del(code)` then redirect.

1. Edge receives `GET /{code}`.
2. Redis GET. **Hit live** → 301, enqueue click `{linkId, ts, country, referrer_host}`.
3. **Hit negative** (takedown/expiry) → 404, no Location.
4. **Miss** → read mapping DB by `code`.
   - Row missing → SET negative 30s, 404.
   - `now >= expires_at` → **hard-delete** mapping (URL gone), negative cache, 404.
   - Else SET live TTL min(1h, remaining TTL), 301, click event.
5. If **Redis is down**: fail open to DB (availability) but watch DB QPS; if **DB is down**: serve cache hits only, creates fail, misses 503 not a guessed 301.

## 5. 10× bottleneck

10× redirects ≈ **1.16M QPS**. Mapping DB will not survive a cache-hit-rate dip. The first wall is **analytics ingest** (10× = 100B events/day) and the second is **hot Redis keys**. Fix: (a) 301 at CDN with origin shield, (b) shard Redis and mappings by `code` prefix, (c) Kafka → ClickHouse for clicks, never write clicks to the mapping primary, (d) local singleflight on miss so a cold code does not stampede Postgres. Creates at 10× (12k/s) are still cheap next to reads.

## 6. Legal hard-delete vs indefinite analytics

Standard bit.ly: one table `(code, url, clicks)` and a tombstone or 404 page that still **stores the URL**. That fails Legal (URL remains) or Marketing (deleting the row drops counts).

**Split:**

| Store | Contains destination URL? | Takedown |
|---|---|---|
| `mappings (link_id, code, destination_url, expires_at)` | yes | **DELETE row** (hard). Cache DEL + negative. |
| `analytics (link_id, ts, country, referrer_host)` | **no** | untouched |
| `takedowns (link_id, code, complaint_id, at)` | **no** | insert |

`upholdTakedown` in `src/shortener.js` does this. Redirect after takedown is **404 without Location** — not a soft-delete and not “redirect to a 404 interstitial that still knows the URL.”

If we had **ignored Legal**: URL stays in mappings, replicas, Redis, maybe CDN — complaint is not actually honored. If we had **ignored Marketing**: `ON DELETE CASCADE` on analytics, dashboards go blank. If we had stored `destination_url` on click events, Legal delete of mappings would **leave the copyrighted URL in the warehouse** — the actual failure mode of “just keep logs.”

Remaining gap we do not pretend to have solved in this process: **backups/WAL** still contain the URL until retention. Production would crypto-shred (`destination_url` encrypted under a per-link key destroyed on takedown). Not implemented here.

## Honesty

`npm test` is the evidence (cache miss/hit, takedown 404, analytics without URL, expiry hard-delete, collision retry). No 5-year cluster.
