'use strict';

class ShortenerError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'ShortenerError';
    this.code = code;
  }
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requireUuid(id, field) {
  if (!id || typeof id !== 'string' || !UUID_RE.test(id)) {
    throw new ShortenerError('invalid_id', `${field} must be a uuid`);
  }
  return id;
}

module.exports = { ShortenerError, requireUuid };
