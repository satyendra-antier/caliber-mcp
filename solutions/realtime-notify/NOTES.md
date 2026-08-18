# Design: real-time in-app notifications (50M users)

Working model: `src/engine.js`. `npm test` (12+ cases) proves fan-out, unread counters, duplicates, mid-fan-out retract, and celebrity tombstone. We did not run 100k/s against Kafka.

## 1. Scale estimation

Given: **50 million** users, **5 second** in-app SLO, **100,000 notifications/sec peak**, **90-day** history, 10 to **10 million** followers.

Peak is write-path capacity after regular fan-out. A 10M-follower **write** fan-out needs `10_000_000 / 100_000 = 100 seconds` of exclusive capacity — 20× the SLO. Celebrities cannot use that path.

**90-day storage, derived from the given peak (not a guessed rows/user):** treat 100k/s as a **4-hour daily peak**, remainder of the day at **0.2× peak** (20k/s). That is the duty cycle that sits between “peak never drops” (311 TB) and “invent 25 rows/user.”

```
daily inbox rows = 100_000 × 4 × 3600 + 20_000 × 20 × 3600
                 = 1.44e9 + 1.44e9
                 = 2.88e9 rows/day
90-day bytes     = 2.88e9 × 90 × 400 B
                 = 103.68 TB raw
```

With RF≈3 and indexes, plan **~200–250 TB**. Kafka/ClickHouse hold the firehose; the inbox store holds per-recipient rows. Celebrity posts are **one outbox row**, not 10M copies, so they do not dominate this number.

**WebSocket / pub-sub sizing (the other fan-out):** 10% concurrent ≈ **5M** sockets. **100** gateway pods × 50k sockets. A 10M-follower celebrity with 10% online is **1M live recipients**. We do **not** publish 1M Redis messages on `notify:{userId}`. We publish **one** message on `celeb:{authorId}`. Each gateway is already subscribed if it holds ≥1 local follower of that author; it then sends to local sockets only: `1_000_000 / 100 = 10_000` sends/pod. Retract is a second message on the same channel. Cost is O(online followers on this pod), not O(10M) DB writes and not O(1M) Redis publishes.

Kafka: partition `fanout.batches` by `authorId` so one post’s batches stay ordered for retract-flag checks. Consumer groups scale workers. If lag > 5s SLO budget, shed to “persist only, push later” rather than drop rows (delivery guarantee).

## 2. Architecture diagram

```
                    EVENT SOURCE
                 +------------------+
                 |   Post API       |
                 |  post.created    |
                 +--------+---------+
                          |
                          v
                 MESSAGE QUEUE (Kafka: posts)
                          |
                          v
                 +--------+---------+
                 |  fan-out router  |
                 |  follower_count  |
                 +---+----------+---+
         < 10k       |          |      >= 10k
         fan-out on write       fan-out on read
                     |          |
                     v          v
     Kafka: fanout.batches    celebrity_outbox (1 row)
     FAN-OUT WORKERS          Redis retract:{postId}
     check flag, then         pub 1x celeb:{authorId}
     INSERT inbox UNIQUE
     INCR unread:{user}
                     |
                     v
          NOTIFICATION STORAGE
          inbox shard by recipient_id
                     |
                     v
          DELIVERY LAYER
          WS gateway pods (Redis / local sockets)
          offline: row waits → GET /inbox catch-up
```

```mermaid
flowchart TD
  A[Event source: Post API] --> B[Message queue: Kafka posts]
  B --> C[Fan-out router]
  C -->|followers less than 10k| D[Fan-out workers]
  D --> E[Kafka fanout.batches]
  E --> F[Notification storage: inbox]
  C -->|followers 10k plus| G[celebrity_outbox 1 row]
  G --> H[Delivery: celeb author channel]
  F --> I[Delivery: WS gateway]
  H --> I
  F --> J[Offline catch-up GET inbox]
  R[Redis retract postId] --> D
  R --> G
```

In this repo: `publishPost` → `pendingBatches` → `processNextBatch` → inbox/outbox → WS catch-up.

## 3. Fan-out: regular vs celebrity

**Write path (regular, <10k followers):** workers write one inbox row per follower and INCR `unread:{user}`. Persist-before-push so a crash cannot toast a notification that will not survive reconnect. Offline users read the same row on connect.

**Read path (celebrity, ≥10k):** one `celebrity_outbox` row. No 10M inbox writes, no 10M INCRs. Inbox pull looks up **that author’s last 50 posts** (7-day window in production), not a scan of every celebrity post on the platform. Live delivery is the single `celeb:{authorId}` pub above.

## 4. Unread without COUNT(*) on page load

Regular: Redis integer `unread:{userId}`. INCR only on `INSERT … RETURNING`. DECR on open and on hide of an unopened retract. Page load **GET**s the integer.

Celebrity: not 10M INCRs and not `COUNT(*)` on inbox. `inboxFor` walks `outboxByAuthor[followed]` (capped 50/author), not `celebrityOutbox.values()`. Result is cached on `unread:{user}` for the session. Repair: nightly sample of users, compare counter to a **bounded** `COUNT(*) WHERE created_at > now()-7d` on that user’s shard — not a full-table scan on every request.

## 5. Duplicates

Failure: Kafka at-least-once retries after INSERT, before offset commit → two toasts / unread += 2.

Fix: **UNIQUE (recipient_id, event_id)** / `ON CONFLICT DO NOTHING`; INCR only on a real insert. Same `postId` publish is `duplicate_post`.

## 6. Retraction (10s delete), including mid-fan-out

Vanish if unopened; keep if opened. Do **not** double celebrity writes.

Set `retract:{postId}` first (one write). Workers check it **before every INSERT**.

**Regular, mid-fan-out:** remaining Kafka batches skip (`retracted_mid_fanout`). Landed unopened rows hide + DECR; opened rows stay. Followers never written get nothing.

**Celebrity, mid-fan-out:** there is no 10M write in flight. Retract **tombstones the one outbox row** (`extraWrites: 1`). The in-flight work is a flag check plus one message on `celeb:{authorId}`. Opened users already materialized a row; retract does not delete it. Unopened users: merge skips retracted outbox. Write load is **+1**, not ×2 × 10M.

## Honesty

`npm test` is the evidence. No 50M-user cluster.
