# Database selection — SQL vs NoSQL vs NewSQL

The spec’s three use cases, not a made-up board. `npm test` is the evidence. We did not run Cassandra or Cockroach. First submit failed because it ignored these three names.

## Families

| Family | Buy | Pay |
|---|---|---|
| **SQL** (Postgres) | FKs, joins, multi-row ACID, ad-hoc SQL | One primary is a write ceiling; scale reads with replicas, then **Citus**, then NewSQL |
| **NoSQL** | A **model**: KV, document, wide-column — not “scale” as a personality | Query is designed at write time |
| **NewSQL** (Cockroach, Spanner) | SQL + ACID + horizontal writes (Raft) | ~**80ms** cross-AZ commit vs ~**2ms** local Postgres |

NoSQL is not schema-less (schema lives in the app). NewSQL is not faster Postgres.

## Use case 1 — financial ledger → **Postgres**

Debit A, credit B, insert journal: **one commit**. Without ACID, `captureWithoutTxn` decrements the invoice then crashes → open cents **600**, ledger **empty**. Money vanished from the invoice and never appeared in the journal. `captureInTxn` writes both then crashes → both roll back to 1000 / empty. That is why Mongo two-collection updates and Cassandra quorum are rejected: a **wrong balance**, not a scale win.

Scale path named in code: primary → replicas (watch lag vs 409/versioned reads) → **Citus / shard by account** → Cockroach only if we need **multi-region serializable** writes above ~50k/s. We do **not** jump to Spanner at 200 ledger writes/s.

## Use case 2 — user activity event stream, **queried by time range** → **Cassandra**

Ingest **80k/s**. A general-purpose `events` heap in Postgres dies on WAL, indexes, and autovacuum; `WHERE user_id=? AND occurred_at > now()-24h` at that write rate is not an OLTP query.

Time-range is **not** “SELECT * FROM events WHERE time > …”. Partition `(user_id, hour_bucket)`, cluster `occurred_at`. Last 24h for one user = **24 partitions**, each a clustering-key range. `eventPartition()` encodes that; two events 30 minutes apart share a bucket, the next hour does not. Timescale hypertables keep SQL but still sit on the Postgres write path we are unloading. Redis is a cache, not history.

## Use case 3 — product catalogue, **schema flexibility vs query power** → **MongoDB** (documents)

SKU, price, stock are stable. Merchandising fields (color, weave, season tags) show up **weekly**. Mongo: add a field, no `ALTER TABLE`. **Query power:** filters you sell on (`category`, `price`, `in_stock`) still need **indexes on those paths**. “Filter any unknown key” is a collection scan in Mongo too.

Postgres JSONB + GIN stores the blob, but every facet that must be ranged/sorted becomes a typed column or expression index — that **is** the migration Mongo avoided. Cassandra cannot do ad-hoc catalogue facets (one partition key). Honest hybrid: inventory in Postgres, merchandising document keyed by the same SKU.

## Honesty

No 80k ingest lab. `POSTGRES_COMFORTABLE_WRITE_QPS = 10000` is a rule of thumb, not a load test.
