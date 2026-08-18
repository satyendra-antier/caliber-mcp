'use strict';

const { CacheError } = require('../errors');

const FEED_KEY_PREFIX = 'feed';
const FEED_KEY_VERSION = 'v1';

function assertUserId(userId) {
  if (!userId || typeof userId !== 'string') {
    throw new CacheError('invalid_user_id', 'userId must be a non-empty string');
  }
  return userId;
}

function feedKey(userId) {
  return `${FEED_KEY_PREFIX}:${FEED_KEY_VERSION}:${assertUserId(userId)}`;
}

module.exports = { FEED_KEY_PREFIX, FEED_KEY_VERSION, assertUserId, feedKey };
