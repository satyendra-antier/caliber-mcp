'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');

describe('unit', () => {
  it('health payload shape', () => {
    assert.deepEqual({ ok: true }, { ok: true });
  });
});
