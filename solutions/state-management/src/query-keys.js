'use strict';

/** Server-state keys. Role is part of the key so a Viewer cache cannot serve Operator rows. */
const ROLES = Object.freeze(['viewer', 'operator']);

function assertRole(role) {
  if (!ROLES.includes(role)) {
    throw new Error(`unknown_role:${role}`);
  }
  return role;
}

function widgetListKey(role) {
  return ['widgets', assertRole(role), 'list'];
}

function widgetDetailKey(role, widgetId) {
  if (!widgetId || typeof widgetId !== 'string') {
    throw new Error('widgetId required');
  }
  return ['widgets', assertRole(role), 'detail', widgetId];
}

function matchesWidgetPrefix(queryKey, role) {
  return Array.isArray(queryKey) && queryKey[0] === 'widgets' && queryKey[1] === role;
}

module.exports = {
  ROLES,
  assertRole,
  widgetListKey,
  widgetDetailKey,
  matchesWidgetPrefix,
};
