import type { ReactNode } from "react";

export type SortDirection = "asc" | "desc";

export type ColumnDef<T extends Record<string, unknown>> = {
  key: keyof T & string;
  label?: string;
  /** Optional nested/computed value. Prefer this over inventing dotted-path parsing. */
  accessor?: (row: T) => unknown;
  sortFn?: (a: T, b: T) => number;
  render?: (row: T) => ReactNode;
  getSearchValue?: (row: T) => string;
};

export type DataTableProps<T extends Record<string, unknown>> = {
  data: T[];
  columns: ColumnDef<T>[];
  pageSize?: number;
  pageSizeOptions?: number[];
  emptyMessage?: string;
  searchPlaceholder?: string;
  searchDebounceMs?: number;
};

export type SortState = {
  key: string;
  direction: SortDirection;
} | null;
