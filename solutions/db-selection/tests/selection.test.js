'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { EVENT_BUCKET_HOURS, FAMILIES, STORES, EVENT_INGEST_QPS } = require('../src/constants');
const { recommend, eventPartition, USE_CASES } = require('../src/recommend');
const { SelectionError } = require('../src/errors');
const { createMongoishLedger, createPgLedger } = require('../src/ledger-antipattern');

describe('use case 1: financial ledger', () => {
  it('recommends Postgres because ACID is non-negotiable', () => {
    const r = recommend('financial_ledger');
    assert.equal(r.family, FAMILIES.SQL);
    assert.equal(r.store, STORES.POSTGRES);
    assert.match(r.scalePath, /Citus/);
    assert.ok(r.rejected.some((x) => x.store === STORES.MONGODB));
    assert.ok(r.rejected.some((x) => x.store === STORES.CASSANDRA));
  });

  it('without a txn, crash after invoice debit leaves no journal row', async () => {
    const db = createMongoishLedger();
    db.seedInvoice('inv1', 1000);
    await assert.rejects(() => db.captureWithoutTxn('inv1', 400, { crashAfterInvoice: true }), /crash_after_invoice/);
    assert.equal(db.invoices.get('inv1').openCents, 600);
    assert.equal(db.ledger.size, 0);
  });

  it('Postgres-shaped txn rolls debit and journal back together', async () => {
    const db = createPgLedger();
    db.seedInvoice('inv1', 1000);
    await assert.rejects(() => db.captureInTxn('inv1', 400, { crash: true }), /crash_in_txn/);
    assert.equal(db.invoices.get('inv1').openCents, 1000);
    assert.equal(db.ledger.length, 0);
  });
});

describe('use case 2: activity event stream + time range', () => {
  it('does not use general-purpose Postgres at 80k ingest', () => {
    const r = recommend('activity_event_stream');
    assert.equal(r.store, STORES.CASSANDRA);
    assert.equal(USE_CASES.activity_event_stream.peakWriteQps, EVENT_INGEST_QPS);
    assert.ok(r.rejected.some((x) => x.store === STORES.POSTGRES));
    assert.equal(r.timeRange.clustering, 'occurred_at');
  });

  it('maps a 24h query to hour buckets on (user_id, bucket) not a heap scan', () => {
    const start = Date.UTC(2026, 7, 17, 10, 0, 0);
    const a = eventPartition('u1', start);
    const b = eventPartition('u1', start + 30 * 60 * 1000);
    const nextHour = eventPartition('u1', start + EVENT_BUCKET_HOURS * 3600 * 1000);
    assert.equal(a.partitionKey, b.partitionKey);
    assert.ok(a.clustering < b.clustering);
    assert.notEqual(a.partitionKey, nextHour.partitionKey);
    assert.match(a.partitionKey, /^u1:/);
  });
});

describe('use case 3: product catalogue flexibility vs query power', () => {
  it('picks Mongo for evolving merchandising attrs and states the index tax', () => {
    const r = recommend('product_catalogue');
    assert.equal(r.family, FAMILIES.NOSQL);
    assert.equal(r.store, STORES.MONGODB);
    assert.match(r.tradeOff.flexibility, /ALTER TABLE/i);
    assert.match(r.tradeOff.queryPower, /indexes/i);
    assert.ok(r.rejected.some((x) => x.store === STORES.POSTGRES));
  });
});

describe('NewSQL is the later ledger, not the first', () => {
  it('global multi-region 80k serializable → Cockroach', () => {
    const r = recommend('global_ledger_future');
    assert.equal(r.family, FAMILIES.NEWSQL);
    assert.equal(r.store, STORES.COCKROACH);
  });
});

describe('unknown', () => {
  it('throws SelectionError', () => {
    assert.throws(() => recommend('graphql_lake'), (e) => e instanceof SelectionError && e.code === 'unknown_use_case');
  });
});
