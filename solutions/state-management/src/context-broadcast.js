'use strict';

/**
 * Models React Context: one value, every subscriber notified.
 * 10 widgets + a 2Hz tick = 20 full-tree notifications/sec even if 9 widgets did not change.
 */
function createContextBroadcast(initialValue) {
  let value = initialValue;
  const subscribers = new Set();
  return {
    get() {
      return value;
    },
    set(next) {
      value = next;
      for (const fn of subscribers) fn(value);
    },
    subscribe(fn) {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },
    subscriberCount() {
      return subscribers.size;
    },
  };
}

/**
 * Zustand-like: notify only if selected slice changed (Object.is).
 */
function subscribeWithSelector(store, selector, onChange) {
  let current = selector(store.getState());
  return store.subscribe((state) => {
    const next = selector(state);
    if (!Object.is(next, current)) {
      current = next;
      onChange(next);
    }
  });
}

module.exports = { createContextBroadcast, subscribeWithSelector };
