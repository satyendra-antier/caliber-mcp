import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { classifyValue, compareValues, parseNumericString } from "../src/compare.js";
import { tablePipeline } from "../src/pipeline.js";

describe("sort policy", () => {
  it("puts null last and N/A after numbers on asc", () => {
    const rows = [
      { latencyMs: "N/A" },
      { latencyMs: null },
      { latencyMs: 120 },
      { latencyMs: 42 },
    ];
    const columns = [{ key: "latencyMs" }];
    const { sorted } = tablePipeline(rows, columns, {
      sort: { key: "latencyMs", direction: "asc" },
      pageSize: 10,
    });
    assert.deepEqual(
      sorted.map((r) => r.latencyMs),
      [42, 120, "N/A", null]
    );
  });

  it("parses 1e3 and comma numbers", () => {
    assert.equal(parseNumericString("1e3"), 1000);
    assert.equal(parseNumericString("1,200.5"), 1200.5);
    assert.equal(classifyValue("1e3").bucket, "number");
  });

  it("caps DOM rows via pageSlice", () => {
    const data = Array.from({ length: 200 }, (_, i) => ({ id: String(i) }));
    const { domRowCount } = tablePipeline(data, [{ key: "id" }], { pageSize: 25 });
    assert.equal(domRowCount, 25);
  });
});

describe("compareValues", () => {
  it("desc reverses including nulls first", () => {
    assert.ok(compareValues(null, 1, "desc") < 0);
  });
});
