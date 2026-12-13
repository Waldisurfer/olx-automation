#!/usr/bin/env node
// Suggests an OLX price from comparable listing prices.
// Usage: node price.mjs 120 150 99 1 4999     (or: echo "120 150 99" | node price.mjs)
// Ported from backend/src/services/PricingService.ts, plus charm pricing (e.g. 209 instead of 210).

const TRIM_FRACTION = 0.1;      // drop bottom and top 10% (1 PLN placeholders, wrong-category items)
const MARKUP = 1.05;            // start 5% above market to leave room for price drops
const ROUNDING_STEP_PLN = 10;
const CHARM_THRESHOLD_PLN = 50; // below this a "-1" ending looks odd, just round to whole PLN

export function suggestPrice(rawPrices) {
  const prices = rawPrices
    .filter((p) => Number.isFinite(p) && p > 0)
    .toSorted((a, b) => a - b);

  if (prices.length === 0) {
    return { suggestedPrice: null, trimmedMean: null, minPrice: null, maxPrice: null, sampleSize: 0 };
  }

  const trimCount = Math.floor(prices.length * TRIM_FRACTION);
  const trimmed = prices.slice(trimCount, prices.length - trimCount);
  const trimmedMean = trimmed.reduce((sum, p) => sum + p, 0) / trimmed.length;

  return {
    suggestedPrice: toListingPrice(trimmedMean * MARKUP),
    trimmedMean: Math.round(trimmedMean),
    minPrice: prices[0],
    maxPrice: prices.at(-1),
    sampleSize: prices.length,
  };
}

function toListingPrice(value) {
  if (value < CHARM_THRESHOLD_PLN) return Math.round(value);
  return Math.round(value / ROUNDING_STEP_PLN) * ROUNDING_STEP_PLN - 1;
}

function parsePrices(text) {
  return text
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((token) => Number(token.replace(',', '.')));
}

async function readStdin() {
  if (process.stdin.isTTY) return '';
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf8');
}

async function main() {
  const input = process.argv.length > 2 ? process.argv.slice(2).join(' ') : await readStdin();
  const prices = parsePrices(input);
  const invalid = prices.filter((p) => !Number.isFinite(p));
  if (invalid.length > 0) {
    console.error('Error: every price must be a number, e.g. `node price.mjs 120 150 99`');
    process.exit(1);
  }
  console.log(JSON.stringify(suggestPrice(prices), null, 2));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error('Error:', err.message);
    process.exit(1);
  });
}
