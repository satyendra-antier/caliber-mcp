import { cellSearchText, compareValues, getCellValue } from "./compare.js";

/** Same filter/sort/page chain DataTable useMemos run — so the 20k bench tests the shipped engine. */

export function uniqueColumns(columns) {
  const seen = new Set();
  const out = [];
  for (const col of columns) {
    if (!col || !col.key || seen.has(col.key)) continue;
    seen.add(col.key);
    out.push(col);
  }
  return out;
}

export function filterRows(data, columns, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) return data;
  return data.filter((row) =>
    columns.some((col) => cellSearchText(row, col).toLowerCase().includes(q))
  );
}

export function sortRows(rows, columns, sort) {
  if (!sort) return rows;
  const col = columns.find((c) => c.key === sort.key);
  if (!col) return rows;
  const copy = rows.map((row, originalIndex) => ({ row, originalIndex }));
  copy.sort((a, b) => {
    let cmp;
    if (col.sortFn) {
      cmp = col.sortFn(a.row, b.row);
      if (sort.direction === "desc") cmp = -cmp;
    } else {
      cmp = compareValues(getCellValue(a.row, col), getCellValue(b.row, col), sort.direction);
    }
    return cmp !== 0 ? cmp : a.originalIndex - b.originalIndex;
  });
  return copy.map((x) => x.row);
}

export function pageSlice(rows, pageIndex, pageSize) {
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
  const safe = Math.min(pageIndex, pageCount - 1);
  const start = safe * pageSize;
  return { pageRows: rows.slice(start, start + pageSize), pageCount, safePageIndex: safe };
}

/** DataTable render pipeline (minus React). */
export function tablePipeline(data, columns, { query = "", sort = null, pageIndex = 0, pageSize = 25 } = {}) {
  const cols = uniqueColumns(columns);
  const filtered = filterRows(data, cols, query);
  const sorted = sortRows(filtered, cols, sort);
  const page = pageSlice(sorted, pageIndex, pageSize);
  return { columns: cols, filtered, sorted, ...page, domRowCount: page.pageRows.length };
}
