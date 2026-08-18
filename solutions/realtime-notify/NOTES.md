# Design: real-time in-app notifications (50M users)

This pack is a working model of the production design (`src/engine.js`). We did not run 100k writes/sec against Kafka. Numbers below are arithmetic; `npm test` is the evidence for fan-out, unread counters, duplicates, and retraction.

## 1. Scale estimation

Given: **50 million** users, **5 second** in-app SLO, **100,000 notifications/sec** at peak, **90-day** history, follower counts from 10 to **10 million**.

Peak is the pipeline capacity after regular fan-out, not posts/sec. If one celebrity post fanned out on write to 10M followers, that single event would need `10_000_000 / 100_000 = 100 seconds` of exclusive write capacity — twenty times the SLO. That is why celebrities cannot share the write path.

Storage, hybrid path (inbox rows only for regular authors + materialized opens, not a copy per celebrity follower):

- ~25 durable inbox rows/user/day × 50M × 90 × ~400 B/row (ids, type, small JSON, timestamps, index share) ≈ **45 TB** raw.
- With replicas/indexes, plan **~90–135 TB** for 90 days, then TTL drop.
- Sustained 100k/s × 86400 × 90 × 400 B ≈ 311 TB is the *upper bound if peak never dropped*; we do not size disks to that. Kafka/ClickHouse hold the firehose; the inbox store holds per-user rows.

WebSockets: assume 10% concurrent ≈ **5M** connections. At 50–100k sockets per gateway, **50–100** gateway pods. Sticky LB or Redis pub/sub so a notify event reaches the pod that owns the socket. Heartbeat + reconnect with `last_event_id`; offline users have no socket — they read the inbox on next connect (catch-up). Gateways subscribe per connected user, never to a global “all notifications” channel.

## 2. Architecture

```
[Post API] --post.created--> [Kafka: posts]
                                 |
                                 v
                    [router: follower_count ?]
                     /                        \
          < 10k: fan-out on write          >= 10k: fan-out on read
          enqueue follower-id batches      write 1 row celebrity_outbox
                     |                        |
                     v                        v
            [Kafka: fanout.batches]    [Redis retract:{postId}]
                     |                  [pub: celeb:{author} for online]
                     v
            [workers] --check retract flag--> skip if set
                     |
                     | INSERT inbox (recipient_id, event_id) UNIQUE
                     | INCR unread:{user}
                     v
            [Inbox store (Cassandra/Dynamo/PG shard by recipient)]
                     |
                     +--> [WS gateway] Redis pub/sub notify:{userId}
                     +--> offline: row waits; GET /inbox on connect
```

Pipeline in this repo: `publishPost` → `pendingBatches` → `processNextBatch` → inbox/outbox → `pushes` / WebSocket catch-up.

## 3. Fan-out: regular vs celebrity

**Fan-out on write** (regular): at post time, workers write one inbox row per follower and INCR that user’s unread counter. Latency is O(followers) but bounded by the 10k threshold and batching (500 IDs/message). Online users get a WS push after the row exists (persist-before-push so a crash cannot show a notification that will not survive reconnect). Offline users see the same row on catch-up.

**Fan-out on read** (celebrity): write **one** `celebrity_outbox` row keyed by `postId`. Do not write 10M inbox rows and do not INCR 10M counters. Inbox pull merges recent unretracted outbox posts from authors the user follows. Currently-online followers receive a **live pub/sub** of the post id (connection-count, not 10M DB writes). That is what keeps the 5s SLO for a 10M-follower account: the slow work is a bounded merge at read time, not a 100-second write storm.

Threshold 10k is a knob: raise it if write capacity grows; lower it if inbox pull merge is too heavy.

## 4. Unread count without COUNT(*)

Each user has a Redis (or denormalized column) **`unread:{userId}`** integer.

- Write-path insert that actually lands (`ON CONFLICT DO NOTHING … RETURNING`) → `INCR`.
- Open/ack → `DECR` (floor 0).
- Retract of an **unopened** write-path row → `DECR`.
- Page load **GETs the integer**. A nightly repair job reconciles drift from a sample of users; it is not on the request path.

Celebrity contribution is **not** 10M INCRs. It is computed on inbox pull as “unretracted outbox posts since `last_seen` that this user has not materialized,” then cached on the same `unread:{userId}` for the session. The test `getUnread` is that O(1) counter; `inboxFor` adds the bounded celebrity merge, never `COUNT(*)` over the notifications table.

## 5. Duplicates

Workers are at-least-once (Kafka retry, crash after INSERT before offset commit). Failure mode: the same `(recipient_id, event_id)` is processed twice and the user sees two toasts / unread += 2.

Prevention: **UNIQUE (recipient_id, event_id)** with `ON CONFLICT DO NOTHING`. Unread INCR only on a successful insert. Re-publishing the same `postId` is a no-op (`duplicate_post`). The engine models this as an inbox Map keyed by `user:post:{id}`.

## 6. Retraction (10s delete) — including mid-fan-out

Product: if A deletes within 10s, the notification **vanishes for anyone who has not opened it** and **must not vanish** for anyone who already has. Leadership worry: a second fan-out on the celebrity path doubles 10M writes.

**Immediate (one write, both paths):** set Redis `retract:{postId}` and `posts.retracted_at`. Workers consult this **before every INSERT**.

**Regular path, mid-fan-out:** some batches already wrote inbox rows; later batches are still in Kafka. In-flight workers see the flag and **skip remaining inserts** (`retracted_mid_fanout`) — those followers never get a row. Already-written **unopened** rows are hidden (`hidden=true`) and unread is decremented; **opened** rows are left untouched. There is no delete of opened history.

**Celebrity path, mid-fan-out:** there is no 10M write in flight. The “fan-out” is (a) one outbox row and (b) pub/sub to currently connected gateways. Retract is a **tombstone on that single outbox row** (`extraWrites: 1`). Remaining live pushes abort when they see the flag. Clients that already **opened** have a materialized inbox row (`read_materialized`); retract does not delete it. Clients that never opened: feed merge skips retracted outbox posts, so the notification vanishes. Write load on the celebrity path is **+1**, not ×2 × 10M.

That is the answer to “what happens to a notification that’s mid-fan-out when a retraction occurs”: **unwritten batches never land; unopened landed rows hide; opened rows stay; celebrity in-flight work is a flag check plus one tombstone, not a second follower walk.**

## Honesty

`npm test` proves hybrid writes, O(1) unread, idempotent retries, mid-fan-out skip, celebrity tombstone, and offline catch-up. No 50M-user cluster.
