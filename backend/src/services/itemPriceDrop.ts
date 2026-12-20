import { computeReducedPrice } from './priceReduction.js';
import { detectItemKind } from './photoGuidance.js';
import type { ItemFolder } from '../types/Item.types.js';

export const ITEM_DROP_PERCENT = 10;
export const ITEM_DROP_INTERVAL_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export type ItemDropResult =
  | { kind: 'dropped'; newPrice: number }
  | { kind: 'at_floor' }
  | { kind: 'invalid' };

export interface FloorDecision {
  note: string;
  suggestedPrice: number | null;
  suggestedAction: string;
  bulky: boolean;
}

/** Date of the next 10% drop: 30 days after the given moment. */
export function nextPriceDropDateFrom(from: Date = new Date()): string {
  return new Date(from.getTime() + ITEM_DROP_INTERVAL_DAYS * DAY_MS).toISOString();
}

/** Keep an existing drop date. When a listing price appears and the date is empty, start the 30-day clock. */
export function ensureNextPriceDropDate(
  listingPrice: number | null,
  existing: string | null | undefined,
  now: Date = new Date(),
): string | null {
  if (listingPrice == null || !Number.isFinite(listingPrice) || listingPrice <= 0) {
    return existing ?? null;
  }
  if (existing) return existing;
  return nextPriceDropDateFrom(now);
}

export function isDropDue(nextPriceDropDate: string | null | undefined, now: Date = new Date()): boolean {
  if (!nextPriceDropDate) return false;
  const date = new Date(nextPriceDropDate);
  return !Number.isNaN(date.getTime()) && date.getTime() <= now.getTime();
}

/** Sold items leave the drop job even if a drop date is still stored. */
export function isDueForScheduledDrop(
  item: Pick<ItemFolder, 'status' | 'listingPrice' | 'nextPriceDropDate'>,
  now: Date = new Date(),
): boolean {
  if (item.status === 'sold') return false;
  if (item.listingPrice == null) return false;
  return isDropDue(item.nextPriceDropDate, now);
}

export function isAtFloor(listingPrice: number | null | undefined, floor: number | null | undefined): boolean {
  if (listingPrice == null || floor == null) return false;
  if (!Number.isFinite(listingPrice) || !Number.isFinite(floor)) return false;
  return listingPrice <= floor;
}

/**
 * One scheduled drop: 10% off, rounded to 10 PLN, never below the floor.
 * Null floor means only the 10 PLN rounding rule applies.
 */
export function applyItemPriceDrop(currentPrice: number, floor: number | null | undefined): ItemDropResult {
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) return { kind: 'invalid' };
  if (isAtFloor(currentPrice, floor ?? null)) return { kind: 'at_floor' };

  const floorPrice = floor != null && Number.isFinite(floor) && floor > 0 ? floor : 0;
  const next = computeReducedPrice(currentPrice, ITEM_DROP_PERCENT, floorPrice);
  if (next == null) return { kind: 'at_floor' };
  if (floor != null && next < floor) return { kind: 'at_floor' };
  return { kind: 'dropped', newPrice: next };
}

function storedText(item: Pick<ItemFolder, 'name' | 'itemType' | 'listingTitle' | 'description' | 'photoQuality'>): string {
  const notes = Object.values(item.photoQuality ?? {}).map((entry) => entry.note).join(' ');
  return `${item.name} ${item.itemType} ${item.listingTitle ?? ''} ${item.description ?? ''} ${notes}`.toLowerCase();
}

export function isBulkyItem(item: Pick<ItemFolder, 'name' | 'itemType' | 'listingTitle' | 'description' | 'photoQuality'>): boolean {
  const text = storedText(item);
  const kind = detectItemKind(item.itemType, item.name);
  const mentionsBulky = /(duż[aąeęy]|duz[aey]|wielk|gabaryt|ciężk|ciezk|narożn|narozn)/.test(text);
  const mentionsSmall = /(mał[aąeęy]|mal[aey]|mini|kompakt)/.test(text);

  if (kind === 'furniture') return !mentionsSmall;
  if (kind === 'appliance') {
    if (/(czajnik|mikrofal|odkurzacz|toster|blender|żelazk|zelazk)/.test(text)) return false;
    if (/(pralka|lodówk|lodowk|zmywark|piekarnik|kuchenk|zamrażark|zamrazark|suszark)/.test(text)) return true;
    return mentionsBulky;
  }
  if (kind === 'bike') {
    return mentionsBulky || /(elektrycz|e-bike|ebike|cargo|tandem)/.test(text);
  }
  return mentionsBulky;
}

/** When the price cannot fall, ask the seller. A lower price is only a suggestion, never applied automatically. */
export function floorDecision(
  item: Pick<ItemFolder, 'name' | 'itemType' | 'listingTitle' | 'description' | 'photoQuality' | 'listingPrice' | 'floor'>,
): FloorDecision {
  const bulky = isBulkyItem(item);
  const current = item.listingPrice;
  const suggestedDrop = current != null ? applyItemPriceDrop(current, 0) : { kind: 'invalid' as const };
  const suggestedPrice = bulky && suggestedDrop.kind === 'dropped' ? suggestedDrop.newPrice : null;

  if (bulky) {
    return {
      bulky: true,
      suggestedPrice,
      suggestedAction: 'pickup_bundle_or_dispose',
      note: suggestedPrice != null
        ? `Cena jest na dolnej granicy. Możesz zaakceptować niższą cenę ${suggestedPrice} PLN, przejść na sam odbiór, sprzedać w zestawie albo wybrać inną formę pozbycia się przedmiotu.`
        : 'Cena jest na dolnej granicy. Rozważ sam odbiór, sprzedaż w zestawie albo inną formę pozbycia się przedmiotu.',
    };
  }

  return {
    bulky: false,
    suggestedPrice: null,
    suggestedAction: 'review_listing',
    note: 'Cena jest na dolnej granicy i nie spadnie niżej bez Twojej decyzji. Przedmiot nie sprzedał się w 30 dni.',
  };
}
