import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  confirmedSalesTotal,
  parseConfirmedSalePrice,
  parseSaleMarketplace,
  saleTitle,
} from './itemSales.js';

test('sums only confirmed sale prices and ignores missing or invalid amounts', () => {
  assert.equal(confirmedSalesTotal([]), 0);
  assert.equal(confirmedSalesTotal([{ salePrice: 140 }, { salePrice: 90.5 }]), 230.5);
  assert.equal(
    confirmedSalesTotal([
      { salePrice: 200 },
      { salePrice: 0 },
      { salePrice: Number.NaN },
      { salePrice: -10 },
    ]),
    200,
  );
});

test('does not invent a sale price from a listing price or empty input', () => {
  assert.equal(parseConfirmedSalePrice(undefined), null);
  assert.equal(parseConfirmedSalePrice(null), null);
  assert.equal(parseConfirmedSalePrice(''), null);
  assert.equal(parseConfirmedSalePrice('140'), null);
  assert.equal(parseConfirmedSalePrice(0), null);
  assert.equal(parseConfirmedSalePrice(-5), null);
  assert.equal(parseConfirmedSalePrice(140), 140);
  assert.equal(parseConfirmedSalePrice(99.999), 100);
});

test('accepts only the known marketplaces and leaves the field empty when none is picked', () => {
  assert.equal(parseSaleMarketplace(undefined), null);
  assert.equal(parseSaleMarketplace(''), null);
  assert.equal(parseSaleMarketplace('olx'), 'olx');
  assert.equal(parseSaleMarketplace('allegro'), 'allegro');
  assert.equal(parseSaleMarketplace('vinted'), 'vinted');
  assert.equal(parseSaleMarketplace('local'), 'local');
  assert.equal(parseSaleMarketplace('other'), 'other');
  assert.equal(parseSaleMarketplace('facebook'), null);
});

test('uses the listing title when present, otherwise the item name', () => {
  assert.equal(saleTitle({ name: 'Kurtka', listingTitle: 'Kurtka zimowa damska' }), 'Kurtka zimowa damska');
  assert.equal(saleTitle({ name: 'Kurtka', listingTitle: '  ' }), 'Kurtka');
});
