import { detectItemKind } from './photoGuidance.js';
import type { ItemFolder, ShippingAdvice } from '../types/Item.types.js';

export interface ShippingRecommendation {
  advice: ShippingAdvice;
  reason: string;
}

const SMALL_SHIPPING_PLN = 20;
const MEDIUM_SHIPPING_PLN = 40;
const BULKY_SHIPPING_PLN = 180;
const SHIPPING_EATS_PRICE = 0.25;

function storedText(item: Pick<ItemFolder, 'name' | 'itemType' | 'listingTitle' | 'description' | 'photoQuality'>): string {
  const notes = Object.values(item.photoQuality ?? {}).map((entry) => entry.note).join(' ');
  return `${item.name} ${item.itemType} ${item.listingTitle ?? ''} ${item.description ?? ''} ${notes}`.toLowerCase();
}

function mentionsSmall(text: string): boolean {
  return /(mał[aąeęy]|mal[aey]|mini|kieszonk|kompakt)/.test(text);
}

function mentionsBulky(text: string): boolean {
  return /(duż[aąeęy]|duz[aey]|wielk|gabaryt|ciężk|ciezk|narożn|narozn)/.test(text);
}

type SizeClass = 'small' | 'medium' | 'bulky';

/** Size comes only from item type and already stored name, draft, or photo notes. No invented dimensions. */
export function sizeClassFor(
  item: Pick<ItemFolder, 'name' | 'itemType' | 'listingTitle' | 'description' | 'photoQuality'>,
): SizeClass {
  const text = storedText(item);
  const kind = detectItemKind(item.itemType, item.name);

  if (kind === 'furniture') return mentionsSmall(text) ? 'medium' : 'bulky';
  if (kind === 'appliance') {
    if (/(czajnik|mikrofal|odkurzacz|toster|blender|żelazk|zelazk)/.test(text) || mentionsSmall(text)) return 'small';
    if (/(pralka|lodówk|lodowk|zmywark|piekarnik|kuchenk|zamrażark|zamrazark|suszark)/.test(text) || mentionsBulky(text)) {
      return 'bulky';
    }
    return 'medium';
  }
  if (kind === 'bike') {
    if (mentionsBulky(text) || /(elektrycz|e-bike|ebike|cargo|tandem)/.test(text)) return 'bulky';
    return 'medium';
  }
  if (kind === 'clothes' || kind === 'shoes' || kind === 'book' || kind === 'toy' || kind === 'jewelry' || kind === 'electronics') {
    return mentionsBulky(text) ? 'medium' : 'small';
  }
  if (mentionsBulky(text)) return 'bulky';
  if (mentionsSmall(text)) return 'small';
  return 'medium';
}

function shippingCostFor(size: SizeClass): number {
  if (size === 'small') return SMALL_SHIPPING_PLN;
  if (size === 'bulky') return BULKY_SHIPPING_PLN;
  return MEDIUM_SHIPPING_PLN;
}

function shippingEatsPrice(price: number | null, size: SizeClass): boolean {
  if (price == null || !Number.isFinite(price) || price <= 0) return size === 'bulky';
  return shippingCostFor(size) / price >= SHIPPING_EATS_PRICE;
}

export function recommendShipping(
  item: Pick<ItemFolder, 'name' | 'itemType' | 'listingTitle' | 'description' | 'photoQuality' | 'listingPrice'>,
): ShippingRecommendation {
  const size = sizeClassFor(item);
  const price = item.listingPrice;

  if (size === 'small') {
    if (price != null && price <= 80) {
      return {
        advice: 'shipping',
        reason: 'Mały i tani przedmiot — wysyłka jest tania, a odbiór osobisty zwykle się nie opłaca.',
      };
    }
    return {
      advice: 'shipping',
      reason: 'Przedmiot jest mały, więc można go łatwo wysłać.',
    };
  }

  if (size === 'bulky' && shippingEatsPrice(price, size)) {
    return {
      advice: 'pickup',
      reason: 'To gabarytowy przedmiot, a wysyłka zjadłaby dużą część ceny. Lepiej odbiór osobisty.',
    };
  }

  if (size === 'bulky') {
    return {
      advice: 'either',
      reason: 'Przedmiot jest gabarytowy, ale cena pozwala na wysyłkę albo odbiór osobisty.',
    };
  }

  if (price != null && price <= 50) {
    return {
      advice: 'shipping',
      reason: 'Cena jest niska, a przedmiot nie wygląda na gabaryt — wysyłka będzie prostsza.',
    };
  }

  return {
    advice: 'either',
    reason: 'Można wysłać albo umówić odbiór osobisty — obie opcje mają sens przy tych danych.',
  };
}

export function effectiveShippingChoice(
  item: Pick<ItemFolder, 'shippingAdvice' | 'shippingChoice' | 'shippingOverridden'>,
): ShippingAdvice | null {
  if (item.shippingOverridden && item.shippingChoice) return item.shippingChoice;
  return item.shippingAdvice;
}
