'use strict';

function createSingleflight() {
  const inflight = new Map();

  async function doOnce(key, fn) {
    if (inflight.has(key)) {
      return inflight.get(key);
    }
    const p = Promise.resolve()
      .then(fn)
      .finally(() => {
        inflight.delete(key);
      });
    inflight.set(key, p);
    return p;
  }

  return { doOnce, inflight };
}

module.exports = { createSingleflight };
