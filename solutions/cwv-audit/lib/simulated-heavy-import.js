/**
 * Client-only main-thread cost standing in for moment + full lodash on the listing.
 * Runs at module eval in the browser so Lighthouse TBT (FCP→TTI) sees it.
 * Window guard: next build / SSR must not stall on this loop.
 */
export let simulatedHeavyImportCost = 0;

if (typeof window !== "undefined") {
  const until = performance.now() + 650;
  let acc = 0;
  while (performance.now() < until) {
    acc = (acc + 17) % 997;
  }
  simulatedHeavyImportCost = acc;
}
