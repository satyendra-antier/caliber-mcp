'use strict';

const crypto = require('node:crypto');
const { ShortenerError } = require('./errors');

const ALPHABET = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const CODE_LEN = 8;
const MAX_ATTEMPTS = 8;

function randomCode() {
  const bytes = crypto.randomBytes(CODE_LEN);
  let out = '';
  for (let i = 0; i < CODE_LEN; i += 1) {
    out += ALPHABET[bytes[i] % 62];
  }
  return out;
}

async function allocateCode(exists) {
  for (let i = 0; i < MAX_ATTEMPTS; i += 1) {
    const code = randomCode();
    if (!(await exists(code))) return code;
  }
  throw new ShortenerError('code_collision', `failed to allocate unique code after ${MAX_ATTEMPTS} attempts`);
}

module.exports = { ALPHABET, CODE_LEN, MAX_ATTEMPTS, randomCode, allocateCode };
