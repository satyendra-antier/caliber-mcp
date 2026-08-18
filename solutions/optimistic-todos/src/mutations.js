'use strict';

const TODOS_KEY = ['todos'];

function createUiState() {
  const pending = new Set();
  let banner = null;
  const listeners = new Set();

  function emit() {
    for (const fn of listeners) fn();
  }

  return {
    pending,
    getBanner: () => banner,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    markPending(id) {
      pending.add(id);
      emit();
    },
    clearPending(id) {
      pending.delete(id);
      emit();
    },
    showError(message, retry) {
      banner = { message, retry };
      emit();
    },
    clearBanner() {
      banner = null;
      emit();
    },
  };
}

/**
 * Last-action-wins per todo id.
 * A newer onMutate bumps `epoch`. Stale onError must not restore a snapshot
 * that would resurrect a todo the user already deleted (complete→delete race).
 */
function createMutationEpoch() {
  const n = new Map();
  return {
    bump(id) {
      const next = (n.get(id) || 0) + 1;
      n.set(id, next);
      return next;
    },
    isCurrent(id, epoch) {
      return n.get(id) === epoch;
    },
  };
}

function createTodoMutations(queryClient, api, ui, epoch = createMutationEpoch()) {
  async function snapshotAndCancel() {
    await queryClient.cancelQueries({ queryKey: TODOS_KEY });
    return queryClient.getQueryData(TODOS_KEY) || [];
  }

  function rollbackIfCurrent(ctx) {
    if (!ctx || !epoch.isCurrent(ctx.id, ctx.epoch)) return false;
    queryClient.setQueryData(TODOS_KEY, ctx.snapshot);
    return true;
  }

  const add = {
    retry: false,
    mutationFn: (title) => api.add(title),
    onMutate: async (title) => {
      const snapshot = await snapshotAndCancel();
      const tempId = `temp-${title}-${snapshot.length}`;
      const epochN = epoch.bump(tempId);
      ui.markPending(tempId);
      queryClient.setQueryData(TODOS_KEY, [
        ...snapshot,
        { id: tempId, title, done: false, pending: true },
      ]);
      return { snapshot, id: tempId, epoch: epochN, title };
    },
    onSuccess: (todo, _title, ctx) => {
      if (!ctx || !epoch.isCurrent(ctx.id, ctx.epoch)) return;
      queryClient.setQueryData(TODOS_KEY, (old) => {
        const rest = (old || []).filter((t) => t.id !== ctx.id);
        return [...rest, todo];
      });
    },
    onError: (err, title, ctx) => {
      rollbackIfCurrent(ctx);
      ui.showError(`Could not add “${title}”.`, () => addMutate(title));
    },
    onSettled: (_d, _e, _v, ctx) => {
      if (ctx) ui.clearPending(ctx.id);
      if (ctx && epoch.isCurrent(ctx.id, ctx.epoch)) {
        queryClient.invalidateQueries({ queryKey: TODOS_KEY });
      }
    },
  };

  let addMutate = (title) => queryClient.getMutationCache().build(queryClient, add).execute(title);

  const toggle = {
    retry: false,
    mutationFn: (id) => api.toggle(id),
    onMutate: async (id) => {
      const snapshot = await snapshotAndCancel();
      const epochN = epoch.bump(id);
      ui.markPending(id);
      queryClient.setQueryData(TODOS_KEY, snapshot.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
      return { snapshot, id, epoch: epochN, kind: 'toggle' };
    },
    onError: (err, id, ctx) => {
      const restored = rollbackIfCurrent(ctx);
      if (restored) ui.showError('Could not update todo.', () => toggleMutate(id));
    },
    onSettled: (_d, _e, id, ctx) => {
      if (ctx && epoch.isCurrent(id, ctx.epoch)) ui.clearPending(id);
      if (ctx && epoch.isCurrent(id, ctx.epoch)) {
        queryClient.invalidateQueries({ queryKey: TODOS_KEY });
      }
    },
  };

  const remove = {
    retry: false,
    mutationFn: (id) => api.remove(id),
    onMutate: async (id) => {
      const snapshot = await snapshotAndCancel();
      const epochN = epoch.bump(id);
      ui.markPending(id);
      queryClient.setQueryData(
        TODOS_KEY,
        snapshot.filter((t) => t.id !== id)
      );
      return { snapshot, id, epoch: epochN, kind: 'remove' };
    },
    onError: (err, id, ctx) => {
      const restored = rollbackIfCurrent(ctx);
      if (restored) ui.showError('Could not delete todo.', () => removeMutate(id));
    },
    onSettled: (_d, _e, id, ctx) => {
      if (ctx && epoch.isCurrent(id, ctx.epoch)) ui.clearPending(id);
      if (ctx && epoch.isCurrent(id, ctx.epoch)) {
        queryClient.invalidateQueries({ queryKey: TODOS_KEY });
      }
    },
  };

  function toggleMutate(id) {
    return queryClient.getMutationCache().build(queryClient, toggle).execute(id);
  }
  function removeMutate(id) {
    return queryClient.getMutationCache().build(queryClient, remove).execute(id);
  }

  return { add, toggle, remove, TODOS_KEY, epoch, addMutate, toggleMutate, removeMutate };
}

module.exports = {
  TODOS_KEY,
  createUiState,
  createMutationEpoch,
  createTodoMutations,
};
