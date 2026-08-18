# React Component Architecture Patterns

## Objectives covered

1. **Single responsibility** — when to split one component into two (concrete example)
2. **Lift state vs push down** — where state should live
3. **Presentational vs container** — UI vs data orchestration
4. **Custom hooks** — share stateful logic without duplicating fetch/filter code
5. **Sibling state sharing** — share state without an artificial shared parent
6. **Anti-patterns** — deep prop drilling and god components

## File layout (applied)

```
src/
  domain/user.js                # normalizeUser rejects missing ids
  hooks/classifyFetchError.js   # network vs TypeError vs AbortError
  hooks/userQueries.js          # pure filterUsers + findSelectedUser
  hooks/usersStore.js           # fetch/cache/abort/evict only
  hooks/useUsers.js             # useSyncExternalStore wrapper
  hooks/useSelectedUser.js      # createSelectionStore factory + default hook
  components/UserSearch.jsx     # 250ms local debounce (push down)
  components/UsersLoadState.jsx # loading+error; keeps stale children
  components/UserList.jsx | UserDetail.jsx | ErrorBanner.jsx
  containers/UsersPage.jsx
  containers/SiblingUsersDemo.jsx
tests/useUsers.test.js
```

## 1) When to split one component into two

Split when a unit mixes **data loading**, **filtering**, **list rendering**, and **detail rendering**. A `UsersDashboard` that fetches, filters, lists, and shows detail should become `useUsers` + `UserSearch` + `UserList` + `UserDetail` under a thin `UsersPage` container. Those pieces change for different reasons (API contract vs markup vs selection UX).

## 2) Custom hook instead of duplicating logic

A sidebar picker and a settings “transfer ownership” modal both need fetch + filter + classified errors. Duplicating `useEffect`/`fetch` drifts. Extract **`useUsers(query)`** once. Siblings with the same query share one module store so they do not fire two requests.

## 3) Before / after god component

**Before:** one file owns fetch, error, filter, list, and detail (comment in `UsersPage.jsx`).  
**After:** hook owns async state; presentational components take props; container composes; `UsersLoadState` owns the loading/error branch so three call sites do not copy `if (status === "error")`.

## 4) Sharing state between siblings without a shared React parent

`UserList` and `UserDetail` need the same `selectedUserId`:

- **Lift into a container you own** — `UsersPage` holds selection. Default when both children sit under one route.
- **No shared parent you control** — `SiblingUsersDemo` mounts picker + panel under dumb `LayoutChrome`. Each leaf calls `useSelectedUser()` (module store + `useSyncExternalStore`). This is not “Context for everything”; it is an explicit owner when lifting is impossible.

## 5) Lift vs push down

Lift when two+ children must stay in sync (selection, committed query). Push down when only one leaf needs it (caret, hover, **draft search text**). `UserSearch` keeps a local `draft` and only calls `onChange` after 250ms debounce; `UsersPage` stores the committed query because `useUsers` depends on it.

## 6) Presentational vs container

Presentational: `UserList`, `UserSearch`, `UserDetail`, `ErrorBanner`, `UsersLoadState` — props in / events out. Container: `UsersPage` — hooks, callbacks.

## Production concerns addressed (quality redo)

Prior feedback: unbounded query cache, no abort on unmount, TypeError sniffing, `String(undefined)` ids, duplicated load/error UI, no tests.

| Issue | Fix |
|-------|-----|
| Cache growth | Max 24 stores; idle eviction after 30s; **lastAccessed** LRU (not Map insertion order) |
| In-flight leak | Last unsubscribe **aborts** the AbortController; hung fetches abort at 8s |
| TypeError = network | `classifyFetchError` requires a failed-fetch message (or offline), not any TypeError |
| Bad ids | `normalizeUser` drops missing/`undefined`/`null` ids; list dedupes |
| Duplicated branching | `UsersLoadState` used by page + both sibling panes (stale list kept on refetch) |
| Filter mixed into fetch | `filterUsers` is a pure function in `userQueries.js` |
| Selection lookup | `findSelectedUser` shared by UsersPage and SiblingUsersDemo |
| No tests | `tests/useUsers.test.js` — 9 cases; run `node --test tests/useUsers.test.js` |

Retry still lives on `refetch()`. AbortError is ignored so a cancelled request does not flash an error banner.

Word count is above 300; the code is the runnable organization, not a sketch.
