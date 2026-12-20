import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ItemFolder } from '../types/Item.types.js';
import {
  ALLEGRO_NOT_CONNECTED,
  OLX_NOT_CONNECTED,
  VINTED_NEEDS_LOGIN,
  publishItemToMarketplaces,
  syncPublishedAdPrices,
  type PublishDeps,
} from './marketplacePublish.js';
import { MISSING_PUBLIC_PHOTO_URL, isPublicPhotoBaseUrl } from './publicPhotoUrl.js';

function sampleItem(overrides: Partial<ItemFolder> = {}): ItemFolder {
  return {
    id: 'item-1',
    name: 'Rower miejski',
    itemType: 'rower',
    condition: 'używany_dobry',
    listingTitle: 'Rower miejski 28 cali',
    description: 'Sprawny rower.',
    listingPrice: 850,
    floor: 600,
    nextPriceDropDate: null,
    status: 'active',
    salePrice: null,
    soldAt: null,
    marketplace: null,
    shippingAdvice: 'either',
    shippingReason: null,
    shippingChoice: 'either',
    shippingOverridden: false,
    needsDecision: false,
    decisionNote: null,
    suggestedPrice: null,
    suggestedAction: null,
    priceDropHistory: [],
    priceBasis: null,
    priceWindowDays: null,
    priceNote: null,
    comps: [],
    draftNote: null,
    researchedAt: null,
    photoIds: ['photo-a'],
    recommendedPhotoCount: 8,
    shotList: [],
    coveredShots: [],
    missingShots: [],
    photoQuality: {},
    groupingSource: 'manual',
    olxAdvertId: null,
    olxAdvertUrl: null,
    olxPublishStatus: null,
    olxPublishError: null,
    olxPriceUpdateError: null,
    allegroOfferId: null,
    allegroOfferUrl: null,
    allegroPublishStatus: null,
    allegroPublishError: null,
    allegroPriceUpdateError: null,
    vintedListingId: null,
    vintedListingUrl: null,
    vintedPublishStatus: null,
    vintedPublishError: null,
    vintedPriceUpdateError: null,
    createdAt: '2026-12-21T00:00:00.000Z',
    updatedAt: '2026-12-21T00:00:00.000Z',
    ...overrides,
  };
}

function trackingDeps(overrides: Partial<PublishDeps> = {}): { deps: PublishDeps; calls: string[] } {
  const calls: string[] = [];
  const deps: PublishDeps = {
    getConnections: async () => ({
      olx: { connected: false, credentialsConfigured: false, reason: OLX_NOT_CONNECTED },
      allegro: { connected: false, credentialsConfigured: false, reason: ALLEGRO_NOT_CONNECTED },
      vinted: { connected: false, credentialsConfigured: false, reason: VINTED_NEEDS_LOGIN },
    }),
    publicBaseUrl: () => 'https://cdn.example.com',
    createOlxAdvert: async () => {
      calls.push('createOlx');
      throw new Error('OLX publish should have been skipped');
    },
    updateOlxAdvert: async () => {
      calls.push('updateOlx');
      throw new Error('OLX update should have been skipped');
    },
    createAllegroOffer: async () => {
      calls.push('createAllegro');
      throw new Error('Allegro publish should have been skipped');
    },
    updateAllegroOffer: async () => {
      calls.push('updateAllegro');
      throw new Error('Allegro update should have been skipped');
    },
    updateOlxPrice: async () => {
      calls.push('priceOlx');
      throw new Error('OLX price update should have been skipped');
    },
    updateAllegroPrice: async () => {
      calls.push('priceAllegro');
      throw new Error('Allegro price update should have been skipped');
    },
    vintedPhotoPaths: () => ['/tmp/photo-a.jpg'],
    createVintedListing: async () => {
      calls.push('createVinted');
      throw new Error('Vinted publish should have been skipped');
    },
    updateVintedListing: async () => {
      calls.push('updateVinted');
      throw new Error('Vinted update should have been skipped');
    },
    updateVintedPrice: async () => {
      calls.push('priceVinted');
      throw new Error('Vinted price update should have been skipped');
    },
    ...overrides,
  };
  return { deps, calls };
}

test('skips OLX and Allegro publish when credentials or user tokens are missing', async () => {
  const { deps, calls } = trackingDeps();
  const { results, itemPatch } = await publishItemToMarketplaces(sampleItem(), deps);

  assert.deepEqual(calls, []);
  assert.equal(results[0]?.status, 'not_connected');
  assert.equal(results[1]?.status, 'not_connected');
  assert.equal(results[0]?.error, OLX_NOT_CONNECTED);
  assert.equal(results[1]?.error, ALLEGRO_NOT_CONNECTED);
  assert.equal(itemPatch.olxPublishStatus, 'not_connected');
  assert.equal(itemPatch.allegroPublishStatus, 'not_connected');
  assert.equal(itemPatch.allegroOfferId, null);
  assert.equal(itemPatch.olxAdvertId, null);
});

test('skips Vinted publish when the seller is not logged in and does not open a listing run', async () => {
  const { deps, calls } = trackingDeps();
  const { results, itemPatch } = await publishItemToMarketplaces(sampleItem(), deps);

  assert.equal(calls.includes('createVinted'), false);
  assert.equal(calls.includes('updateVinted'), false);
  assert.equal(results[2]?.marketplace, 'vinted');
  assert.equal(results[2]?.status, 'not_connected');
  assert.equal(results[2]?.error, VINTED_NEEDS_LOGIN);
  assert.equal(itemPatch.vintedPublishStatus, 'not_connected');
  assert.equal(itemPatch.vintedListingId, null);
  assert.equal(itemPatch.vintedListingUrl, null);
});

test('does not send localhost photo URLs when the public photo base URL is missing', async () => {
  assert.equal(isPublicPhotoBaseUrl('http://localhost:3001'), false);
  assert.equal(isPublicPhotoBaseUrl('http://127.0.0.1:3001'), false);
  assert.equal(isPublicPhotoBaseUrl('https://photos.example.com'), true);

  const { deps, calls } = trackingDeps({
    getConnections: async () => ({
      olx: { connected: true, credentialsConfigured: true, reason: null },
      allegro: { connected: true, credentialsConfigured: true, reason: null },
      vinted: { connected: false, credentialsConfigured: false, reason: VINTED_NEEDS_LOGIN },
    }),
    publicBaseUrl: () => 'http://localhost:3001',
  });

  const { results } = await publishItemToMarketplaces(sampleItem(), deps);
  assert.deepEqual(calls, []);
  assert.equal(results[0]?.status, 'failed');
  assert.equal(results[1]?.status, 'failed');
  assert.equal(results[0]?.error, MISSING_PUBLIC_PHOTO_URL);
  assert.equal(results[1]?.error, MISSING_PUBLIC_PHOTO_URL);
});

test('publishes to connected marketplaces and stores remote ids', async () => {
  const { deps, calls } = trackingDeps({
    getConnections: async () => ({
      olx: { connected: true, credentialsConfigured: true, reason: null },
      allegro: { connected: true, credentialsConfigured: true, reason: null },
      vinted: { connected: true, credentialsConfigured: true, reason: null },
    }),
    createOlxAdvert: async () => {
      calls.push('createOlx');
      return { id: 'olx-1', url: 'https://www.olx.pl/d/oferta/olx-1' };
    },
    createAllegroOffer: async () => {
      calls.push('createAllegro');
      return { id: 'alg-1', url: 'https://allegro.pl/oferta/alg-1' };
    },
    createVintedListing: async () => {
      calls.push('createVinted');
      return { id: 'vin-1', url: 'https://www.vinted.pl/items/vin-1' };
    },
  });

  const { results, itemPatch } = await publishItemToMarketplaces(sampleItem(), deps);
  assert.deepEqual(calls.sort(), ['createAllegro', 'createOlx', 'createVinted']);
  assert.equal(results[0]?.status, 'published');
  assert.equal(results[1]?.status, 'published');
  assert.equal(results[2]?.status, 'published');
  assert.equal(itemPatch.olxAdvertId, 'olx-1');
  assert.equal(itemPatch.allegroOfferId, 'alg-1');
  assert.equal(itemPatch.vintedListingId, 'vin-1');
  assert.equal(itemPatch.olxAdvertUrl, 'https://www.olx.pl/d/oferta/olx-1');
  assert.equal(itemPatch.allegroOfferUrl, 'https://allegro.pl/oferta/alg-1');
  assert.equal(itemPatch.vintedListingUrl, 'https://www.vinted.pl/items/vin-1');
});

test('does not mark Vinted as published when the browser run fails', async () => {
  const { deps } = trackingDeps({
    getConnections: async () => ({
      olx: { connected: false, credentialsConfigured: false, reason: OLX_NOT_CONNECTED },
      allegro: { connected: false, credentialsConfigured: false, reason: ALLEGRO_NOT_CONNECTED },
      vinted: { connected: true, credentialsConfigured: true, reason: null },
    }),
    createVintedListing: async () => {
      throw new Error('Vinted odrzuciło formularz: brak kategorii');
    },
  });

  const { results, itemPatch } = await publishItemToMarketplaces(sampleItem(), deps);
  assert.equal(results[2]?.status, 'failed');
  assert.equal(results[2]?.error, 'Vinted odrzuciło formularz: brak kategorii');
  assert.equal(itemPatch.vintedPublishStatus, 'failed');
  assert.equal(itemPatch.vintedListingId, null);
  assert.equal(itemPatch.vintedPublishError, 'Vinted odrzuciło formularz: brak kategorii');
});

test('keeps a local price drop when the remote marketplace update fails', async () => {
  const item = sampleItem({
    listingPrice: 765,
    olxAdvertId: 'olx-1',
    olxAdvertUrl: 'https://www.olx.pl/d/oferta/olx-1',
    allegroOfferId: 'alg-1',
    allegroOfferUrl: 'https://allegro.pl/oferta/alg-1',
    vintedListingId: 'vin-1',
    vintedListingUrl: 'https://www.vinted.pl/items/vin-1',
  });
  const { deps } = trackingDeps({
    getConnections: async () => ({
      olx: { connected: true, credentialsConfigured: true, reason: null },
      allegro: { connected: true, credentialsConfigured: true, reason: null },
      vinted: { connected: true, credentialsConfigured: true, reason: null },
    }),
    updateOlxPrice: async () => {
      throw new Error('OLX timeout');
    },
    updateAllegroPrice: async () => {
      throw new Error('Allegro rejected the price');
    },
    updateVintedPrice: async () => {
      throw new Error('Vinted rejected the price');
    },
  });

  const patch = await syncPublishedAdPrices(item, 765, deps);
  assert.equal(patch.olxPriceUpdateError, 'OLX timeout');
  assert.equal(patch.allegroPriceUpdateError, 'Allegro rejected the price');
  assert.equal(patch.vintedPriceUpdateError, 'Vinted rejected the price');
});
