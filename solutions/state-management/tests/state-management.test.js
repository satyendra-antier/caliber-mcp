'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { QueryClient } = require('@tanstack/query-core');

const {
  widgetListKey,
  widgetDetailKey,
  assertRole,
} = require('../src/query-keys');
const { createDashboardUiStore, selectIsPinned } = require('../src/dashboard-ui-store');
const { createContextBroadcast, subscribeWithSelector } = require('../src/context-broadcast');
const { applyRealtimeEvent } = require('../src/realtime');
const { syncServerRowsIntoZustand, widgetReadsZustandRows } = require('../src/anti-patterns');
const { visibleWidgetIds } = require('../src/role-gate');

describe('query keys include role', () => {
  it('throws on unknown role so we cannot silently cache under the wrong tenant', () => {
    assert.throws(() => assertRole('admin'), /unknown_role/);
  });

  it('keeps viewer and operator list keys distinct', () => {
    assert.notDeepEqual(widgetListKey('viewer'), widgetListKey('operator'));
  });
});

describe('Context vs selector subscriptions', () => {
  it('notifies every Context subscriber when any field changes', () => {
    const ctx = createContextBroadcast({ tick: 0, sidebar: false });
    let widgetA = 0;
    let widgetB = 0;
    ctx.subscribe(() => {
      widgetA += 1;
    });
    ctx.subscribe(() => {
      widgetB += 1;
    });
    ctx.set({ tick: 1, sidebar: false });
    assert.equal(widgetA, 1);
    assert.equal(widgetB, 1);
  });

  it('Zustand selector skips widgets that are not pinned when another id is pinned', () => {
    const store = createDashboardUiStore();
    let w1 = 0;
    let w2 = 0;
    subscribeWithSelector(store, selectIsPinned('w1'), () => {
      w1 += 1;
    });
    subscribeWithSelector(store, selectIsPinned('w2'), () => {
      w2 += 1;
    });
    store.getState().pinWidget('w1');
    assert.equal(w1, 1);
    assert.equal(w2, 0);
  });
});

describe('realtime patches one query, never another role', () => {
  it('setQueryData on operator detail leaves viewer cache untouched', () => {
    const qc = new QueryClient();
    const viewerKey = widgetDetailKey('viewer', 'orders');
    const operatorKey = widgetDetailKey('operator', 'orders');
    qc.setQueryData(viewerKey, { total: 3 });
    applyRealtimeEvent(qc, {
      role: 'operator',
      widgetId: 'orders',
      payload: { total: 99, pii: 'card-last4' },
    });
    assert.deepEqual(qc.getQueryData(viewerKey), { total: 3 });
    assert.equal(qc.getQueryData(operatorKey).total, 99);
  });

  it('drops events with no role instead of writing a global cache', () => {
    const qc = new QueryClient();
    const warnings = [];
    const result = applyRealtimeEvent(
      qc,
      { widgetId: 'orders', payload: { total: 1 } },
      { logger: { warn: (...args) => warnings.push(args) } }
    );
    assert.equal(result.kind, 'dropped');
    assert.equal(warnings.length, 1);
  });
});

describe('anti-pattern: server rows in Zustand', () => {
  it('shows why a role switch would leak operator rows if they lived in the UI store', () => {
    const store = createDashboardUiStore();
    syncServerRowsIntoZustand(store, [{ id: 'refunds', secret: true }]);
    assert.equal(widgetReadsZustandRows(store.getState())[0].secret, true);
    store.getState().toggleSidebar();
    assert.equal(
      widgetReadsZustandRows(store.getState())[0].secret,
      true,
      'rows survive unrelated UI updates — a second cache with no role key'
    );
  });
});

describe('role gate is catalog + API, not Zustand', () => {
  it('viewer does not see operator-only widget ids', () => {
    const catalog = [
      { id: 'gmv', roles: ['viewer', 'operator'] },
      { id: 'refunds', roles: ['operator'] },
    ];
    assert.deepEqual(visibleWidgetIds(catalog, 'viewer'), ['gmv']);
    assert.deepEqual(visibleWidgetIds(catalog, 'operator'), ['gmv', 'refunds']);
  });
});
