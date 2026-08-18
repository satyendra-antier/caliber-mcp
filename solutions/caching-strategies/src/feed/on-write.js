'use strict';

const { feedKey, assertUserId } = require('./keys');

/**
 * Invalidation on write — not a substitute for TTL.
 * Deleting the author's feed is cheap. Fan-out delete of every follower's feed
 * is O(followers) and is what makes write-time invalidation worse than TTL
 * for celebrity accounts. We delete author + a bounded follower set.
 */
const MAX_FOLLOWER_INVALIDATIONS = 500;

function invalidateFeedsOnNewPost(store, { authorId, followerIds }, { logger } = {}) {
  assertUserId(authorId);
  const log = logger && typeof logger.warn === 'function' ? logger : { warn: (...a) => console.warn(...a) };
  store.del(feedKey(authorId));
  const ids = Array.isArray(followerIds) ? followerIds : [];
  const bounded = ids.slice(0, MAX_FOLLOWER_INVALIDATIONS);
  if (ids.length > MAX_FOLLOWER_INVALIDATIONS) {
    log.warn('invalidate_truncated', { authorId, skipped: ids.length - MAX_FOLLOWER_INVALIDATIONS });
  }
  for (const id of bounded) {
    store.del(feedKey(id));
  }
  return { deleted: 1 + bounded.length, truncated: ids.length > MAX_FOLLOWER_INVALIDATIONS };
}

/**
 * Serve-time consistency check: drop authors on the viewer's blocklist.
 * Detects the classic bug (block did not delete cache) in metrics, not only in QA.
 */
function filterBlockedAuthors(items, blocklist, { onBlockedHit } = {}) {
  const blocked = new Set(blocklist || []);
  const out = [];
  for (const item of items || []) {
    if (blocked.has(item.authorId)) {
      onBlockedHit?.(item);
      continue;
    }
    out.push(item);
  }
  return out;
}

module.exports = {
  MAX_FOLLOWER_INVALIDATIONS,
  invalidateFeedsOnNewPost,
  filterBlockedAuthors,
};
