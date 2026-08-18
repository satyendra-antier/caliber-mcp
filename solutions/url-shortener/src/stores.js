'use strict';

const crypto = require('node:crypto');

/**
 * Two stores on purpose:
 * - mappings: live redirect (contains destination URL). Hard-deleted on takedown.
 * - analytics: click facts keyed by linkId only. Never stores destination URL.
 * - takedowns: audit of legal deletes without the URL.
 */
function createStores() {
  const mappings = new Map();
  const byCode = new Map();
  const analytics = [];
  const takedowns = [];

  return {
    mappings,
    byCode,
    analytics,
    takedowns,
    insertMapping(row) {
      if (byCode.has(row.code)) return false;
      mappings.set(row.linkId, row);
      byCode.set(row.code, row.linkId);
      return true;
    },
    getByCode(code) {
      const id = byCode.get(code);
      if (!id) return null;
      return mappings.get(id) || null;
    },
    hardDeleteByCode(code) {
      const id = byCode.get(code);
      if (!id) return null;
      const row = mappings.get(id);
      mappings.delete(id);
      byCode.delete(code);
      return row;
    },
    recordClick({ linkId, at, country, referrerHost }) {
      analytics.push({ linkId, at, country: country || 'ZZ', referrerHost: referrerHost || '' });
    },
    clicksFor(linkId) {
      return analytics.filter((e) => e.linkId === linkId);
    },
    recordTakedown({ linkId, code, complaintId, at }) {
      takedowns.push({ linkId, code, complaintId, at });
    },
    newLinkId() {
      return crypto.randomUUID();
    },
  };
}

module.exports = { createStores };
