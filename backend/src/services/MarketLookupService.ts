import type { ItemFolder, PriceComp } from '../types/Item.types.js';
import { AllegroSearchService } from './AllegroSearchService.js';
import { OlxSearchService } from './OlxSearchService.js';
import { applyPriceWindow, type PriceWindowResult } from './priceWindow.js';

export interface MarketLookupResult extends PriceWindowResult {
  query: string;
  searchErrors: string[];
}

export function searchQueryFor(item: Pick<ItemFolder, 'name' | 'itemType'>): string {
  const name = item.name.trim();
  const itemType = item.itemType.trim();
  if (name && itemType && !name.toLowerCase().includes(itemType.toLowerCase()) && name !== 'Nowy przedmiot') {
    return `${name} ${itemType}`.trim();
  }
  return name || itemType;
}

export function isComparable(title: string, query: string): boolean {
  const tokens = tokenize(query);
  if (tokens.length === 0) return true;
  const hay = title.toLowerCase();
  const hits = tokens.filter((token) => hay.includes(token)).length;
  if (tokens.length === 1) return hits === 1;
  return hits >= Math.min(2, tokens.length) || hits / tokens.length >= 0.5;
}

function tokenize(query: string): string[] {
  return query
    .toLowerCase()
    .split(/[^a-ząćęłńóśźż0-9]+/i)
    .map((token) => token.trim())
    .filter((token) => token.length >= 3 && !STOP.has(token));
}

const STOP = new Set(['dla', 'oraz', 'the', 'and', 'nowy', 'uzywany', 'używany', 'stan']);

function matchesItemKind(title: string, query: string): boolean {
  const hay = title.toLowerCase();
  const q = query.toLowerCase();
  const electric = /(elektrycz|e-bike|ebike)/;
  if (!electric.test(q) && electric.test(hay)) return false;
  return true;
}

function trimOutliers(comps: PriceComp[]): PriceComp[] {
  if (comps.length < 5) return comps;
  const sorted = [...comps].sort((a, b) => a.price - b.price);
  const trimCount = Math.floor(sorted.length * 0.1);
  return trimCount > 0 ? sorted.slice(trimCount, sorted.length - trimCount) : sorted;
}

export const MarketLookupService = {
  async lookup(item: Pick<ItemFolder, 'name' | 'itemType'>): Promise<MarketLookupResult> {
    const query = searchQueryFor(item);
    if (!query) {
      return {
        query,
        listingPrice: null,
        floor: null,
        basis: null,
        windowDays: null,
        usedComps: [],
        note: 'Brak nazwy przedmiotu do wyszukania ofert.',
        searchErrors: ['Brak nazwy przedmiotu do wyszukania ofert.'],
      };
    }

    const [olx, allegro] = await Promise.all([
      OlxSearchService.findMarketComps(query),
      AllegroSearchService.findEndedSales(query),
    ]);

    const searchErrors = [olx.error, allegro.error].filter((error): error is string => Boolean(error));
    const raw = [...allegro.comps, ...olx.comps].filter((comp) => matchesItemKind(comp.title, query));
    const comparable = raw.filter((comp) => isComparable(comp.title, query));
    const collected = trimOutliers(comparable.length > 0 ? comparable : raw);

    if (collected.length === 0) {
      const reason = searchErrors.length > 0
        ? searchErrors.join(' ')
        : `Nie znaleziono porównywalnych ofert dla „${query}”.`;
      return {
        query,
        listingPrice: null,
        floor: null,
        basis: null,
        windowDays: null,
        usedComps: [],
        note: reason,
        searchErrors,
      };
    }

    const priced = applyPriceWindow(collected);
    let note = priced.note;
    if (priced.basis === 'asking') {
      const salesNote = allegro.error
        ? ` ${allegro.error} OLX nie pokazuje publicznie zakończonych sprzedaży.`
        : ' Nie znaleziono potwierdzonych sprzedaży w ostatnich 90 dniach.';
      note = `${priced.note ?? ''}${salesNote}`.trim();
    }

    return { query, ...priced, note, searchErrors };
  },
};

