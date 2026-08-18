# Live Defense prep — Data Table (after submit)

## Q1 — Conceptual (25%)
**Why generics `DataTable<T>` instead of `data: Record<string, unknown>[]` only?**  
Type-safe column keys (`key: keyof T`), custom `render`/`sortFn` per row shape, and consumers get autocomplete. Table still has zero domain logic — only `T` flows through props.

## Q2 — Design decisions (35%)
**Why debounce + pagination instead of virtualization for 20k rows?**  
Debounce (250ms) keeps filter off the keystroke path. `useMemo` recomputes filter/sort once per debounced query. Pagination renders at most 100 `<tr>` nodes — no need to virtualize when DOM is already bounded. Virtualization adds complexity; pagination matches the brief's "simple pagination" requirement.

**Why null/N/A sort last on asc?**  
`compare.ts` buckets: values → N/A-like strings → null. Users expect numeric sort with missing data at the bottom, not interleaved. Desc reverses entire order.

## Q3 — Edge cases / tradeoffs (40%)
**Mixed `latencyMs` column:** numbers compare numerically; `"N/A"` and `""` in middle bucket; `null` last on asc. Custom `sortFn` can override per column.

**Search changes reset page:** `useEffect` on `debouncedQuery` sets `pageIndex` to 0 so you never land on empty page 7 after filtering.

**Third header click clears sort:** avoids stale sort indicator when user wants default insertion order back.

**Tradeoff:** Full O(n) filter/sort on 20k rows in memory — acceptable with debounce + memo; would move to server-side or Web Worker if dataset grew to millions.
