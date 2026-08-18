'use strict';

const { allocateCode } = require('./codes');
const { ShortenerError, requireUuid } = require('./errors');

const YEAR_MS = 365 * 24 * 60 * 60 * 1000;
const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_NEGATIVE = Object.freeze({ kind: 'missing' });

function assertHttpUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new ShortenerError('invalid_url', 'destination must be an absolute http(s) URL');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new ShortenerError('invalid_url', 'destination must be http or https');
  }
  return parsed.toString();
}

function createShortener({ store, cache, now = () => Date.now() }) {
  async function shorten(rawUrl, { ttlMs = YEAR_MS } = {}) {
    const destinationUrl = assertHttpUrl(rawUrl);
    const linkId = store.newLinkId();
    const expiresAt = now() + ttlMs;
    const code = await allocateCode(async (c) => Boolean(store.getByCode(c)));
    const row = { linkId, code, destinationUrl, createdAt: now(), expiresAt };
    if (!store.insertMapping(row)) {
      throw new ShortenerError('code_collision', 'unique code lost a race');
    }
    cache.set(code, { kind: 'live', destinationUrl, linkId, expiresAt }, Math.min(CACHE_TTL_MS, ttlMs));
    return { linkId, code, expiresAt };
  }

  function loadMapping(code) {
    const cached = cache.get(code);
    if (cached) return { cached: true, entry: cached };

    const row = store.getByCode(code);
    if (!row) {
      cache.set(code, CACHE_NEGATIVE, 30_000);
      return { cached: false, entry: CACHE_NEGATIVE };
    }
    if (now() >= row.expiresAt) {
      store.hardDeleteByCode(code);
      cache.set(code, CACHE_NEGATIVE, 30_000);
      return { cached: false, entry: CACHE_NEGATIVE };
    }
    const live = {
      kind: 'live',
      destinationUrl: row.destinationUrl,
      linkId: row.linkId,
      expiresAt: row.expiresAt,
    };
    cache.set(code, live, Math.min(CACHE_TTL_MS, Math.max(0, row.expiresAt - now())));
    return { cached: false, entry: live };
  }

  function redirect(code, { country, referrerHost } = {}) {
    if (!code || typeof code !== 'string') {
      throw new ShortenerError('invalid_code', 'short code required');
    }
    const { cached, entry } = loadMapping(code);
    if (entry.kind !== 'live') {
      return { status: 404, cached, source: cached ? 'cache' : 'db' };
    }
    store.recordClick({
      linkId: entry.linkId,
      at: now(),
      country,
      referrerHost,
    });
    return {
      status: 301,
      location: entry.destinationUrl,
      linkId: entry.linkId,
      cached,
      source: cached ? 'cache' : 'db',
    };
  }

  /**
   * Legal: mapping + cache gone. Destination URL is not written to takedown audit.
   * Marketing: analytics rows keyed by linkId remain.
   */
  function upholdTakedown(code, complaintId) {
    requireUuid(complaintId, 'complaintId');
    cache.del(code);
    const row = store.hardDeleteByCode(code);
    cache.set(code, CACHE_NEGATIVE, CACHE_TTL_MS);
    if (!row) {
      return { deleted: false, linkId: null };
    }
    store.recordTakedown({
      linkId: row.linkId,
      code: row.code,
      complaintId,
      at: now(),
    });
    return { deleted: true, linkId: row.linkId };
  }

  function analyticsForLink(linkId) {
    requireUuid(linkId, 'linkId');
    const events = store.clicksFor(linkId);
    const leaked = events.some((e) => 'destinationUrl' in e);
    return { count: events.length, events, containsDestinationUrl: leaked };
  }

  return { shorten, redirect, upholdTakedown, analyticsForLink, YEAR_MS, CACHE_TTL_MS };
}

module.exports = { createShortener, YEAR_MS, CACHE_TTL_MS };
