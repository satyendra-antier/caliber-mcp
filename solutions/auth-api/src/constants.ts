/** Access JWT: 15 minutes. Stolen bearer is useless after this; refresh is the long session. */
export const ACCESS_TTL_SEC = 15 * 60;

/** Refresh cookie: 7 days. Matches a working week, not a forever login. */
export const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Duplicate refresh within this window is treated as a lost Set-Cookie / parallel retry
 * (airport wifi), not as a thief. After this, reuse revokes the whole family.
 */
export const REFRESH_GRACE_MS = 15_000;

export const COOKIE_NAME = 'refresh_token';
export const COOKIE_PATH = '/auth';

export const BCRYPT_ROUNDS = process.env.NODE_ENV === 'test' ? 4 : 10;

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD = 8;
