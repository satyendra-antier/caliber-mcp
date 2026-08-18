# Follow-ups — Caching

## Q1 conceptual — aside vs through vs back

Cache-aside: app loads on miss; right for a computed feed. Write-through: row + cache together; profiles not feeds. Write-back: cache then DB later — not for posts. Read-through: library loads; ranking/blocklist stay in app so we keep aside.

## Q2 design — 20s not 5min

500 QPS × 0.8s = ~400 in-flight queries uncached. 20s soft TTL is enough hit-rate. 5min without SWR is a stampede every expiry and a long privacy window. Soft 20 / hard 60 returns stale while one rebuild runs.

## Q3 stampede + celebrity invalidation

Singleflight: one DB per key. SWR: miss after soft TTL still serves blob. Celebrity: do not DEL millions of follower keys; cap 500 and let TTL cover the rest. Metric `feed.cached_blocked_author` on serve-time filter — cache is not the ACL.

## When cache is worse

Global key, cached 5xx, deploy FLUSHALL, huge values slower than the 800ms query.
