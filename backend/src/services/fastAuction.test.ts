import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { claudeKeyConfigured, isAuctionReady } from './fastAuction.js';

describe('fast auction readiness', () => {
  it('accepts a drafted item with photos and a price', () => {
    assert.equal(isAuctionReady({
      listingTitle: 'Rower miejski',
      description: 'Sprawny rower.',
      listingPrice: 400,
      photoIds: ['photo-1'],
      status: 'active',
    }), true);
  });

  it('rejects an item that still has no draft or price', () => {
    assert.equal(isAuctionReady({
      listingTitle: '',
      description: '',
      listingPrice: null,
      photoIds: ['photo-1'],
    }), false);
  });

  it('treats a placeholder Claude key as missing', () => {
    assert.equal(claudeKeyConfigured(''), false);
    assert.equal(claudeKeyConfigured('sk-ant-...'), false);
    assert.equal(claudeKeyConfigured('sk-ant-real'), true);
  });
});
