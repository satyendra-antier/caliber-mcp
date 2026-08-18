'use strict';

const {
  EVENT_BUCKET_HOURS,
  EVENT_INGEST_QPS,
  FAMILIES,
  NEWSQL_WRITE_QPS_TRIGGER,
  POSTGRES_COMFORTABLE_WRITE_QPS,
  STORES,
} = require('./constants');
const { SelectionError } = require('./errors');

const USE_CASES = Object.freeze({
  financial_ledger: {
    id: 'financial_ledger',
    access: 'multi-row money: debit account A, credit B, insert journal in one commit',
    consistency: 'ACID non-negotiable',
    peakWriteQps: 200,
    timeRangeQuery: false,
    flexibleAttrs: false,
    money: true,
    multiRegion: false,
  },
  activity_event_stream: {
    id: 'activity_event_stream',
    access: 'append-only user activity; query by user_id + time range (last 24h / last 7d)',
    consistency: 'at-least-once ingest ok; reads are time scans not joins',
    peakWriteQps: EVENT_INGEST_QPS,
    timeRangeQuery: true,
    flexibleAttrs: false,
    money: false,
    multiRegion: false,
  },
  product_catalogue: {
    id: 'product_catalogue',
    access: 'SKU/price/inventory are fixed; merchandising attrs (color, material, season tags) appear weekly without a migration',
    consistency: 'price/stock must be typed; extra attrs evolve',
    peakWriteQps: 500,
    timeRangeQuery: false,
    flexibleAttrs: true,
    money: false,
    queryPowerNeeded: ['category', 'price', 'in_stock', 'one vendor facet'],
  },
  global_ledger_future: {
    id: 'global_ledger_future',
    access: 'same SQL ledger, serializable across regions at 80k writes/s',
    consistency: 'ACID + horizontal writes',
    peakWriteQps: 80_000,
    money: true,
    multiRegion: true,
  },
});

function reject(store, reason) {
  return { store, reason };
}

/**
 * Partition key for the event stream so a time-range query is a clustering-key
 * scan inside one (or few) buckets, not a cluster-wide scatter.
 */
function eventPartition(userId, occurredAtMs, bucketHours = EVENT_BUCKET_HOURS) {
  if (!userId) throw new SelectionError('missing_user');
  const ms = bucketHours * 3600 * 1000;
  const bucket = Math.floor(Number(occurredAtMs) / ms) * ms;
  return { partitionKey: `${userId}:${bucket}`, clustering: Number(occurredAtMs) };
}

function recommend(useCaseId) {
  const w = USE_CASES[useCaseId];
  if (!w) throw new SelectionError('unknown_use_case', useCaseId);

  if (w.id === 'financial_ledger') {
    return {
      family: FAMILIES.SQL,
      store: STORES.POSTGRES,
      rejected: [
        reject(STORES.MONGODB, 'two collections without one commit desyncs the ledger (see ledger-antipattern)'),
        reject(STORES.CASSANDRA, 'tunable quorum is not a double-entry journal'),
        reject(STORES.COCKROACH, 'single-region 200 writes/s does not pay Raft RTT; scale path is replicas then Citus, not Spanner on day one'),
      ],
      scalePath: 'primary → read replicas (watch replay lag on 409 versions) → Citus/shard by account → NewSQL only if multi-region serializable writes exceed the primary',
    };
  }

  if (w.id === 'activity_event_stream') {
    return {
      family: FAMILIES.NOSQL,
      store: STORES.CASSANDRA,
      rejected: [
        reject(
          STORES.POSTGRES,
          `${EVENT_INGEST_QPS}/s appends bloat WAL/indexes; time-range on a fat events table is a seq scan or a brittle BRIN at this ingest`
        ),
        reject(
          STORES.TIMESCALEDB,
          'Timescale keeps SQL and hypertables help, but 80k/s ingest still contends on the same Postgres write path we are trying to unload from OLTP'
        ),
        reject(STORES.REDIS, 'not durable user history; TTL cache is not the stream'),
      ],
      timeRange: {
        partition: '(user_id, hour_bucket)',
        clustering: 'occurred_at',
        how: 'GET last 24h = one user + 24 hour partitions, scan clustering keys in range — not SELECT * WHERE time > now()-1d on a heap',
      },
    };
  }

  if (w.id === 'product_catalogue') {
    return {
      family: FAMILIES.NOSQL,
      store: STORES.MONGODB,
      rejected: [
        reject(
          STORES.POSTGRES,
          'JSONB+GIN can store unknown keys but every new merchandising facet that must be filtered/sorted still wants a typed column or expression index — that is the query-power tax of “flexible schema in SQL”'
        ),
        reject(STORES.CASSANDRA, 'ad-hoc catalogue filters are not a single partition key'),
      ],
      tradeOff: {
        flexibility: 'new attributes are fields on the document; no ALTER TABLE per fashion season',
        queryPower: 'equality/range on SKU, price, category still need indexes declared on those paths; “filter any unknown key” is a collection scan in Mongo too',
        hybrid: 'inventory/price can stay Postgres if finance owns it; catalogue documents for merchandising — two stores, one SKU id',
      },
    };
  }

  if (w.id === 'global_ledger_future' && w.peakWriteQps >= NEWSQL_WRITE_QPS_TRIGGER && w.multiRegion) {
    return {
      family: FAMILIES.NEWSQL,
      store: STORES.COCKROACH,
      rejected: [
        reject(STORES.POSTGRES, 'one primary cannot take 80k serializable writes across regions'),
        reject(STORES.CASSANDRA, 'money still needs SQL + ACID'),
      ],
    };
  }

  throw new SelectionError('unmapped_use_case', useCaseId);
}

module.exports = { USE_CASES, recommend, eventPartition };
