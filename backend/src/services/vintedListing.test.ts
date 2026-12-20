import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { test } from 'node:test';
import {
  VINTED_NEEDS_LOGIN,
  formatVintedPrice,
  isVintedLoginUrl,
  isVintedLoginWall,
  localPhotoPaths,
  mapItemToVintedForm,
  parseVintedListingRef,
  vintedEditListingUrl,
  vintedListingUrl,
  vintedNewListingUrl,
} from './vintedListing.js';

const sampleItem = {
  name: 'Rower miejski',
  itemType: 'rower',
  listingTitle: 'Rower miejski 28 cali',
  description: 'Lekki rower do miasta, sprawne hamulce.',
  listingPrice: 850,
  condition: 'używany_dobry' as const,
  shippingChoice: 'either' as const,
  shippingAdvice: 'shipping' as const,
};

test('maps item-folder title, description, price, photos, and shipping onto the Vinted form', () => {
  const fields = mapItemToVintedForm(sampleItem, ['/tmp/photo-a.jpg', '/tmp/photo-b.jpg']);

  assert.equal(fields.title, 'Rower miejski 28 cali');
  assert.match(fields.description, /Lekki rower do miasta/);
  assert.match(fields.description, /Wysyłka albo odbiór osobisty/);
  assert.equal(fields.price, 850);
  assert.equal(fields.priceText, '850');
  assert.deepEqual(fields.photoPaths, ['/tmp/photo-a.jpg', '/tmp/photo-b.jpg']);
  assert.equal(fields.shippingChoice, 'either');
  assert.equal(fields.wantsShipping, true);
  assert.equal(fields.wantsPickup, true);
  assert.equal(fields.parcelSize, 'large');
  assert.ok(fields.parcelLabels.includes('Duża'));
  assert.ok(fields.conditionLabels.includes('Bardzo dobry'));
  assert.ok(fields.categoryHints.includes('Rowery'));
  assert.equal(fields.brandFallback, 'Bez marki');
});

test('uses pickup-only mapping when the seller chose personal pickup', () => {
  const fields = mapItemToVintedForm(
    { ...sampleItem, shippingChoice: 'pickup', itemType: 'książka', name: 'Atlas' },
    ['/tmp/book.jpg'],
  );
  assert.equal(fields.wantsPickup, true);
  assert.equal(fields.wantsShipping, false);
  assert.equal(fields.parcelSize, 'small');
});

test('refuses to map a Vinted form without a price or photos', () => {
  assert.throws(
    () => mapItemToVintedForm({ ...sampleItem, listingPrice: null }, ['/tmp/photo-a.jpg']),
    /cenę/,
  );
  assert.throws(
    () => mapItemToVintedForm(sampleItem, []),
    /zdjęcie/,
  );
});

test('parses a Vinted listing id from the public item URL', () => {
  assert.deepEqual(parseVintedListingRef('https://www.vinted.pl/items/123456789-rower-miejski'), {
    id: '123456789',
    url: 'https://www.vinted.pl/items/123456789',
  });
  assert.equal(parseVintedListingRef('https://www.vinted.pl/member/login'), null);
  assert.equal(vintedListingUrl('42'), 'https://www.vinted.pl/items/42');
  assert.equal(vintedEditListingUrl('42'), 'https://www.vinted.pl/items/42/edit');
  assert.equal(vintedNewListingUrl(), 'https://www.vinted.pl/items/new');
  assert.equal(formatVintedPrice(90.5), '90,50');
});

test('detects a Vinted login wall and leaves a filled listing form alone', () => {
  assert.equal(isVintedLoginUrl('https://www.vinted.pl/member/login'), true);
  assert.equal(isVintedLoginUrl('https://www.vinted.pl/items/new'), false);
  assert.equal(isVintedLoginWall({
    url: 'https://www.vinted.pl/member/login?ref=%2Fitems%2Fnew',
    bodyText: 'Zaloguj się',
  }), true);
  assert.equal(isVintedLoginWall({
    url: 'https://www.vinted.pl/items/new',
    bodyText: 'Tytuł opis cena dodaj zdjęcia',
  }), false);
  assert.match(VINTED_NEEDS_LOGIN, /logowania/);
});

test('collects local photo files for Playwright upload', () => {
  const dir = mkdtempSync(join(tmpdir(), 'vinted-photos-'));
  writeFileSync(join(dir, 'photo-a.jpg'), 'fake');
  assert.deepEqual(localPhotoPaths(['photo-a', 'missing'], dir), [join(dir, 'photo-a.jpg')]);
});
