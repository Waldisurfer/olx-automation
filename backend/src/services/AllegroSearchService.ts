import axios from 'axios';
import * as cheerio from 'cheerio';
import type { PriceComp } from '../types/Item.types.js';
import type { MarketSearchResult } from './OlxSearchService.js';

const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  'Accept-Language': 'pl-PL,pl;q=0.9',
  Accept: 'text/html,application/xhtml+xml',
};

const MONTHS: Record<string, number> = {
  stycznia: 0,
  lutego: 1,
  marca: 2,
  kwietnia: 3,
  maja: 4,
  czerwca: 5,
  lipca: 6,
  sierpnia: 7,
  września: 8,
  pazdziernika: 9,
  października: 9,
  listopada: 10,
  grudnia: 11,
};

export const AllegroSearchService = {
  async findEndedSales(keywords: string): Promise<MarketSearchResult> {
    const url = `https://allegro.pl/zakonczone?string=${encodeURIComponent(keywords.trim())}`;
    try {
      const { data, status } = await axios.get<string>(url, {
        headers: HEADERS,
        timeout: 15000,
        validateStatus: () => true,
      });
      if (status !== 200 || typeof data !== 'string' || data.length < 500) {
        return {
          comps: [],
          error: `Publiczne zakończone oferty Allegro są niedostępne (HTTP ${status}).`,
        };
      }
      if (/captcha-delivery|enable JS and disable any ad blocker/i.test(data)) {
        return {
          comps: [],
          error: 'Publiczne zakończone oferty Allegro są zablokowane przez zabezpieczenie strony.',
        };
      }
      return { comps: parseEndedSales(data), error: null };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Nie udało się pobrać zakończonych ofert Allegro.';
      console.warn('[AllegroSearch] Ended search failed:', err);
      return { comps: [], error: `Wyszukiwanie sprzedaży Allegro nie powiodło się: ${message}` };
    }
  },
};

function parseEndedSales(html: string): PriceComp[] {
  const $ = cheerio.load(html);
  const comps: PriceComp[] = [];

  $('article, [data-box-name="items-v3"] article, li').each((_i, el) => {
    const $el = $(el);
    const text = $el.text().replace(/\s+/g, ' ').trim();
    if (!text) return;

    const sold = saleEvidence(text);
    if (!sold) return;

    const title = ($el.find('h2').first().text() || $el.find('a[href*="/oferta/"]').first().text()).trim();
    const href = $el.find('a[href*="/oferta/"]').first().attr('href') ?? '';
    const url = href.startsWith('http') ? href : href ? `https://allegro.pl${href}` : '';
    const price = parsePln(text);
    if (!title || !url || price == null) return;

    comps.push({
      title,
      price,
      kind: 'sold',
      date: sold.date,
      source: 'allegro',
      url,
    });
  });

  return dedupe(comps).slice(0, 30);
}

function saleEvidence(text: string): { date: string | null } | null {
  const lower = text.toLowerCase();
  const sold = /\bsprzedan[oaey]\b/.test(lower) || /\bkupiono\b/.test(lower);
  const auctionSold = /licytacj[aęi].{0,40}(sprzedan|zakończon[ae] z ceną)/.test(lower)
    || /zakończon[ae] z ceną/.test(lower);
  if (!sold && !auctionSold) return null;
  return { date: parsePolishDate(text) };
}

function parsePln(text: string): number | null {
  const match = text.match(/(\d[\d\s]*)(?:,(\d{2}))?\s*zł/);
  if (!match) return null;
  const whole = match[1].replace(/\s/g, '');
  const frac = match[2] ?? '00';
  const value = Number(`${whole}.${frac}`);
  return Number.isFinite(value) && value > 0 ? value : null;
}

function parsePolishDate(text: string): string | null {
  const match = text.match(/(\d{1,2})\s+(stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|września|października|pazdziernika|listopada|grudnia)\s+(\d{4})/i);
  if (!match) return null;
  const day = Number(match[1]);
  const month = MONTHS[match[2].toLowerCase()];
  const year = Number(match[3]);
  if (month == null || !day || !year) return null;
  return new Date(Date.UTC(year, month, day)).toISOString();
}

function dedupe(comps: PriceComp[]): PriceComp[] {
  const seen = new Set<string>();
  return comps.filter((comp) => {
    if (seen.has(comp.url)) return false;
    seen.add(comp.url);
    return true;
  });
}
