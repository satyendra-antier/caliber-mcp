'use strict';

const { buildExtractPrompt, parseFilters, relaxUnknownCategory } = require('./extract');
const { keywordFallback, applyFilters } = require('./query');

async function searchProducts(q, { complete, logger = console } = {}) {
  const log = {
    q,
    prompt: null,
    rawLlm: null,
    extracted: null,
    filtersApplied: null,
    sql: null,
    source: null,
    relaxation: null,
  };

  let filters;
  try {
    if (typeof complete !== 'function') {
      throw new Error('llm_unavailable');
    }
    log.prompt = buildExtractPrompt(q);
    log.rawLlm = await complete(log.prompt);
    filters = parseFilters(log.rawLlm);
    log.extracted = filters;
    log.source = 'llm';
  } catch (err) {
    logger.warn?.('llm_extract_failed', err.message || err);
    filters = keywordFallback(q);
    log.extracted = filters;
    log.source = 'keyword_fallback';
    log.llmError = err.message || String(err);
  }

  const relaxed = relaxUnknownCategory(filters);
  log.relaxation = relaxed.relaxed
    ? { kind: 'unknown_category_to_keyword', dropped: relaxed.unknownCategory }
    : null;
  log.filtersApplied = {
    category: relaxed.category,
    maxPriceGbp: relaxed.maxPriceGbp,
    keywords: relaxed.keywords,
  };

  const result = applyFilters(relaxed);
  log.sql = result.sql;

  logger.info?.('search', log);

  return {
    products: result.rows,
    meta: {
      source: log.source,
      filters: log.filtersApplied,
      sql: log.sql,
      prompt: log.prompt,
      rawLlm: log.rawLlm,
      relaxation: log.relaxation,
      llmError: log.llmError || null,
    },
  };
}

module.exports = { searchProducts };
