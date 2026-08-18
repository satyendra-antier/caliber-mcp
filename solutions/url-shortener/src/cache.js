'use strict';

/** In-process stand-in for Redis. Production: GET/SET EX + DEL on takedown. */
function createCache({ now = () => Date.now() } = {}) {
  const rows = new Map();

  return {
    get(code) {
      const row = rows.get(code);
      if (!row) return undefined;
      if (now() >= row.expireAt) {
        rows.delete(code);
        return undefined;
      }
      return row.value;
    },
    set(code, value, ttlMs) {
      rows.set(code, { value, expireAt: now() + ttlMs });
    },
    del(code) {
      rows.delete(code);
    },
    size() {
      return rows.size;
    },
  };
}

module.exports = { createCache };
