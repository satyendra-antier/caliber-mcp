/** Single catalogue. Before, after, and failed-lazy all import this. */
export const PRODUCTS = [
  { sku: "KT-210", name: "Alaknanda carbon pole", pricePaise: 849900 },
  { sku: "KT-211", name: "Pindari foam grip pair", pricePaise: 429900 },
  { sku: "KT-214", name: "Milam glacier basket kit", pricePaise: 99000 },
];

export const PROMO = "Monsoon kit: free basket with KT-210";

export const HERO_ALT = "Pindari trail ridgeline";

export function formatInr(pricePaise) {
  return `₹${(pricePaise / 100).toFixed(0)}`;
}
