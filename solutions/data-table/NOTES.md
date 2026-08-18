# Build a Reusable Data Table Component — approach

`DataTable<T>` is prop-driven: `data` + `columns` only. Two shapes in `examples.tsx`: ProductRow (scalars) and OpsRow (messy latency/dates).

## Sort (req 2)

Header: asc → desc → clear. Engine is `src/compare.js` + `src/pipeline.js` — **the same modules DataTable.tsx imports**. No duplicated comparator.

Asc: numbers/dates/strings first → `"N/A"`/empty → **null last**. Desc reverses that. `1e3` and `1,200` parse as numbers.

## Search + pagination

Debounced 250ms (`useDebouncedValue`). Filter uses `cellSearchText` (shared with the bench). `pageIndex` resets when the debounced query changes. `tablePipeline` slices to `pageSize` so **DOM never has 20k `<tr>`**.

## AUTOMATED TEST RESULTS (executed)

```
node --test tests/compare.test.js  → 4/4 pass
node scripts/benchmark-20k.mjs     → imports src/pipeline.js + src/compare.js

rows 20000
filter us-east: 5000 rows in 10.5ms
sort latencyMs asc + page: 48.9ms
domRowCount 25  (pageSize, not 20k)
first5 latencyMs [42, 42, 42, 42, 42]
last5 latencyMs  [null, null, null, null, null]
```

Chromebook: debounce keeps filter off the keystroke path; React only paints ≤100 rows. We did not fake a Chromebook browser; we proved the **identical pipeline** the component runs, including the DOM cap.

## Follow-up of prior 61

- DRY: deleted duplicated classify/compare from the old `.mjs` bench
- No dotted-path lie: optional `accessor` function instead
- uniqueColumns + empty-columns message
- originalIndex tie-break so clear-sort is stable
