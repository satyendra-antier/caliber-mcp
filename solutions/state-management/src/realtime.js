'use strict';

const { widgetDetailKey, matchesWidgetPrefix } = require('./query-keys');

/**
 * Apply a websocket payload to TanStack Query.
 * Patch one widget when we have an id; otherwise invalidate that role's prefix only.
 * Never write into a different role's cache (Viewer must not receive Operator ticks).
 */
function applyRealtimeEvent(queryClient, event, { logger = console } = {}) {
  if (!event || !event.role) {
    logger.warn?.('realtime_drop', 'missing role');
    return { kind: 'dropped', reason: 'missing_role' };
  }
  const { role, widgetId, payload } = event;

  if (widgetId && payload) {
    const key = widgetDetailKey(role, widgetId);
    queryClient.setQueryData(key, payload);
    return { kind: 'patched', key };
  }

  queryClient.invalidateQueries({
    predicate: (query) => matchesWidgetPrefix(query.queryKey, role),
  });
  return { kind: 'invalidated_role', role };
}

module.exports = { applyRealtimeEvent };
