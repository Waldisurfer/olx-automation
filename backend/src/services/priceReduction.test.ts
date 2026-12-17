import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ownsListing } from '../db/ownership.js';
import { computeReducedPrice, effectiveFloor, shouldScheduleReduction } from './priceReduction.js';

test('drops the price by the given percent and rounds to 10 PLN', () => {
  assert.equal(computeReducedPrice(1000, 10, 10), 900);
  assert.equal(computeReducedPrice(155, 10, 10), 140);
});

test('never prices below the floor and stops when the price cannot fall', () => {
  assert.equal(computeReducedPrice(100, 50, 80), 80);
  assert.equal(computeReducedPrice(20, 10, 10), null);
  assert.equal(computeReducedPrice(50, 10, 50), null);
});

test('rejects a non-positive price or percent', () => {
  assert.equal(computeReducedPrice(0, 10, 10), null);
  assert.equal(computeReducedPrice(100, 0, 10), null);
});

test('listing floor raises the system minimum and never undercuts it', () => {
  assert.equal(effectiveFloor(null, 10), 10);
  assert.equal(effectiveFloor(undefined, 10), 10);
  assert.equal(effectiveFloor(50, 10), 50);
  assert.equal(effectiveFloor(5, 10), 10);
});

test('schedules again only when a paused schedule can still drop the price', () => {
  const active = {
    status: 'active',
    priceReductionEnabled: true,
    nextReductionAt: null,
    price: 200,
    reductionPercent: 10,
    minPrice: 50,
  };

  assert.equal(shouldScheduleReduction(active, true, 10), 'schedule');
  assert.equal(shouldScheduleReduction({ ...active, minPrice: 200 }, true, 10), 'keep');
  assert.equal(shouldScheduleReduction({ ...active, nextReductionAt: '2026-05-01T00:00:00.000Z' }, true, 10), 'keep');
  assert.equal(shouldScheduleReduction({ ...active, priceReductionEnabled: false }, true, 10), 'clear');
  assert.equal(shouldScheduleReduction({ ...active, priceReductionEnabled: false }, false, 10), 'keep');
  assert.equal(shouldScheduleReduction(active, false, 10), 'keep');
  assert.equal(shouldScheduleReduction({ ...active, status: 'draft' }, true, 10), 'keep');
});

test('listing ownership follows the logged-in user, then the guest session', () => {
  assert.equal(ownsListing({}, {}), true);
  assert.equal(ownsListing({ userId: 1 }, { userId: 1 }), true);
  assert.equal(ownsListing({ userId: 1 }, { userId: 2 }), false);
  assert.equal(ownsListing({ userId: 1 }, { sessionId: 'guest' }), false);
  assert.equal(ownsListing({ sessionId: 'guest' }, { sessionId: 'guest' }), true);
  assert.equal(ownsListing({ sessionId: 'guest' }, { sessionId: 'other' }), false);
  assert.equal(ownsListing({ userId: 4, sessionId: 'guest' }, { sessionId: 'guest' }), false);
});
