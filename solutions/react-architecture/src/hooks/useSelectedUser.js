import { useCallback, useSyncExternalStore } from "react";

/**
 * Factory so two independent widgets do not have to share one selection.
 * The default hook below uses a process singleton — correct for one demo
 * tree, wrong if you mount two SiblingUsersDemo instances on the same page.
 */
export function createSelectionStore() {
  let selectedUserId = null;
  const listeners = new Set();

  function emit() {
    for (const listener of listeners) listener();
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot() {
      return selectedUserId;
    },
    set(next) {
      selectedUserId = next;
      emit();
    },
  };
}

const defaultSelectionStore = createSelectionStore();

export function useSelectedUser(store = defaultSelectionStore) {
  const id = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const setSelectedUserId = useCallback((next) => store.set(next), [store]);
  return { selectedUserId: id, setSelectedUserId };
}
