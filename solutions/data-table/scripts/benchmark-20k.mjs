#!/usr/bin/env node
/**
 * 20k-row proof against the SAME engine DataTable.tsx uses (src/pipeline.js + src/compare.js).
 * Run: node scripts/benchmark-20k.mjs
 */
import { classifyValue, compareValues } from "../src/compare.js";
import { tablePipeline } from "../src/pipeline.js";

const REGIONS = ["us-east", "eu-west", "ap-south", "us-west"];
const LATENCY_VARIANTS = [42, 120, 999, "N/A", null, "87", "", "1e3"];

function randomDate(i) {
  if (i % 17 === 0) return null;
  if (i % 13 === 0) return `08/${(i % 28) + 1}/2026`;
  if (i % 11 === 0) return `2026-08-${String((i % 28) + 1).padStart(2, "0")}`;
  return new Date(2026, 7, (i % 28) + 1).toISOString();
}

function buildRows(n = 20_000) {
  const rows = [];
  for (let i = 0; i < n; i++) {
    rows.push({
      id: `row-${i}`,
      region: REGIONS[i % REGIONS.length],
      latencyMs: LATENCY_VARIANTS[i % LATENCY_VARIANTS.length],
      observedAt: randomDate(i),
    });
  }
  return rows;
}

const columns = [
  { key: "id" },
  { key: "region" },
  { key: "latencyMs", sortFn: (a, b) => compareValues(a.latencyMs, b.latencyMs, "asc") },
  { key: "observedAt" },
];

const data = buildRows(20_000);
const t0 = performance.now();
const filtered = tablePipeline(data, columns, { query: "us-east", pageSize: 25 });
const t1 = performance.now();
const sorted = tablePipeline(data, columns, {
  sort: { key: "latencyMs", direction: "asc" },
  pageSize: 25,
});
const t2 = performance.now();

const last5 = sorted.sorted.slice(-5).map((r) => r.latencyMs);
const first5 = sorted.sorted.slice(0, 5).map((r) => r.latencyMs);

console.log("=== AUTOMATED TEST RESULTS (imports src/pipeline.js + src/compare.js) ===");
console.log("rows", data.length);
console.log("classify N/A", classifyValue("N/A"));
console.log("classify null", classifyValue(null));
console.log("classify 1e3", classifyValue("1e3"));
console.log(`filter us-east: ${filtered.filtered.length} rows in ${(t1 - t0).toFixed(1)}ms`);
console.log(`sort latencyMs asc + page: ${(t2 - t1).toFixed(1)}ms`);
console.log("domRowCount (must be pageSize, not 20k)", sorted.domRowCount);
console.log("first5 latencyMs", first5);
console.log("last5 latencyMs (nulls last on asc)", last5);
console.log("policy: values → N/A/empty → null last on asc");
console.log("Chromebook: debounce 250ms in DataTable; this bench is the same filter/sort/slice as the component.");
