'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { searchProducts } = require('../src/search');
const { applyFilters } = require('../src/query');

const GAMING_Q = 'something under a hundred bucks for gaming';

describe('unknown category relaxation', () => {
  it('BEFORE: equality on hallucinated category gaming returns zero despite Pulse Gaming Headset', () => {
    const naive = applyFilters({
      category: 'gaming',
      maxPriceGbp: 100,
      keywords: ['gaming'],
    });
    assert.equal(naive.rows.length, 0);
  });

  it('AFTER: demote unknown category to keyword, keep maxPrice 100, find Audio gaming headset', async () => {
    const out = await searchProducts(GAMING_Q, {
      complete: async () =>
        JSON.stringify({ category: 'gaming', maxPriceGbp: 100, keywords: ['gaming'] }),
      logger: { warn() {}, info() {} },
    });
    assert.equal(out.meta.relaxation.kind, 'unknown_category_to_keyword');
    assert.equal(out.meta.filters.category, null);
    assert.equal(out.meta.filters.maxPriceGbp, 100);
    const names = out.products.map((p) => p.name);
    assert.ok(names.includes('Pulse Gaming Headset'));
    assert.ok(names.includes('Console Controller Grip'));
    assert.ok(!names.includes('Mechanical Keyboard'));
  });
});

describe('LLM failure never crashes', () => {
  it('invalid JSON → keyword fallback 200-path', async () => {
    const out = await searchProducts('noise-cancelling headphones under £100', {
      complete: async () => 'not-json {{{',
      logger: { warn() {}, info() {} },
    });
    assert.equal(out.meta.source, 'keyword_fallback');
    assert.ok(Array.isArray(out.products));
  });

  it('thrown LLM → keyword fallback', async () => {
    const out = await searchProducts('headphones', {
      complete: async () => {
        throw new Error('429');
      },
      logger: { warn() {}, info() {} },
    });
    assert.equal(out.meta.source, 'keyword_fallback');
    assert.ok(out.products.some((p) => /headphone|headset|buds/i.test(p.name)));
  });
});
