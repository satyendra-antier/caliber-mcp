# Follow-ups — URL shortener

## Q1 scale
116k redirects/s, 1.16k creates/s. 5y mappings ~55TB. Analytics is bigger than mappings. 8-char base62, unique retry, not hash(url).

## Q2 cache miss
Redis miss → DB by code → negative 30s if missing/expired (expired hard-deletes URL) → else fill Redis min(1h, remaining) → 301 + click {linkId} not {url}. Redis down: DB. DB down: cache hits only, miss 503.

## Q3 legal vs marketing
Hard DELETE mapping + cache. Analytics keyed by link_id never had the URL. Tombstone-with-URL fails legal. CASCADE analytics fails marketing. URL on click rows fails legal after mapping delete. Backups/WAL still a gap unless crypto shred.
