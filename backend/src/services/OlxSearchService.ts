import axios from 'axios';
import * as cheerio from 'cheerio';
import type { PriceComp } from '../types/Item.types.js';
import type { SimilarListing } from '../types/Listing.types.js';

const OLX_SEARCH_URL = 'https://www.olx.pl/oferty/q-';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'pl-PL,pl;q=0.9',
};

export interface ListingWithDescription extends SimilarListing {
  description: string;
}

export interface MarketSearchResult {
  comps: PriceComp[];
  error: string | null;
}

interface OlxAd {
  id?: number | string;
  title?: string;
  url?: string;
  status?: string;
  isActive?: boolean;
  createdTime?: string;
  lastRefreshTime?: string;
  price?: {
    free?: boolean;
    exchange?: boolean;
    regularPrice?: { value?: number } | null;
  } | null;
}

export const OlxSearchService = {
  async findSimilar(keywords: string, _categoryId?: number): Promise<SimilarListing[]> {
    try {
      return await scrapeOlx(keywords);
    } catch (err) {
      console.warn('[OlxSearch] Scrape failed:', err);
      return [];
    }
  },

  async findMarketComps(keywords: string): Promise<MarketSearchResult> {
    try {
      const html = await fetchHtml(searchUrl(keywords));
      const fromState = parsePrerenderedAds(html);
      const comps = fromState.length > 0 ? fromState : parseCards(html).map(cardToAskingComp);
      return { comps, error: null };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Nie udało się pobrać ofert OLX.';
      console.warn('[OlxSearch] Market search failed:', err);
      return { comps: [], error: `Wyszukiwanie OLX nie powiodło się: ${message}` };
    }
  },

  async fetchDescriptions(keywords: string): Promise<ListingWithDescription[]> {
    try {
      const listings = await scrapeOlx(keywords);
      const top = listings.slice(0, 5);
      const results = await Promise.allSettled(
        top.map(async (l) => {
          const description = await scrapeDescription(l.url);
          return { ...l, description };
        })
      );
      return results
        .filter((r): r is PromiseFulfilledResult<ListingWithDescription> => r.status === 'fulfilled' && r.value.description.length > 20)
        .map((r) => r.value);
    } catch (err) {
      console.warn('[OlxSearch] fetchDescriptions failed:', err);
      return [];
    }
  },
};

function searchUrl(keywords: string): string {
  const slug = encodeURIComponent(keywords.trim().replace(/\s+/g, '-'));
  return `${OLX_SEARCH_URL}${slug}/`;
}

async function fetchHtml(url: string): Promise<string> {
  const { data } = await axios.get<string>(url, { headers: HEADERS, timeout: 15000 });
  return data;
}

async function scrapeDescription(listingUrl: string): Promise<string> {
  try {
    const data = await fetchHtml(listingUrl);
    const $ = cheerio.load(data);
    const desc =
      $('[data-cy="ad_description"] div').text().trim() ||
      $('[data-cy="ad_description"]').text().trim() ||
      $('[data-testid="ad-description-text"]').text().trim() ||
      $('div.css-bgzo2k').text().trim();
    return desc.slice(0, 1000);
  } catch {
    return '';
  }
}

async function scrapeOlx(keywords: string): Promise<SimilarListing[]> {
  const html = await fetchHtml(searchUrl(keywords));
  const fromState = parsePrerenderedAds(html);
  if (fromState.length > 0) {
    return fromState
      .filter((comp) => comp.kind === 'asking')
      .map((comp) => ({
        olxId: comp.url.split('-').pop() ?? comp.url,
        title: comp.title,
        price: comp.price,
        url: comp.url,
      }))
      .slice(0, 20);
  }
  return parseCards(html);
}

function parsePrerenderedAds(html: string): PriceComp[] {
  const marker = 'window.__PRERENDERED_STATE__= ';
  const start = html.indexOf(marker);
  if (start < 0) return [];

  try {
    const literal = extractJsStringLiteral(html.slice(start + marker.length));
    if (!literal) return [];
    const state = JSON.parse(literal) as { listing?: { listing?: { ads?: OlxAd[] } } };
    const ads = state.listing?.listing?.ads ?? [];
    return ads.map(adToComp).filter((comp): comp is PriceComp => comp != null);
  } catch (err) {
    console.warn('[OlxSearch] Could not parse prerendered state:', err);
    return [];
  }
}

function extractJsStringLiteral(source: string): string | null {
  if (!source.startsWith('"')) return null;
  for (let i = 1; i < source.length; i++) {
    if (source[i] === '\\') {
      i += 1;
      continue;
    }
    if (source[i] === '"') {
      return JSON.parse(source.slice(0, i + 1)) as string;
    }
  }
  return null;
}

function adToComp(ad: OlxAd): PriceComp | null {
  const title = (ad.title ?? '').trim();
  const url = (ad.url ?? '').trim();
  const price = ad.price?.regularPrice?.value;
  if (!title || !url || ad.price?.free || ad.price?.exchange) return null;
  if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return null;

  const sold = isOlxSold(ad);
  return {
    title,
    price,
    kind: sold ? 'sold' : 'asking',
    date: sold ? (ad.lastRefreshTime ?? ad.createdTime ?? null) : (ad.lastRefreshTime ?? ad.createdTime ?? null),
    source: 'olx',
    url,
  };
}

function isOlxSold(ad: OlxAd): boolean {
  const status = (ad.status ?? '').toLowerCase();
  return status === 'sold' || status === 'closed_sold';
}

function parseCards(html: string): SimilarListing[] {
  const $ = cheerio.load(html);
  const results: SimilarListing[] = [];

  $('[data-cy="l-card"]').each((_i, el) => {
    const $el = $(el);

    const titleEl = $el.find('[data-cy="ad-card-title"] h4, h6').first();
    const title = titleEl.text().trim();

    const priceEl = $el.find('[data-testid="ad-price"]').first();
    const priceText = priceEl.text().replace(/\s/g, '').replace('zł', '').replace(',', '.');
    const price = parseFloat(priceText);

    const linkEl = $el.find('a[href]').first();
    const href = linkEl.attr('href') ?? '';
    const url = href.startsWith('http') ? href : `https://www.olx.pl${href}`;

    const imgEl = $el.find('img').first();
    const thumbnailUrl = imgEl.attr('src') ?? imgEl.attr('data-src');

    const cityEl = $el.find('[data-testid="location-date"]').first();
    const locationCity = cityEl.text().split('-')[0].trim();

    const id = $el.attr('id') ?? href.split('/').filter(Boolean).pop() ?? String(Math.random());

    if (title && !isNaN(price) && price > 0) {
      results.push({ olxId: id, title, price, url, thumbnailUrl, locationCity });
    }
  });

  return results.slice(0, 20);
}

function cardToAskingComp(listing: SimilarListing): PriceComp {
  return {
    title: listing.title,
    price: listing.price,
    kind: 'asking',
    date: null,
    source: 'olx',
    url: listing.url,
  };
}
