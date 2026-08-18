'use strict';

const { PRODUCTS } = require('./catalogue');

function tokensFromQuery(q) {
  return String(q || '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length > 2 && !['the', 'for', 'and', 'under', 'something'].includes(t));
}

function guessMaxPrice(q) {
  const s = String(q || '').toLowerCase();
  const m = s.match(/(?:£|gbp|under|below)\s*(\d{2,4})/i) || s.match(/(\d{2,4})\s*(?:bucks|pounds|gbp)/i);
  if (m) return Number(m[1]);
  if (/hundred/.test(s) && /(under|below|less)/.test(s)) return 100;
  return null;
}

function keywordFallback(q) {
  const keywords = tokensFromQuery(q);
  const maxPriceGbp = guessMaxPrice(q);
  return { category: null, maxPriceGbp, keywords, source: 'keyword_fallback' };
}

function applyFilters(filters) {
  const category = filters.category;
  const maxPriceGbp = filters.maxPriceGbp;
  const keywords = (filters.keywords || []).map((k) => k.toLowerCase());
  const sql = [
    'SELECT * FROM products WHERE 1=1',
    category ? 'AND category = ?' : null,
    maxPriceGbp != null ? 'AND price_gbp <= ?' : null,
    keywords.length ? `AND (${keywords.map(() => '(lower(name) LIKE ? OR lower(description) LIKE ?)').join(' OR ')})` : null,
  ]
    .filter(Boolean)
    .join(' ');

  const rows = PRODUCTS.filter((p) => {
    if (category && p.category !== category) return false;
    if (maxPriceGbp != null && p.priceGbp > maxPriceGbp) return false;
    if (!keywords.length) return true;
    const blob = `${p.name} ${p.description}`.toLowerCase();
    return keywords.some((k) => blob.includes(k.toLowerCase()));
  });

  return { rows, sql, params: [category, maxPriceGbp, ...keywords].filter((x) => x != null && x !== '') };
}

module.exports = { keywordFallback, applyFilters, guessMaxPrice, tokensFromQuery };
