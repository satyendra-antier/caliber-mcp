import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { cellDisplayText } from "./compare.js";
import { tablePipeline, uniqueColumns } from "./pipeline.js";
import type { DataTableProps, SortState } from "./types";
import { useDebouncedValue } from "./useDebouncedValue";

export function DataTable<T extends Record<string, unknown>>({
  data,
  columns,
  pageSize: initialPageSize = 25,
  pageSizeOptions = [10, 25, 50, 100],
  emptyMessage = "No rows match your search.",
  searchPlaceholder = "Search all columns…",
  searchDebounceMs = 250,
}: DataTableProps<T>) {
  const safeColumns = useMemo(() => uniqueColumns(columns), [columns]);
  const [searchInput, setSearchInput] = useState("");
  const debouncedQuery = useDebouncedValue(searchInput.trim().toLowerCase(), searchDebounceMs);
  const [sort, setSort] = useState<SortState>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageSize, setPageSize] = useState(initialPageSize);

  useEffect(() => {
    setPageIndex(0);
  }, [debouncedQuery]);

  const { sorted, pageRows, pageCount, safePageIndex } = useMemo(
    () =>
      tablePipeline(data, safeColumns, {
        query: debouncedQuery,
        sort,
        pageIndex,
        pageSize,
      }),
    [data, safeColumns, debouncedQuery, sort, pageIndex, pageSize]
  );

  function onHeaderClick(key: string) {
    setSort((prev) => {
      if (!prev || prev.key !== key) return { key, direction: "asc" };
      if (prev.direction === "asc") return { key, direction: "desc" };
      return null;
    });
  }

  const showingFrom = sorted.length === 0 ? 0 : safePageIndex * pageSize + 1;
  const showingTo = Math.min(sorted.length, (safePageIndex + 1) * pageSize);

  if (safeColumns.length === 0) {
    return <p role="status">No columns configured.</p>;
  }

  return (
    <div className="data-table" data-testid="data-table">
      <div className="data-table__toolbar">
        <label className="data-table__search">
          <span className="visually-hidden">Search</span>
          <input
            type="search"
            value={searchInput}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setSearchInput(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label="Filter table rows"
          />
        </label>
        <label className="data-table__page-size">
          Rows per page{" "}
          <select
            value={pageSize}
            onChange={(e: ChangeEvent<HTMLSelectElement>) => {
              setPageSize(Number(e.target.value));
              setPageIndex(0);
            }}
            aria-label="Rows per page"
          >
            {pageSizeOptions.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="data-table__scroll" role="region" aria-label="Data table" tabIndex={0}>
        <table>
          <thead>
            <tr>
              {safeColumns.map((col) => (
                <th key={col.key} scope="col">
                  <button
                    type="button"
                    className="data-table__sort-btn"
                    onClick={() => onHeaderClick(col.key)}
                    aria-sort={
                      sort?.key === col.key
                        ? sort.direction === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                  >
                    {col.label ?? col.key}
                    {sort?.key === col.key ? (sort.direction === "asc" ? " ▲" : " ▼") : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={safeColumns.length}>{emptyMessage}</td>
              </tr>
            ) : (
              pageRows.map((row: T, i: number) => (
                <tr key={safePageIndex * pageSize + i}>
                  {safeColumns.map((col) => (
                    <td key={col.key}>{col.render ? col.render(row) : cellDisplayText(row, col)}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="data-table__pagination" aria-live="polite">
        <span>
          Showing {showingFrom}–{showingTo} of {sorted.length}
          {sorted.length !== data.length ? ` (filtered from ${data.length})` : ""}
        </span>
        <div className="data-table__pagination-controls">
          <button type="button" onClick={() => setPageIndex((p) => Math.max(0, p - 1))} disabled={safePageIndex === 0}>
            Previous
          </button>
          <span>
            Page {safePageIndex + 1} / {pageCount}
          </span>
          <button
            type="button"
            onClick={() => setPageIndex((p) => Math.min(pageCount - 1, p + 1))}
            disabled={safePageIndex >= pageCount - 1}
          >
            Next
          </button>
        </div>
      </div>
    </div>
  );
}
