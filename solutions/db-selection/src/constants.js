'use strict';

const FAMILIES = Object.freeze({
  SQL: 'sql',
  NOSQL: 'nosql',
  NEWSQL: 'newsql',
});

const STORES = Object.freeze({
  POSTGRES: 'postgres',
  TIMESCALEDB: 'timescaledb',
  MONGODB: 'mongodb',
  CASSANDRA: 'cassandra',
  REDIS: 'redis',
  COCKROACH: 'cockroachdb',
  CITUS: 'citus',
});

/** Comfortable single-primary OLTP writes (rule of thumb, not a benchmark we ran). */
const POSTGRES_COMFORTABLE_WRITE_QPS = 10_000;

/** Event stream in the spec: high ingest + time-range reads. */
const EVENT_INGEST_QPS = 80_000;

/** NewSQL / Spanner-class: SQL + ACID + multi-region writes. */
const NEWSQL_WRITE_QPS_TRIGGER = 50_000;
const NEWSQL_CROSS_AZ_COMMIT_MS = 80;
const LOCAL_PG_COMMIT_MS = 2;

/** Cassandra time-bucket width so a range query hits few partitions. */
const EVENT_BUCKET_HOURS = 1;

module.exports = {
  FAMILIES,
  STORES,
  POSTGRES_COMFORTABLE_WRITE_QPS,
  EVENT_INGEST_QPS,
  NEWSQL_WRITE_QPS_TRIGGER,
  NEWSQL_CROSS_AZ_COMMIT_MS,
  LOCAL_PG_COMMIT_MS,
  EVENT_BUCKET_HOURS,
};
