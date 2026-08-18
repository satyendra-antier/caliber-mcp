'use strict';

const { createStore } = require('zustand/vanilla');

const DEFAULT_LAYOUT = Object.freeze({
  sidebarCollapsed: false,
  pinnedWidgetIds: Object.freeze([]),
  wsStatus: 'idle',
});

function createDashboardUiStore(initial) {
  return createStore((set, get) => ({
    ...DEFAULT_LAYOUT,
    ...initial,
    toggleSidebar() {
      set({ sidebarCollapsed: !get().sidebarCollapsed });
    },
    pinWidget(id) {
      const pinned = get().pinnedWidgetIds;
      if (pinned.includes(id)) return;
      set({ pinnedWidgetIds: [...pinned, id] });
    },
    unpinWidget(id) {
      set({ pinnedWidgetIds: get().pinnedWidgetIds.filter((x) => x !== id) });
    },
    setWsStatus(wsStatus) {
      set({ wsStatus });
    },
  }));
}

/** Selector: a widget only cares whether *it* is pinned — not the whole pin list. */
function selectIsPinned(widgetId) {
  return (state) => state.pinnedWidgetIds.includes(widgetId);
}

function selectSidebarCollapsed(state) {
  return state.sidebarCollapsed;
}

module.exports = {
  DEFAULT_LAYOUT,
  createDashboardUiStore,
  selectIsPinned,
  selectSidebarCollapsed,
};
