import { useCallback, useSyncExternalStore } from "react";

/**
 * Sibling-safe selected user id without requiring a shared React parent.
 * Module store + useSyncExternalStore so concurrent renders stay consistent.
 * Prefer lifting into a route container when you control the tree; use this
 * when list + detail mount as true siblings under layout chrome you do not own.
 */
let selectedUserId = null;
const listeners = new Set();

function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return selectedUserId;
}

function emit() {
  for (const listener of listeners) listener();
}

export function useSelectedUser() {
  const id = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  const setSelectedUserId = useCallback((next) => {
    selectedUserId = next;
    emit();
  }, []);

  return { selectedUserId: id, setSelectedUserId };
}
