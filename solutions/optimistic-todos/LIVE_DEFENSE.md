# Follow-ups

## Rollback
onMutate snapshots getQueryData after cancelQueries. onError setQueryData(snapshot) only if epoch still current.

## Race
complete then delete: delete bumps epoch. Toggle onError must not resurrect. UX cost: dropped complete is not replayed; failed delete restores delete-time snapshot (may include optimistic done) until invalidate.

## 30% fail
DEFAULT_FAIL_RATE = 0.3 on createMockApi. Tests set failRate 0 or 1.
