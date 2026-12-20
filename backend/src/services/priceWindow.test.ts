import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PriceComp } from '../types/Item.types.js';
import { applyPriceWindow, classifyCompKind, isConfirmedSale, roundAskingPrice } from './priceWindow.js';

const NOW = new Date('2026-12-21T12:00:00.000Z');

function comp(partial: Partial<PriceComp> & Pick<PriceComp, 'price' | 'kind'>): PriceComp {
  return {
    title: partial.title ?? 'Rower górski',
    price: partial.price,
    kind: partial.kind,
    date: partial.date === undefined ? '2026-12-10T12:00:00.000Z' : partial.date,
    source: partial.source ?? 'olx',
    url: partial.url ?? `https://example.test/${partial.price}-${partial.kind}`,
  };
}

test('averages at least 5 confirmed sales from the last 30 days', () => {
  const sales = [100, 120, 140, 160, 180].map((price, i) =>
    comp({ price, kind: 'sold', date: `2026-12-${10 + i}T12:00:00.000Z`, url: `https://sold.test/${i}` })
  );
  const asking = [comp({ price: 999, kind: 'asking', url: 'https://ask.test/1' })];

  const result = applyPriceWindow([...sales, ...asking], NOW);

  assert.equal(result.basis, 'sales');
  assert.equal(result.windowDays, 30);
  assert.equal(result.usedComps.length, 5);
  assert.equal(result.listingPrice, 140);
  assert.equal(result.floor, 140);
  assert.ok(result.usedComps.every((entry) => entry.kind === 'sold'));
});

test('widens to 90 days when fewer than 5 sales exist in 30 days', () => {
  const recent = [100, 200].map((price, i) =>
    comp({ price, kind: 'sold', date: '2026-12-15T12:00:00.000Z', url: `https://sold.test/recent-${i}` })
  );
  const older = [300, 400].map((price, i) =>
    comp({ price, kind: 'sold', date: '2026-10-20T12:00:00.000Z', url: `https://sold.test/older-${i}` })
  );
  const tooOld = [comp({ price: 50, kind: 'sold', date: '2026-08-01T12:00:00.000Z', url: 'https://sold.test/old' })];

  const result = applyPriceWindow([...recent, ...older, ...tooOld], NOW);

  assert.equal(result.basis, 'sales');
  assert.equal(result.windowDays, 90);
  assert.equal(result.usedComps.length, 4);
  assert.equal(result.listingPrice, 250);
  assert.equal(result.floor, 250);
  assert.ok(result.usedComps.every((entry) => entry.url !== 'https://sold.test/old'));
});

test('falls back to asking prices and labels them as asking, not sales', () => {
  const asking = [80, 100, 120].map((price, i) =>
    comp({ price, kind: 'asking', date: '2026-12-18T12:00:00.000Z', url: `https://ask.test/${i}` })
  );

  const result = applyPriceWindow(asking, NOW);

  assert.equal(result.basis, 'asking');
  assert.equal(result.windowDays, null);
  assert.equal(result.listingPrice, 100);
  assert.equal(result.floor, 100);
  assert.match(result.note ?? '', /cen wywoławczych/);
  assert.ok(result.usedComps.every((entry) => entry.kind === 'asking'));
});

test('refuses to treat an asking price as a sale', () => {
  const askingAsIfSold = [100, 110, 120, 130, 140].map((price, i) =>
    comp({
      price,
      kind: classifyCompKind('asking'),
      date: '2026-12-18T12:00:00.000Z',
      url: `https://ask.test/not-sold-${i}`,
    })
  );

  assert.equal(isConfirmedSale({ kind: 'asking' }), false);
  assert.equal(classifyCompKind('asking'), 'asking');
  assert.equal(classifyCompKind('sold'), 'sold');
  assert.equal(classifyCompKind('ended'), 'asking');

  const result = applyPriceWindow(askingAsIfSold, NOW);

  assert.equal(result.basis, 'asking');
  assert.notEqual(result.basis, 'sales');
  assert.equal(result.windowDays, null);
  assert.equal(result.usedComps.length, 5);
  assert.ok(result.usedComps.every((entry) => entry.kind === 'asking'));
});

test('does not invent a window for sales without a date', () => {
  const undatedSales = [100, 120, 140, 160, 180].map((price, i) =>
    comp({ price, kind: 'sold', date: null, url: `https://sold.test/undated-${i}` })
  );
  const asking = [comp({ price: 90, kind: 'asking', url: 'https://ask.test/fallback' })];

  const result = applyPriceWindow([...undatedSales, ...asking], NOW);

  assert.equal(result.basis, 'asking');
  assert.equal(result.listingPrice, 90);
});

test('rounds to a normal PLN asking price', () => {
  assert.equal(roundAskingPrice(12.4), 12);
  assert.equal(roundAskingPrice(47), 45);
  assert.equal(roundAskingPrice(144), 140);
});
