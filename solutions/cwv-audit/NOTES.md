# Performance audit — Kumaon Trail Co. product listing

Next.js App Router. Measured artifact is `next start -p 3005`, **not** static lab HTML.

**No GitHub URL.** Spec allows GitHub **or paste the diff** — full unified diff is in `audits/changes.diff` and below. Do not invent a repo.

WebPageTest is not reachable from this environment. Bottlenecks were identified with **Lighthouse 12.6 + Chrome DevTools protocol** (`throttling-method=simulate`, Slow 4G 1.6 Mbps / 4× CPU, mobile 412×823) against the production Next server. Full JSON is ~2MB per run in `audits/raw/`; `audits/lighthouse-runs.json` is the extracted environment + performance audits from those navigations (`runtimeError: null`, `benchmarkIndex: 2292.5`).

Commands:

```
npx next start -p 3005
npx lighthouse@12.6.0 http://127.0.0.1:3005/before --only-categories=performance --form-factor=mobile --throttling-method=simulate --chrome-flags="--headless --no-sandbox --disable-gpu"
# same for /after and /failed-lazy
```

Screenshots of the live routes: `audits/page-before.png`, `audits/page-after.png`. Scorecards: `audits/baseline.png`, `audits/after-scores.png`.

## 1. Baseline (real Next routes)

| Route | Perf | LCP | CLS | TBT | requestedUrl |
|---|---|---|---|---|---|
| **/before** | **54** | **4.6 s** | **0.054** | **2,490 ms** | `http://127.0.0.1:3005/before` |
| **/after** | **95** | **2.8 s** | **0** | **30 ms** | `http://127.0.0.1:3005/after` |
| **/failed-lazy** | **35** | **4.6 s** | **0.448** | **2,550 ms** | `http://127.0.0.1:3005/failed-lazy` |

fetchTime before `2026-08-17T13:58:50.466Z`, after `13:59:04.914Z`, failed-lazy `13:59:18.506Z`. LCP element on /before: `body > main > img` snippet `<img src="/hero-unopt.jpg" alt="Pindari trail ridgeline">`. On /after: `div.hero-slot > img` with `fetchpriority="high" width="800" height="480" data-nimg="1"`.

FID is deprecated. TBT is the lab proxy; INP is the field metric.

## 2. Top 3 issues (root cause)

1. **TBT 2,490 ms — main thread after FCP.** `/before` is a Client Component. Hydration evaluates `lib/simulated-heavy-import.js` (650 ms busy loop, standing in for `moment` + full `lodash` on a listing). Window-guarded so SSR/`next build` does not stall. Lighthouse 4× CPU turns that into ~2.5 s of blocking. `next build` First Load JS is ~88 kB on both routes — TBT is CPU, not byte size. `/after` drops that import (TBT **30 ms**).

2. **LCP 4.6 s — hero is a 447 KB 2400×1440 JPEG with no `fetchpriority` and no dimensions.** Simulate Slow 4G (1638 kbps) has to download it. Lighthouse `unsized-images` score 0.5 on that node. `/after` uses `next/image` `priority` + `hero-opt.jpg` 800×480 / 26 KB via `/_next/image` (sharp) → LCP **2.8 s**. Still not a sub-2.5 “good” on Slow 4G localhost TTFB; we did not type a fake 0.9 s.

3. **CLS risk — layout not reserved.** On `/before` Next preloads `/hero-unopt.jpg` (eager `<img>` in SSR HTML), so the hero often wins the race and CLS stays **0.054**. Promo is still injected 200 ms after paint with no `min-height`. The **failed lazy experiment** removes the preload (`/failed-lazy` HTML preloads only `pole.jpg`) and CLS jumps to **0.448** when the unsized LCP image finally decodes. `/after` puts Promo in the first HTML with `.promo { min-height: 56px }`, `aspect-ratio` slots, `next/font` `display: "optional"` only on the after layout — CLS **0**.

## 3. Fixes (after)

- Server Component listing — `simulatedHeavyImportCost` is not on this graph.
- `Hero` / `ProductCard` / `Promo` extracted; SKUs live in `lib/products.js` (one source).
- `next/image` `priority` + `sizes`; AVIF/WebP via `next.config.mjs` + sharp.
- Promo in first HTML; reserved min-height; card `aspect-ratio`.
- Nested `app/after/layout.js`: Inter `display: "optional"` + `adjustFontFallback`. `/before` still uses blocking `@import` Inter `display=auto`.
- `next/dynamic(() => import("./Reviews"), { ssr: false })` so review UI is not in the listing chunk.

## 4. Fix that did not help (measured)

`/failed-lazy` is the same Client listing with **`loading="lazy"` on the hero `<img>`** (executable JSX, not a comment). Lighthouse: perf **35** (worse than 54), CLS **0.448** (was 0.054), LCP still **4.6 s**. Lazy on the LCP image delays discovery (no preload) and the unsized image then shoves the grid. Lazy belongs on below-fold pole thumbs only (`ProductCard` uses `next/image` default lazy).

## 5. Diff (req — no GitHub)

See `audits/changes.diff`. Headline:

```diff
--- a/app/before/BeforeListing.js
+++ b/app/after/page.js
-"use client";
-import { simulatedHeavyImportCost } from "../../lib/simulated-heavy-import";
+import dynamic from "next/dynamic";
+import Hero from "./Hero";
+import ProductCard from "./ProductCard";
+import Promo from "./Promo";
-      {promo ? <div className="promo">{promo}</div> : null}
-      <img src="/hero-unopt.jpg" alt={HERO_ALT} />
+      <Promo />
+      <Hero />  /* next/image priority, sized hero-opt.jpg */
```

Also added `app/failed-lazy/page.js` (`<BeforeListing lazyHero />`), `app/after/{Hero,ProductCard,Promo,layout,after.css}`, `lib/products.js`.

## 6. Production monitor

- **CrUX / RUM** `web-vitals`: `onLCP`, `onINP`, `onCLS` (p75, URL + device). Lab TBT ≠ field INP.
- LCP attribution: element, TTFB, load delay, render delay — catch another client-only or lazy hero.
- CLS debug: `hadRecentInput`, node that shifted (promo, unsized img, font).
- JS: fail CI if `/after` client bundle grows past a budget (`next build` First Load JS is the baseline: 93.7 kB).
- Do not use Lighthouse-on-localhost as the SLO. This lab used simulate Slow 4G against `127.0.0.1`.

## Metrics

| | Measures | Here |
|---|---|---|
| LCP | When the hero is painted | 447 KB unsized JPEG vs `next/image` priority |
| CLS | Unsettled layout | Injected promo; lazy unsized hero (0.448 on /failed-lazy) |
| INP | Interaction to next paint | Field; not measured in this lab |
| TBT | Long tasks after FCP (lab) | 650 ms hydrate loop × 4 CPU |
