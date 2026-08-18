# Optimistic todos (React Query)

`npm test` is the evidence. UI is `src/TodoApp.jsx` (`useMutation` / `useQuery`). Lifecycle lives in `createTodoMutations` so tests use `@tanstack/query-core` without a DOM. Mock `createMockApi({ failRate })` — default **`DEFAULT_FAIL_RATE = 0.3`**. Tests inject `random` / `failRate` so CI is not a 30% coin flip.

## Why optimistic

The mock sleeps then randomly 401s. Waiting for that round trip makes every tap feel like the radio. `onMutate` patches `['todos']` first; perceived latency is one render, not `delayMs` + network.

## Lifecycle

| Hook | Role |
|---|---|
| `onMutate` | `cancelQueries(['todos'])`, snapshot `getQueryData`, bump per-id **epoch**, patch cache, mark pending (`…`) |
| `onError` | restore snapshot **only if epoch is still current**; banner + Retry |
| `onSettled` | clear that row’s spinner; `invalidateQueries` only if epoch current |

Banner is one `{ message, retry }`. Dismiss does not touch the list. Retry calls the same mutate.

Passwords are not involved. Server never sees plaintext of the optimistic temp id as a durable key: success invalidates and `list()` replaces temps.

## Race: complete then delete (or reverse) on a slow tap pair

Naive rollback: toggle snapshots `[done:false]`; delete snapshots `[done:true]` and removes the row; toggle **fails** and `setQueryData(toggle.snapshot)` **resurrects** the todo. That is the bug.

**Policy: last-action-wins with a per-todo epoch, not a global lock-out of Delete.**

1. Each `onMutate` for id `t1` does `epoch.bump('t1')`.
2. `onError` / `onSettled` no-op if `ctx.epoch !== current`.
3. Delete while complete is in flight: delete bumps epoch to 2, removes the row. Toggle’s later failure **does not restore**.
4. Toggle while delete is in flight: delete already bumped; we still allow Delete from the UI (the row may already be gone). Completing a row whose delete is pending is ignored at the cache layer the same way (stale epoch). The complete button is disabled only when **that row’s delete** is the in-flight last action (`remove.variables === id`), because toggling a row you just asked to delete is nonsense.

Not “queue and coalesce” (a queued complete after a successful delete would 404). Not “disable every control until the first mutation returns” — that is what makes airport wifi feel broken for Delete.

### UX cost we accept

We **drop** the superseded complete; we do not replay it after a failed delete. If delete fails, rollback uses the **delete** snapshot (list **with** the optimistic complete). A following `invalidateQueries` resyncs from the server. The user may briefly see “done” after a failed delete even if complete never landed — then refetch corrects it. We also accept that two taps can both hit the mock (toggle request still runs; we just ignore its rollback).

## Honesty

No visual screenshot. `TodoApp.jsx` is the React wiring; behaviour is proven in `tests/mutations.test.js`.
