# Follow-ups

## Ledger
ACID: crash after debit without journal = wrong balance. Postgres txn rolls both. Mongo two-step is that bug.

## Event stream
80k/s heap in PG dies. Cassandra (user_id, hour_bucket) + clustering occurred_at. 24h query = 24 partitions, not a seq scan.

## Catalogue
Mongo for weekly merchandising fields. Indexes still required for price/category. JSONB does not remove that tax. Hybrid SKU in PG + document is allowed.
