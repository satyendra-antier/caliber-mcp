'use strict';

/**
 * Anti-pattern for our chosen stack (Zustand + TanStack Query):
 * copying server rows into Zustand via useEffect. That is a second cache:
 * no staleTime, no request dedupe, role switches leave stale operator rows
 * in the client store, and every tick re-renders anyone who subscribed to `rows`.
 *
 * Avoid: widgets read Query cache (or useQuery). Zustand holds layout only.
 */
function syncServerRowsIntoZustand(store, rows) {
  store.setState({ rows });
}

function widgetReadsZustandRows(state) {
  return state.rows;
}

module.exports = {
  syncServerRowsIntoZustand,
  widgetReadsZustandRows,
};
