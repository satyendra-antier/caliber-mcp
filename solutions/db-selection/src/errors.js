'use strict';

class SelectionError extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code;
  }
}

module.exports = { SelectionError };
