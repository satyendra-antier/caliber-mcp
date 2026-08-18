'use strict';

/** Conservative monthly API cost for 1,000 RAG drafts/day. Prices are assumptions in NOTES.md. */

const INPUT_TOKENS = 1800;
const OUTPUT_TOKENS = 280;
const REQ_PER_DAY = 1000;
const INPUT_PER_M = 0.8;
const OUTPUT_PER_M = 4.0;
const SKIP_RATE = 0.3;

function dailyUsd(skipLlmRate = 0) {
  const calls = REQ_PER_DAY * (1 - skipLlmRate);
  const inputUsd = (calls * INPUT_TOKENS * INPUT_PER_M) / 1e6;
  const outputUsd = (calls * OUTPUT_TOKENS * OUTPUT_PER_M) / 1e6;
  return Math.round((inputUsd + outputUsd) * 100) / 100;
}

function monthlyUsd(skipLlmRate = 0) {
  return Math.round(dailyUsd(skipLlmRate) * 30 * 100) / 100;
}

module.exports = {
  INPUT_TOKENS,
  OUTPUT_TOKENS,
  dailyUsd,
  monthlyUsd,
  conservativeMonth: monthlyUsd(0),
  withSkipMonth: monthlyUsd(SKIP_RATE),
};
