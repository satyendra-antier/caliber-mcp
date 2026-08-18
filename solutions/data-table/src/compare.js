/** Single source of truth for sort/search cell semantics. Imported by DataTable and the 20k bench. */

const NA_STRINGS = new Set(["n/a", "na", "—", "-"]);

export function parseFlexibleDate(value) {
  const iso = Date.parse(value);
  if (!Number.isNaN(iso)) return new Date(iso);
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (us) {
    const dt = new Date(Number(us[3]), Number(us[1]) - 1, Number(us[2]));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  return null;
}

/** Accepts 87, 1e5, 1,200.5 — not bare dates. */
export function parseNumericString(value) {
  const cleaned = value.replace(/,/g, "").trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

export function classifyValue(raw) {
  if (raw === null || raw === undefined) return { bucket: "null", sortKey: 0 };
  if (typeof raw === "number" && !Number.isNaN(raw)) return { bucket: "number", sortKey: raw };
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return { bucket: "date", sortKey: raw.getTime() };
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || NA_STRINGS.has(trimmed.toLowerCase())) {
      return { bucket: "na", sortKey: trimmed.toLowerCase() };
    }
    const asNum = parseNumericString(trimmed);
    if (asNum !== null) return { bucket: "number", sortKey: asNum };
    const asDate = parseFlexibleDate(trimmed);
    if (asDate) return { bucket: "date", sortKey: asDate.getTime() };
    return { bucket: "string", sortKey: trimmed.toLowerCase() };
  }
  return { bucket: "string", sortKey: String(raw).toLowerCase() };
}

const BUCKET_ORDER = { number: 0, date: 0, string: 0, na: 1, null: 2 };

/**
 * Asc: values first, then N/A-like, then null last.
 * Desc: reverses the whole order (nulls first).
 */
export function compareValues(a, b, direction) {
  const A = classifyValue(a);
  const B = classifyValue(b);
  const bucketCmp = BUCKET_ORDER[A.bucket] - BUCKET_ORDER[B.bucket];
  if (bucketCmp !== 0) return direction === "asc" ? bucketCmp : -bucketCmp;
  const cmp =
    typeof A.sortKey === "number" && typeof B.sortKey === "number"
      ? A.sortKey - B.sortKey
      : String(A.sortKey).localeCompare(String(B.sortKey));
  return direction === "asc" ? cmp : -cmp;
}

export function getCellValue(row, col) {
  if (col.accessor) return col.accessor(row);
  return row[col.key];
}

export function cellSearchText(row, col) {
  if (col.getSearchValue) return col.getSearchValue(row);
  const raw = getCellValue(row, col);
  if (raw === null || raw === undefined) return "";
  return String(raw);
}

export function cellDisplayText(row, col) {
  const raw = getCellValue(row, col);
  if (raw === null || raw === undefined) return "";
  return String(raw);
}
