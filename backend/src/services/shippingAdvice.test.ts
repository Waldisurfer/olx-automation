import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recommendShipping, sizeClassFor } from './shippingAdvice.js';

const emptyNotes = { listingTitle: '', description: '', photoQuality: {} };

test('recommends pickup for cheap bulky furniture because shipping would eat the price', () => {
  const result = recommendShipping({
    name: 'Szafa trzydrzwiowa',
    itemType: 'meble',
    listingPrice: 250,
    ...emptyNotes,
  });
  assert.equal(result.advice, 'pickup');
  assert.match(result.reason, /odbiór osobisty/);
});

test('lets a cheap small item ship', () => {
  const result = recommendShipping({
    name: 'Książka dla dzieci',
    itemType: 'książka',
    listingPrice: 25,
    ...emptyNotes,
  });
  assert.equal(result.advice, 'shipping');
});

test('does not treat a bike as bulky unless stored data says so', () => {
  assert.equal(sizeClassFor({ name: 'Rower miejski', itemType: 'rower', ...emptyNotes }), 'medium');
  assert.equal(sizeClassFor({ name: 'Duży rower elektryczny', itemType: 'rower', ...emptyNotes }), 'bulky');
});

test('uses a stored photo note for size and does not invent dimensions', () => {
  const result = recommendShipping({
    name: 'Komoda',
    itemType: 'meble',
    listingPrice: 180,
    listingTitle: '',
    description: '',
    photoQuality: { photo1: { issues: [], note: 'Na zdjęciu widać małą komodę.' } },
  });
  assert.notEqual(sizeClassFor({
    name: 'Komoda',
    itemType: 'meble',
    listingTitle: '',
    description: '',
    photoQuality: { photo1: { issues: [], note: 'Na zdjęciu widać małą komodę.' } },
  }), 'bulky');
  assert.ok(result.advice === 'shipping' || result.advice === 'either' || result.advice === 'pickup');
});
