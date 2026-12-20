import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  allegroOfferUrl,
  buildAllegroPricePatch,
  buildAllegroProductOfferPayload,
  formatAllegroAmount,
} from './allegroOffer.js';

const sampleItem = {
  id: 'item-1',
  name: 'Rower miejski',
  itemType: 'rower',
  listingTitle: 'Rower miejski 28 cali',
  description: 'Lekki rower do miasta, sprawne hamulce.',
  listingPrice: 850,
  condition: 'używany_dobry' as const,
  shippingChoice: 'either' as const,
  shippingAdvice: 'shipping' as const,
};

test('builds a POST /sale/product-offers payload from the item folder', () => {
  const payload = buildAllegroProductOfferPayload({
    item: sampleItem,
    imageUrls: [
      'https://cdn.example.com/uploads/photo-a.jpg',
      'https://cdn.example.com/uploads/photo-b.jpg',
    ],
    categoryId: '16418',
  });

  assert.equal(payload.name, 'Rower miejski 28 cali');
  assert.equal(payload.sellingMode.format, 'BUY_NOW');
  assert.deepEqual(payload.sellingMode.price, { amount: '850.00', currency: 'PLN' });
  assert.deepEqual(payload.images, [
    'https://cdn.example.com/uploads/photo-a.jpg',
    'https://cdn.example.com/uploads/photo-b.jpg',
  ]);
  assert.equal(payload.productSet[0]?.product.category.id, '16418');
  assert.deepEqual(payload.productSet[0]?.product.images, payload.images);
  assert.equal(payload.productSet[0]?.quantity.value, 1);
  assert.equal(payload.stock.available, 1);
  assert.equal(payload.publication.status, 'ACTIVE');
  assert.equal(payload.external.id, 'item-1');
  assert.match(payload.description.sections[0]?.items[0]?.content ?? '', /Lekki rower do miasta/);
  assert.match(payload.description.sections[0]?.items[0]?.content ?? '', /Wysyłka albo odbiór osobisty/);
  assert.equal(payload.delivery.additionalInfo, 'Wysyłka albo odbiór osobisty');
  assert.equal(payload.location.countryCode, 'PL');
});

test('formats Allegro prices with two decimal places and builds a price patch', () => {
  assert.equal(formatAllegroAmount(90), '90.00');
  assert.deepEqual(buildAllegroPricePatch(765), {
    sellingMode: { price: { amount: '765.00', currency: 'PLN' } },
  });
  assert.equal(allegroOfferUrl('123456789'), 'https://allegro.pl/oferta/123456789');
});

test('refuses to build an Allegro offer without a price or photos', () => {
  assert.throws(
    () => buildAllegroProductOfferPayload({ item: { ...sampleItem, listingPrice: null }, imageUrls: ['https://cdn.example.com/a.jpg'] }),
    /cenę/,
  );
  assert.throws(
    () => buildAllegroProductOfferPayload({ item: sampleItem, imageUrls: [] }),
    /zdjęcie/,
  );
});
