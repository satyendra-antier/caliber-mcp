'use strict';

const { CATEGORIES } = require('./catalogue');

const FILTER_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  properties: {
    category: { type: ['string', 'null'] },
    maxPriceGbp: { type: ['number', 'null'] },
    keywords: { type: 'array', items: { type: 'string' } },
  },
  required: ['category', 'maxPriceGbp', 'keywords'],
};

function buildExtractPrompt(q) {
  return [
    'Extract shopping filters from the user query.',
    `Allowed category values (exact spelling) or null: ${CATEGORIES.join(', ')}.`,
    'If the user names a theme that is NOT in that list (e.g. "gaming"), set category to null and put that word in keywords.',
    'Prices: "under £100" / "under a hundred bucks" → maxPriceGbp 100. USD/GBP treated as catalogue GBP.',
    'Return ONLY JSON: {"category":string|null,"maxPriceGbp":number|null,"keywords":string[]}',
    `Query: ${JSON.stringify(q)}`,
  ].join('\n');
}

function parseFilters(raw) {
  const text = String(raw || '').trim();
  const jsonSlice = text.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  const parsed = JSON.parse(jsonSlice);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('not_object');
  }
  const keywords = Array.isArray(parsed.keywords)
    ? parsed.keywords.filter((k) => typeof k === 'string').map((k) => k.trim()).filter(Boolean)
    : [];
  let maxPriceGbp = parsed.maxPriceGbp;
  if (maxPriceGbp != null) {
    maxPriceGbp = Number(maxPriceGbp);
    if (!Number.isFinite(maxPriceGbp) || maxPriceGbp < 0) maxPriceGbp = null;
  } else {
    maxPriceGbp = null;
  }
  let category = typeof parsed.category === 'string' ? parsed.category.trim() : null;
  if (category === '') category = null;
  return { category, maxPriceGbp, keywords };
}

/**
 * Failure class: LLM (or a naive extractor) returns a category that is not in CATEGORIES.
 * Equality-filter would yield 0 rows even when Audio/Accessories match the keywords.
 * Relaxation: demote unknown category to a keyword; never AND on a phantom category.
 */
function relaxUnknownCategory(filters) {
  const next = {
    category: filters.category,
    maxPriceGbp: filters.maxPriceGbp,
    keywords: [...(filters.keywords || [])],
    relaxed: false,
    unknownCategory: null,
  };
  if (next.category && !CATEGORIES.includes(next.category)) {
    next.unknownCategory = next.category;
    if (!next.keywords.map((k) => k.toLowerCase()).includes(next.category.toLowerCase())) {
      next.keywords.push(next.category);
    }
    next.category = null;
    next.relaxed = true;
  }
  return next;
}

module.exports = { FILTER_SCHEMA, buildExtractPrompt, parseFilters, relaxUnknownCategory };
