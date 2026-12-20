import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ITEM_DROP_INTERVAL_DAYS,
  applyItemPriceDrop,
  ensureNextPriceDropDate,
  floorDecision,
  isAtFloor,
  isDueForScheduledDrop,
  nextPriceDropDateFrom,
} from './itemPriceDrop.js';

test('drops the listing price by 10% and rounds to 10 PLN', () => {
  assert.deepEqual(applyItemPriceDrop(1000, 100), { kind: 'dropped', newPrice: 900 });
  assert.deepEqual(applyItemPriceDrop(155, 50), { kind: 'dropped', newPrice: 140 });
});

test('never drops a sellable item under its floor and stops when already at the floor', () => {
  assert.deepEqual(applyItemPriceDrop(100, 95), { kind: 'dropped', newPrice: 95 });
  assert.deepEqual(applyItemPriceDrop(140, 140), { kind: 'at_floor' });
  assert.deepEqual(applyItemPriceDrop(80, 90), { kind: 'at_floor' });
  assert.equal(isAtFloor(140, 140), true);
  assert.equal(isAtFloor(150, 140), false);
});

test('sets the next drop date 30 days later when a listing price appears', () => {
  const now = new Date('2026-12-21T12:00:00.000Z');
  const next = nextPriceDropDateFrom(now);
  const expected = new Date(now.getTime() + ITEM_DROP_INTERVAL_DAYS * 24 * 60 * 60 * 1000).toISOString();

  assert.equal(ITEM_DROP_INTERVAL_DAYS, 30);
  assert.equal(next, expected);
  assert.equal(ensureNextPriceDropDate(140, null, now), expected);
  assert.equal(ensureNextPriceDropDate(140, '2027-01-01T00:00:00.000Z', now), '2027-01-01T00:00:00.000Z');
  assert.equal(ensureNextPriceDropDate(null, null, now), null);
});

test('excludes a sold item from the scheduled drop job even when the drop date has passed', () => {
  const now = new Date('2026-12-21T12:00:00.000Z');
  const dueDate = '2026-12-01T12:00:00.000Z';

  assert.equal(isDueForScheduledDrop({
    status: 'active',
    listingPrice: 140,
    nextPriceDropDate: dueDate,
  }, now), true);

  assert.equal(isDueForScheduledDrop({
    status: 'sold',
    listingPrice: 140,
    nextPriceDropDate: dueDate,
  }, now), false);
});

test('suggests a lower price for a bulky item only as a seller decision', () => {
  const bulky = floorDecision({
    name: 'Szafa trzydrzwiowa',
    itemType: 'meble',
    listingTitle: '',
    description: '',
    photoQuality: {},
    listingPrice: 200,
    floor: 200,
  });
  assert.equal(bulky.bulky, true);
  assert.equal(bulky.suggestedPrice, 180);
  assert.match(bulky.note, /odbiór|zestawie|pozbycia/);

  const sellable = floorDecision({
    name: 'Kurtka zimowa',
    itemType: 'ubranie',
    listingTitle: '',
    description: '',
    photoQuality: {},
    listingPrice: 140,
    floor: 140,
  });
  assert.equal(sellable.bulky, false);
  assert.equal(sellable.suggestedPrice, null);
});
