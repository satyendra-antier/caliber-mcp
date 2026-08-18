'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { createStores } = require('../src/stores');
const { createCache } = require('../src/cache');
const { createShortener } = require('../src/shortener');
const { allocateCode, CODE_LEN } = require('../src/codes');
const { ShortenerError } = require('../src/errors');

function setup(clock) {
  const now = clock || (() => Date.now());
  const store = createStores();
  const cache = createCache({ now });
  const api = createShortener({ store, cache, now });
  return { store, cache, api, now };
}

describe('scale constants used in the memo', () => {
  it('8-char base62 space is larger than 5-year URL volume', () => {
    const space = 62 ** CODE_LEN;
    const fiveYearUrls = 100_000_000 * 365 * 5;
    assert.ok(space > fiveYearUrls * 100);
  });
});

describe('shorten + redirect', () => {
  it('rejects non-http URLs', async () => {
    const { api } = setup();
    await assert.rejects(() => api.shorten('ftp://x'), (e) => e instanceof ShortenerError && e.code === 'invalid_url');
  });

  it('cache miss loads DB then cache hit sets cached true', async () => {
    const { api, cache } = setup();
    const { code } = await api.shorten('https://example.com/a');
    cache.del(code);
    const miss = api.redirect(code, { country: 'IN' });
    assert.equal(miss.status, 301);
    assert.equal(miss.cached, false);
    assert.equal(miss.location, 'https://example.com/a');
    const hit = api.redirect(code, { country: 'IN' });
    assert.equal(hit.cached, true);
    assert.equal(hit.status, 301);
  });
});

describe('legal hard-delete vs marketing analytics', () => {
  it('removes the mapping immediately and keeps click rows without destinationUrl', async () => {
    const { api, store } = setup();
    const { code, linkId } = await api.shorten('https://piracy.example/movie');
    api.redirect(code);
    api.redirect(code);
    const complaintId = '11111111-1111-4111-8111-111111111111';
    const result = api.upholdTakedown(code, complaintId);
    assert.equal(result.deleted, true);
    assert.equal(store.getByCode(code), null);
    const gone = api.redirect(code);
    assert.equal(gone.status, 404);
    const stats = api.analyticsForLink(linkId);
    assert.equal(stats.count, 2);
    assert.equal(stats.containsDestinationUrl, false);
    assert.equal(store.takedowns[0].complaintId, complaintId);
    assert.equal('destinationUrl' in store.takedowns[0], false);
  });

  it('does not 301 to a 404 interstitial — mapping is gone, not a tombstone with URL', async () => {
    const { api } = setup();
    const { code } = await api.shorten('https://gone.example/');
    api.upholdTakedown(code, '22222222-2222-4222-8222-222222222222');
    const r = api.redirect(code);
    assert.equal(r.status, 404);
    assert.equal(r.location, undefined);
  });
});

describe('expiry and collisions', () => {
  it('expired mapping is hard-deleted (no URL left) and 404s', async () => {
    let t = 1_000;
    const { api, store } = setup(() => t);
    const { code } = await api.shorten('https://example.com/old', { ttlMs: 10 });
    t += 11;
    const r = api.redirect(code);
    assert.equal(r.status, 404);
    assert.equal(store.getByCode(code), null);
  });

  it('allocateCode retries when exists() is true then false', async () => {
    let n = 0;
    const code = await allocateCode(async () => {
      n += 1;
      return n === 1;
    });
    assert.equal(typeof code, 'string');
    assert.equal(code.length, CODE_LEN);
    assert.equal(n, 2);
  });
});
