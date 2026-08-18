import fs from "node:fs";

const src = process.argv[2];
const dest = process.argv[3];
if (!src || !dest) {
  console.error("usage: summarize-lighthouse.mjs in.json out.json");
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(src, "utf8"));
const keepIds = [
  "first-contentful-paint",
  "largest-contentful-paint",
  "largest-contentful-paint-element",
  "total-blocking-time",
  "cumulative-layout-shift",
  "speed-index",
  "interactive",
  "lcp-lazy-loaded",
  "unsized-images",
  "prioritize-lcp-image",
  "bootup-time",
  "mainthread-work-breakdown",
  "font-display",
  "modern-image-formats",
  "total-byte-weight",
];

function nodeOf(audit) {
  const items = audit?.details?.items || [];
  for (const item of items) {
    if (item.node) {
      return {
        selector: item.node.selector,
        snippet: item.node.snippet,
        nodeLabel: item.node.nodeLabel,
      };
    }
  }
  return undefined;
}

const audits = {};
for (const id of keepIds) {
  const a = raw.audits?.[id];
  if (!a) continue;
  const out = {
    id: a.id,
    title: a.title,
    score: a.score,
    scoreDisplayMode: a.scoreDisplayMode,
    numericValue: a.numericValue,
    numericUnit: a.numericUnit,
    displayValue: a.displayValue,
  };
  const node = nodeOf(a);
  if (node) out.lcpOrIssueNode = node;
  if (id === "mainthread-work-breakdown" && a.details?.items) {
    out.topTasks = a.details.items.slice(0, 4).map((t) => ({
      group: t.group,
      duration: t.duration,
    }));
  }
  audits[id] = out;
}

const perf = raw.categories?.performance;
const summary = {
  lighthouseVersion: raw.lighthouseVersion,
  requestedUrl: raw.requestedUrl,
  finalUrl: raw.finalUrl,
  fetchTime: raw.fetchTime,
  gatherMode: raw.gatherMode,
  userAgent: raw.userAgent,
  runtimeError: raw.runtimeError ?? null,
  runWarnings: raw.runWarnings ?? [],
  environment: {
    networkUserAgent: raw.environment?.networkUserAgent,
    hostUserAgent: raw.environment?.hostUserAgent,
    benchmarkIndex: raw.environment?.benchmarkIndex,
  },
  configSettings: {
    formFactor: raw.configSettings?.formFactor,
    throttlingMethod: raw.configSettings?.throttlingMethod,
    throttling: raw.configSettings?.throttling,
    screenEmulation: raw.configSettings?.screenEmulation,
    onlyCategories: raw.configSettings?.onlyCategories,
  },
  categories: {
    performance: {
      id: "performance",
      title: "Performance",
      score: perf?.score,
      metricAuditRefs: (perf?.auditRefs || [])
        .filter((r) => r.group === "metrics" && r.weight > 0)
        .map((r) => ({ id: r.id, weight: r.weight })),
    },
  },
  audits,
};

fs.writeFileSync(dest, JSON.stringify(summary, null, 2));
const p = Math.round((perf?.score ?? 0) * 100);
const lcp = raw.audits["largest-contentful-paint"];
const cls = raw.audits["cumulative-layout-shift"];
const tbt = raw.audits["total-blocking-time"];
console.log(
  `${raw.requestedUrl} perf=${p} LCP=${lcp?.displayValue} CLS=${cls?.displayValue} TBT=${tbt?.displayValue} bytes=${fs.statSync(dest).size}`,
);
