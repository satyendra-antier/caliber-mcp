'use strict';

/**
 * EXAMPLE ONLY — do not import from production feed code.
 * Caching all users under feed:global makes the 800ms query look fast and
 * serves viewer A another user's ranked posts (privacy / ranking bug).
 */
function globalFeedKey() {
  return 'feed:global';
}

module.exports = { globalFeedKey };
