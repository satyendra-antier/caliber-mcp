# Decision memo — state for a real-time role-aware dashboard

Use case: 10+ widgets, server data that ticks often, **viewer** vs **operator** seeing different rows. This is the checkout-ops console, not a CRUD form. We are not claiming a production profiler run; the numbers below are engineering reasoning plus unit tests in this pack.

## 1. Trade-offs (complexity spectrum)

**Context API** sits at the bottom. It is the right tool for **stable, low-frequency** values (theme, current locale, an auth `userId` that changes on login). It has no selector: when the Provider value identity changes, **every** `useContext` consumer re-renders. Put a 2 Hz websocket tick (or even “last updated” timestamp) on a DashboardContext and all 10 widgets re-render even if 9 of them did not change. No cache, no retry, no dedupe of in-flight fetches. Context is not a data layer.

**Zustand** sits in the middle. A store is a module (or a small family of stores). **Selectors** (`useStore(s => s.sidebarCollapsed)`) are the feature: a pin on widget A does not notify widget B. No Provider tree, almost no boilerplate, DevTools exist but are optional. What it does **not** give you: a server cache (staleTime, garbage collection, structural sharing of query results), normalized entity adapters, or a middleware ecosystem. That absence is usually a **feature** for UI chrome — you are not tempted to invent RTK Query inside a 200-line store.

**Redux Toolkit** sits at the high end. `createSlice` + DevTools + middleware shine when client transitions are **event-sourced** (undo checkout wizard, complex optimistic client workflows, many teams writing to one client model). **RTK Query** is a competent server cache, so “just Redux” can cover both layers. The cost is ceremony (store, slices, typed hooks) and a gravitational pull to put *everything* in the store. For 10 independent widgets, a global normalized graph is usually more machinery than the problem.

RTK solves problems Context cannot: (a) **selectors / memoized derived state** so one field change does not paint the tree; (b) **middleware** (analytics, crash logging) on a single dispatch pipeline; (c) **time-travel** when debugging “how did this widget get this number”; (d) **RTK Query** cache semantics. If the only pain was Context re-renders, Zustand selectors already fix (a) without (b–d).

## 2. Server state vs client state — we need both, in different libraries

**Server state** is a cache of the network: it is stale, it can be refetched, two widgets can share one request, a 401 should retry or redirect, a role change must **not** reuse the previous cache. That is **TanStack Query** (SWR is the same idea). Query keys are the schema: `['widgets', role, 'detail', widgetId]`.

**Client state** is not on the server: sidebar collapsed, pin order, “which widget is in fullscreen”, websocket connection badge. That is **Zustand**.

You need **both**. If you only use Query, you end up stuffing `sidebarCollapsed` into a fake query. If you only use Zustand/Redux, you rebuild retries, in-flight dedupe, and `staleTime` by hand — the anti-pattern in `src/anti-patterns.js` (`syncServerRowsIntoZustand`). After a role switch those rows are still in the store with **no role in the key**. Query would have isolated them.

Realtime: the socket is a **transport**, not a store. `applyRealtimeEvent` either `setQueryData` for one widget or `invalidateQueries` for that role’s prefix. Viewer cache is never written by an operator tick (tested).

## 3. Concrete recommendation

**TanStack Query + Zustand. Context only for theme / session id. Not Redux Toolkit as the default.**

| Concern | Tool |
|---|---|
| Widget payloads, refetch, WS patches | Query, **one query per widget** so a slow refunds panel does not block GMV |
| Role | `role` in every query key; API still 403s operator-only routes; UI catalog hides chrome (`visibleWidgetIds`) |
| Pins, sidebar, wsStatus | Zustand + selectors |
| Theme | Context (changes rarely) |

Why not “RTK Query + slices” as-is: the team does not have a multi-step client workflow that needs a single dispatch log. RTK Query would work, but we would still tell people not to duplicate server entities in slices — two ways to do Query. Zustand’s small surface is the feature: engineers stop arguing about slice layout and ship widgets.

Why not Context-only: 10 subscribers × frequent updates (see `createContextBroadcast` test: both widgets notify on any set).

## 4. Anti-pattern on the chosen stack (and how to avoid it)

**Using Zustand without a selector** (`const s = useDashboardUi()`), or **mirroring Query data into Zustand**. The first recreates Context: every pin toggles all widgets. The second is a second cache that ignores role keys.

Avoid: `useDashboardUi(selectIsPinned(id))` in each widget; widgets call `useQuery({ queryKey: widgetDetailKey(role, id) })`. Never `useEffect(() => setRows(data), [data])`. On logout, `queryClient.clear()` and create a fresh UI store (or reset pins) so operator payloads cannot flash to a viewer.

## 5. Honesty

No live dashboard was profiled. Tests run with `npm test` (`node:test`). Query-core + zustand/vanilla are used so CI does not need a DOM.
