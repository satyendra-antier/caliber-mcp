# Follow-ups — State management

## Q1 conceptual — why Query ≠ Zustand

Server state is a cache of GET/WS: stale, retryable, keyed, garbage-collected. Client state is UI that the server never stored (pins, sidebar). Putting rows in Zustand duplicates the cache and drops the role key. Context is for rare identity changes (theme), not 2 Hz ticks.

## Q2 design — why not Redux by default

RTK/RTK Query would work. We do not have undo stacks or a cross-team dispatch log. The pain vs Context is **selectors + not re-rendering 10 widgets**. Zustand has selectors; Query has the cache. RTK’s extra machinery (slices, store setup) is cost without a matching client-workflow problem.

## Q3 edge — role switch / cache leak

queryKey includes role. Viewer `orders` and operator `orders` are different caches (test: patch operator, viewer still `{ total: 3 }`). UI hide is not auth — API 403. On logout: `queryClient.clear()`. Zustand pins are not secrets; still reset them so operator-only widget ids are not left pinned in the chrome.

## Anti-pattern recap

`useStore()` with no selector = Context. `useEffect` sync Query → Zustand = second cache.
