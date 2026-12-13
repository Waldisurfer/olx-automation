import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestPrice } from './price.mjs';

test('returns null suggestion when there are no comparable prices', () => {
  const result = suggestPrice([]);
  assert.equal(result.suggestedPrice, null);
  assert.equal(result.sampleSize, 0);
});

test('ignores non-positive and non-numeric prices', () => {
  const result = suggestPrice([0, -5, Number.NaN, 100]);
  assert.equal(result.sampleSize, 1);
});

test('trims bottom and top 10% before averaging', () => {
  // 10 prices: trims 1 (joke price 1) and 1 (outlier 5000) → mean of 100..170 step ~
  const prices = [1, 100, 110, 120, 130, 140, 150, 160, 170, 5000];
  const result = suggestPrice(prices);
  assert.equal(result.trimmedMean, 135);
  assert.equal(result.minPrice, 1);
  assert.equal(result.maxPrice, 5000);
});

test('suggests a charm price ending in 9, about 5% above the trimmed mean', () => {
  // mean 200 → 210 → 209
  const result = suggestPrice([190, 200, 210]);
  assert.equal(result.suggestedPrice, 209);
});

test('does not apply charm pricing to very cheap items', () => {
  // mean 10 → 10.5 → rounded 11, below the charm threshold
  const result = suggestPrice([10, 10, 10]);
  assert.equal(result.suggestedPrice, 11);
});

test('does not mutate the input array', () => {
  const prices = [300, 100, 200];
  suggestPrice(prices);
  assert.deepEqual(prices, [300, 100, 200]);
});
