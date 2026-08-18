'use strict';

const { ROLES } = require('./query-keys');

/**
 * Client pin-lists are not authorization. Operator-only widget ids must still 403 on the API.
 * UI may hide chrome; cache keys still include role so we never show the wrong payload.
 */
function visibleWidgetIds(catalog, role) {
  if (!ROLES.includes(role)) return [];
  return catalog.filter((w) => w.roles.includes(role)).map((w) => w.id);
}

module.exports = { visibleWidgetIds };
