import { classifyFetchError } from "./classifyFetchError.js";
import { filterUsers } from "./userQueries.js";
import { normalizeUsers } from "../domain/user.js";

const MAX_STORES = 24;
const IDLE_EVICT_MS = 30_000;
const FETCH_TIMEOUT_MS = 8_000;

/** @type {Map<string, object>} */
const storesByQuery = new Map();

function createUsersStore(query) {
  let users = [];
  let status = "idle";
  let error = null;
  let inFlight = null;
  let evictTimer = null;
  let lastAccessed = Date.now();
  const listeners = new Set();

  function emit() {
    for (const l of listeners) l();
  }

  function snapshot() {
    return { users, status, error };
  }

  function clearEvictTimer() {
    if (evictTimer) {
      clearTimeout(evictTimer);
      evictTimer = null;
    }
  }

  function abortInFlight() {
    if (inFlight) {
      inFlight.abort();
      inFlight = null;
    }
  }

  function touch() {
    lastAccessed = Date.now();
  }

  async function load(signal) {
    status = "loading";
    error = null;
    emit();

    try {
      const response = await fetch("/api/users", { signal });
      if (!response.ok) {
        error = {
          kind: "http",
          status: response.status,
          message: `Request failed with ${response.status}`,
        };
        status = "error";
        emit();
        return;
      }

      let data;
      try {
        data = await response.json();
      } catch {
        error = { kind: "parse", message: "Response was not valid JSON" };
        status = "error";
        emit();
        return;
      }

      const list = normalizeUsers(Array.isArray(data) ? data : data.users || []);
      users = filterUsers(list, query);
      status = "success";
      emit();
    } catch (e) {
      if (signal.aborted && signal.reason === "timeout") {
        error = { kind: "network", message: "Request timed out" };
        status = "error";
        emit();
        return;
      }
      const classified = classifyFetchError(e);
      if (!classified) return;
      if (classified.kind === "unknown") {
        console.error("useUsers unexpected error", e);
      }
      error = classified;
      status = "error";
      emit();
    }
  }

  function ensureFetch() {
    if (inFlight) return;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort("timeout"), FETCH_TIMEOUT_MS);
    inFlight = controller;
    load(controller.signal).finally(() => {
      clearTimeout(timeoutId);
      if (inFlight === controller) inFlight = null;
    });
  }

  function refetch() {
    abortInFlight();
    ensureFetch();
  }

  function scheduleEvict() {
    clearEvictTimer();
    evictTimer = setTimeout(() => {
      if (listeners.size === 0) {
        abortInFlight();
        storesByQuery.delete(query);
      }
    }, IDLE_EVICT_MS);
  }

  return {
    query,
    get lastAccessed() {
      return lastAccessed;
    },
    subscribe(listener) {
      listeners.add(listener);
      touch();
      clearEvictTimer();
      ensureFetch();
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          abortInFlight();
          scheduleEvict();
        }
      };
    },
    getSnapshot: snapshot,
    refetch,
    listenerCount() {
      return listeners.size;
    },
    dispose() {
      abortInFlight();
      clearEvictTimer();
      storesByQuery.delete(query);
    },
  };
}

function evictOverflow() {
  while (storesByQuery.size > MAX_STORES) {
    let victimKey = null;
    let victimAccessed = Infinity;
    for (const [key, store] of storesByQuery) {
      if (store.listenerCount() !== 0) continue;
      if (store.lastAccessed < victimAccessed) {
        victimAccessed = store.lastAccessed;
        victimKey = key;
      }
    }
    if (!victimKey) break;
    storesByQuery.get(victimKey).dispose();
  }
}

export function getUsersStore(query) {
  const key = query.trim();
  if (!storesByQuery.has(key)) {
    storesByQuery.set(key, createUsersStore(key));
    evictOverflow();
  }
  return storesByQuery.get(key);
}

export function resetUsersStoresForTests() {
  for (const store of [...storesByQuery.values()]) store.dispose();
  storesByQuery.clear();
}

export function usersStoreCountForTests() {
  return storesByQuery.size;
}
