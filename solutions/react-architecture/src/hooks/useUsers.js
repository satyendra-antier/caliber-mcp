import { useCallback, useSyncExternalStore } from "react";
import { getUsersStore } from "./usersStore.js";

/**
 * Fetch + client-side filter. Same query → one in-flight request.
 * Last subscriber unmount aborts the request; idle stores evict after 30s.
 */
export function useUsers(query = "") {
  const store = getUsersStore(query);
  const snap = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const refetch = useCallback(() => store.refetch(), [store]);
  return { users: snap.users, status: snap.status, error: snap.error, refetch };
}
