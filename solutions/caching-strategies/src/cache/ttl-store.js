'use strict';

/**
 * In-process TTL map standing in for Redis. Production would be ioredis GET/SET EX.
 * Soft TTL (visible to callers) vs hard TTL (drop). Stale hits enable SWR.
 */
function createTtlStore({ now = () => Date.now() } = {}) {
  const rows = new Map();

  function getEntry(key) {
    const row = rows.get(key);
    if (!row) return null;
    if (now() >= row.hardExpireAt) {
      rows.delete(key);
      return null;
    }
    return row;
  }

  return {
    get(key) {
      const row = getEntry(key);
      if (!row) return { hit: false, stale: false, value: undefined };
      const stale = now() >= row.softExpireAt;
      return { hit: true, stale, value: row.value, softExpireAt: row.softExpireAt, hardExpireAt: row.hardExpireAt };
    },
    set(key, value, { softTtlMs, hardTtlMs }) {
      const t = now();
      rows.set(key, {
        value,
        softExpireAt: t + softTtlMs,
        hardExpireAt: t + hardTtlMs,
      });
    },
    del(key) {
      rows.delete(key);
    },
    size() {
      return rows.size;
    },
  };
}

module.exports = { createTtlStore };
