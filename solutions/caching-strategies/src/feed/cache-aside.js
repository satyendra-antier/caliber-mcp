'use strict';

const { feedKey, assertUserId } = require('./keys');

const SOFT_TTL_MS = 20_000;
const HARD_TTL_MS = 60_000;
const EARLY_REFRESH_WINDOW_MS = 4_000;

function defaultLogger() {
  return {
    warn(...args) {
      console.warn(...args);
    },
  };
}

function resolveLogger(logger) {
  if (logger && typeof logger.warn === 'function') return logger;
  return defaultLogger();
}

/**
 * Cache-aside + stale-while-revalidate + singleflight.
 * Probabilistic early refresh: in the last EARLY_REFRESH_WINDOW_MS of soft TTL,
 * some requests trigger a rebuild while others still get the cached value.
 */
function createFeedCache({ store, loadFromDb, singleflight, random = Math.random, logger }) {
  const log = resolveLogger(logger);

  function shouldEarlyRefresh(softExpireAt, now) {
    const remaining = softExpireAt - now;
    if (remaining <= 0 || remaining > EARLY_REFRESH_WINDOW_MS) return false;
    return random() < 1 - remaining / EARLY_REFRESH_WINDOW_MS;
  }

  async function rebuild(userId) {
    const key = feedKey(userId);
    return singleflight.doOnce(key, async () => {
      const items = await loadFromDb(userId);
      store.set(key, items, { softTtlMs: SOFT_TTL_MS, hardTtlMs: HARD_TTL_MS });
      return items;
    });
  }

  async function getHomeFeed(userId, { now = Date.now() } = {}) {
    assertUserId(userId);
    const key = feedKey(userId);
    const got = store.get(key);

    if (got.hit && !got.stale) {
      if (shouldEarlyRefresh(got.softExpireAt, now)) {
        rebuild(userId).catch((err) => log.warn('early_refresh_failed', err?.code || err?.message));
      }
      return { items: got.value, source: 'cache' };
    }

    if (got.hit && got.stale) {
      rebuild(userId).catch((err) => log.warn('swr_rebuild_failed', err?.code || err?.message));
      return { items: got.value, source: 'stale' };
    }

    const items = await rebuild(userId);
    return { items, source: 'db' };
  }

  return { getHomeFeed, SOFT_TTL_MS, HARD_TTL_MS, EARLY_REFRESH_WINDOW_MS };
}

module.exports = { createFeedCache, SOFT_TTL_MS, HARD_TTL_MS, EARLY_REFRESH_WINDOW_MS };
