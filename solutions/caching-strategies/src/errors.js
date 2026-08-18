'use strict';

class CacheError extends Error {
  /**
   * @param {string} code stable machine code for callers (not message regex)
   */
  constructor(code, message) {
    super(message);
    this.name = 'CacheError';
    this.code = code;
  }
}

module.exports = { CacheError };
