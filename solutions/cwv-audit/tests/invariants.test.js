import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function read(rel) {
  const p = path.join(root, rel);
  if (!fs.existsSync(p)) throw new Error(`Missing expected file: ${rel}`);
  return fs.readFileSync(p, "utf8");
}

function executable(src) {
  return src
    .split("\n")
    .filter((line) => {
      const t = line.trim();
      return t && !t.startsWith("//") && !t.startsWith("*");
    })
    .join("\n");
}

test("catalogue is one module; pages do not redeclare SKUs", () => {
  assert.match(read("lib/products.js"), /KT-210/);
  for (const rel of ["app/before/BeforeListing.js", "app/after/page.js"]) {
    const src = read(rel);
    assert.match(src, /lib\/products/);
    assert.doesNotMatch(src, /pricePaise:\s*849900/);
  }
  assert.match(read("app/failed-lazy/page.js"), /BeforeListing/);
});

test("before is a client listing with unsized hero and the heavy import", () => {
  const src = read("app/before/BeforeListing.js");
  assert.match(src, /"use client"/);
  assert.match(src, /simulated-heavy-import/);
  assert.match(src, /hero-unopt/);
  assert.doesNotMatch(src, /next\/image/);
});

test("failed-lazy is executable loading=lazy on the hero img, not a comment", () => {
  const src = executable(read("app/before/BeforeListing.js"));
  assert.match(src, /<img[^>]*loading=["']lazy["']/);
  assert.match(read("app/failed-lazy/page.js"), /lazyHero/);
});

test("after composes Hero, ProductCard, Promo, dynamic Reviews", () => {
  const src = read("app/after/page.js");
  assert.doesNotMatch(src, /"use client"/);
  assert.doesNotMatch(src, /simulated-heavy-import/);
  assert.match(src, /from "\.\/Hero"/);
  assert.match(src, /from "\.\/ProductCard"/);
  assert.match(src, /next\/dynamic/);
  assert.match(read("app/after/Hero.js"), /priority/);
  assert.match(read("app/after/layout.js"), /display:\s*"optional"/);
});

test("no static lab HTML harness", () => {
  assert.equal(fs.existsSync(path.join(root, "lab/before.html")), false);
  assert.equal(fs.existsSync(path.join(root, "lab/after.html")), false);
});

test("Lighthouse runs are next start /before /after /failed-lazy", () => {
  let report;
  try {
    report = JSON.parse(read("audits/lighthouse-runs.json"));
  } catch (err) {
    throw new Error(`Invalid JSON in audits/lighthouse-runs.json: ${err.message}`);
  }
  const { before, after, failedLazy } = report;
  for (const r of [before, after, failedLazy]) {
    assert.ok(r.lighthouseVersion);
    assert.ok(r.environment?.benchmarkIndex);
    assert.equal(r.configSettings.throttlingMethod, "simulate");
    assert.equal(r.runtimeError, null);
    assert.match(r.requestedUrl, /127\.0\.0\.1:3005/);
    assert.doesNotMatch(r.requestedUrl, /lab\/.*\.html/);
  }
  assert.match(before.requestedUrl, /\/before$/);
  assert.match(after.requestedUrl, /\/after$/);
  assert.match(failedLazy.requestedUrl, /\/failed-lazy$/);
  const n = (r, id) => r.audits[id].numericValue;
  assert.ok(n(after, "largest-contentful-paint") < n(before, "largest-contentful-paint"));
  assert.ok(n(after, "total-blocking-time") < n(before, "total-blocking-time"));
  assert.ok(n(after, "cumulative-layout-shift") <= n(before, "cumulative-layout-shift"));
  assert.ok(after.categories.performance.score > before.categories.performance.score);
  assert.match(failedLazy.audits["unsized-images"].node.snippet, /loading="lazy"/);
  assert.ok(n(failedLazy, "cumulative-layout-shift") > n(before, "cumulative-layout-shift"));
});
