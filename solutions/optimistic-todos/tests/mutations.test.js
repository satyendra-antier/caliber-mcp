'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { QueryClient } = require('@tanstack/query-core');
const { DEFAULT_FAIL_RATE, createMockApi } = require('../src/api');
const { TODOS_KEY, createUiState, createTodoMutations } = require('../src/mutations');

function clientWith(todos) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  qc.setQueryData(TODOS_KEY, todos);
  return qc;
}

async function settle(p) {
  try {
    await p;
  } catch {
    /* mutation errors are handled in onError */
  }
}

function tick() {
  return new Promise((r) => setImmediate(r));
}

/** Wait for onMutate without awaiting mutationFn (do not return the mutate promise). */
function awaitOnMutate() {
  return tick().then(() => tick());
}

describe('fail rate', () => {
  it('defaults to 30 percent and is configurable', () => {
    assert.equal(DEFAULT_FAIL_RATE, 0.3);
    const api = createMockApi({ failRate: 0, random: () => 0.99 });
    assert.equal(api.failRate, 0);
  });
});

describe('optimistic add / toggle / delete', () => {
  it('add writes the list immediately then keeps the server row on success', async () => {
    const api = createMockApi({ failRate: 0, delayMs: 40, random: () => 1 });
    const qc = clientWith([]);
    const ui = createUiState();
    const m = createTodoMutations(qc, api, ui);
    const pending = m.addMutate('Buy milk');
    await awaitOnMutate();
    const optimistic = qc.getQueryData(TODOS_KEY);
    assert.equal(optimistic.length, 1);
    assert.equal(optimistic[0].title, 'Buy milk');
    assert.ok(ui.pending.size >= 1);
    await pending;
    const after = qc.getQueryData(TODOS_KEY);
    assert.equal(after[0].title, 'Buy milk');
    assert.equal(after[0].id.startsWith('temp-'), false);
  });

  it('add failure restores the exact pre-mutation snapshot', async () => {
    const api = createMockApi({ failRate: 1, delayMs: 5, random: () => 0 });
    const start = [{ id: 't1', title: 'Keep', done: false }];
    const qc = clientWith(start);
    const ui = createUiState();
    const m = createTodoMutations(qc, api, ui);
    await settle(m.addMutate('Nope'));
    assert.deepEqual(qc.getQueryData(TODOS_KEY), start);
    assert.match(ui.getBanner().message, /Could not add/);
  });

  it('toggle failure restores the exact previous done flag', async () => {
    const api = createMockApi({ failRate: 1, delayMs: 40, random: () => 0 });
    api.seed({ id: 't1', title: 'Task', done: false });
    const initial = [{ id: 't1', title: 'Task', done: false }];
    const qc = clientWith(initial);
    const ui = createUiState();
    const m = createTodoMutations(qc, api, ui);
    const p = m.toggleMutate('t1');
    await awaitOnMutate();
    assert.equal(qc.getQueryData(TODOS_KEY)[0].done, true);
    await settle(p);
    assert.equal(qc.getQueryData(TODOS_KEY)[0].done, false);
    assert.ok(ui.getBanner().retry);
  });

  it('delete failure puts the row back', async () => {
    const api = createMockApi({ failRate: 1, delayMs: 5, random: () => 0 });
    api.seed({ id: 't1', title: 'Task', done: false });
    const start = [{ id: 't1', title: 'Task', done: false }];
    const qc = clientWith(start);
    const m = createTodoMutations(qc, api, createUiState());
    await settle(m.removeMutate('t1'));
    assert.equal(qc.getQueryData(TODOS_KEY).length, 1);
  });
});

describe('complete-then-delete race', () => {
  it('stale toggle onError does not resurrect a todo after delete superseded it', async () => {
    let toggles = 0;
    const api = {
      async toggle() {
        toggles += 1;
        await new Promise((r) => setTimeout(r, 40));
        const err = new Error('server_rejected');
        err.code = 'server_rejected';
        throw err;
      },
      async remove() {
        await new Promise((r) => setTimeout(r, 5));
      },
      async add() {},
      async list() {
        return [];
      },
    };
    const start = [{ id: 't1', title: 'Task', done: false }];
    const qc = clientWith(start);
    const ui = createUiState();
    const m = createTodoMutations(qc, api, ui);
    const tog = m.toggleMutate('t1');
    await awaitOnMutate();
    assert.equal(qc.getQueryData(TODOS_KEY)[0].done, true);
    const del = m.removeMutate('t1');
    await awaitOnMutate();
    assert.equal(qc.getQueryData(TODOS_KEY).length, 0);
    await settle(tog);
    await settle(del);
    assert.equal(toggles, 1);
    assert.equal(qc.getQueryData(TODOS_KEY).length, 0);
    assert.equal(ui.getBanner(), null);
  });
});
