import { DataTable } from "./DataTable";
import type { ColumnDef } from "./types";
import { compareValues } from "./compare.js";

// --- Example 1: product inventory (simple scalars) ---
type ProductRow = {
  sku: string;
  name: string;
  stock: number;
  active: boolean;
};

const productColumns: ColumnDef<ProductRow>[] = [
  { key: "sku", label: "SKU" },
  { key: "name", label: "Product" },
  { key: "stock", label: "In stock" },
  {
    key: "active",
    label: "Active",
    render: (row) => (row.active ? "Yes" : "No"),
    getSearchValue: (row) => (row.active ? "active yes" : "inactive no"),
  },
];

const productData: ProductRow[] = [
  { sku: "A-100", name: "Blue Mug", stock: 42, active: true },
  { sku: "B-200", name: "Desk Lamp", stock: 3, active: true },
  { sku: "C-300", name: "Retired Widget", stock: 0, active: false },
];

export function ProductInventoryTable() {
  return <DataTable data={productData} columns={productColumns} pageSize={10} />;
}

// --- Example 2: ops metrics with messy types (matches 20k stress column shapes) ---
type OpsRow = {
  id: string;
  region: string;
  latencyMs: number | string | null;
  observedAt: string | Date | null;
};

const opsColumns: ColumnDef<OpsRow>[] = [
  { key: "id", label: "ID" },
  { key: "region", label: "Region" },
  {
    key: "latencyMs",
    label: "Latency (ms)",
    // Explicit sort policy for mixed number | "N/A" | null
    sortFn: (a, b) => compareValues(a.latencyMs, b.latencyMs, "asc"),
    render: (row) =>
      row.latencyMs === null || row.latencyMs === undefined
        ? "—"
        : String(row.latencyMs),
  },
  {
    key: "observedAt",
    label: "Observed",
    sortFn: (a, b) => compareValues(a.observedAt, b.observedAt, "asc"),
    render: (row) => {
      if (!row.observedAt) return "—";
      const d = row.observedAt instanceof Date ? row.observedAt : new Date(String(row.observedAt));
      return Number.isNaN(d.getTime()) ? String(row.observedAt) : d.toISOString().slice(0, 10);
    },
  },
];

/** Small sample — see benchmark-20k.mjs for full 20,000-row generation. */
const opsSample: OpsRow[] = [
  { id: "r-1", region: "us-east", latencyMs: 120, observedAt: "2026-08-01" },
  { id: "r-2", region: "eu-west", latencyMs: "N/A", observedAt: "08/02/2026" },
  { id: "r-3", region: "ap-south", latencyMs: null, observedAt: null },
  { id: "r-4", region: "us-west", latencyMs: 95, observedAt: new Date("2026-08-03T10:00:00Z") },
];

export function OpsMetricsTable() {
  return (
    <DataTable
      data={opsSample}
      columns={opsColumns}
      pageSize={25}
      searchDebounceMs={250}
    />
  );
}
