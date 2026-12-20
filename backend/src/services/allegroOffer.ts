import type { ItemCondition, ItemFolder, ShippingAdvice } from '../types/Item.types.js';
import type { AllegroProductOfferPayload } from '../types/AllegroApi.types.js';
import { detectItemKind, type ItemKind } from './photoGuidance.js';

/** Fallback Allegro category IDs used when matching-categories is unavailable. */
const ALLEGRO_CATEGORY_BY_KIND: Record<ItemKind, string> = {
  bike: '16418',
  clothes: '87826',
  shoes: '5525',
  electronics: '42540',
  furniture: '5',
  book: '7',
  toy: '11818',
  jewelry: '19732',
  appliance: '67456',
  generic: '258832',
};

const CONDITION_LABELS: Record<ItemCondition, string> = {
  nowy: 'Nowy',
  używany_dobry: 'Używany — dobry',
  używany_dostateczny: 'Używany — dostateczny',
  używany_zły: 'Używany — zły',
};

export function shippingAdviceText(advice: ShippingAdvice | null | undefined): string {
  if (advice === 'shipping') return 'Wysyłka';
  if (advice === 'pickup') return 'Odbiór osobisty';
  if (advice === 'either') return 'Wysyłka albo odbiór osobisty';
  return 'Sposób dostawy do uzgodnienia';
}

export function listingTitleOf(item: Pick<ItemFolder, 'listingTitle' | 'name'>): string {
  const title = item.listingTitle?.trim();
  return title || item.name;
}

export function listingDescriptionOf(
  item: Pick<ItemFolder, 'description' | 'condition' | 'shippingChoice' | 'shippingAdvice'>,
): string {
  const parts = [item.description?.trim() ?? ''];
  if (item.condition) parts.push(`Stan: ${CONDITION_LABELS[item.condition]}`);
  parts.push(`Dostawa: ${shippingAdviceText(item.shippingChoice ?? item.shippingAdvice)}`);
  return parts.filter(Boolean).join('\n\n');
}

export function allegroCategoryIdForItem(item: Pick<ItemFolder, 'itemType' | 'name'>): string {
  return ALLEGRO_CATEGORY_BY_KIND[detectItemKind(item.itemType, item.name)];
}

export function formatAllegroAmount(price: number): string {
  return price.toFixed(2);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function descriptionHtml(text: string): string {
  return text
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

export function buildAllegroProductOfferPayload(input: {
  item: Pick<
    ItemFolder,
    | 'id'
    | 'name'
    | 'itemType'
    | 'listingTitle'
    | 'description'
    | 'listingPrice'
    | 'condition'
    | 'shippingChoice'
    | 'shippingAdvice'
  >;
  imageUrls: string[];
  categoryId?: string;
}): AllegroProductOfferPayload {
  const price = input.item.listingPrice;
  if (price == null || !Number.isFinite(price) || price <= 0) {
    throw new Error('Ustaw cenę ogłoszenia przed publikacją na Allegro.');
  }
  if (input.imageUrls.length === 0) {
    throw new Error('Dodaj co najmniej jedno zdjęcie przed publikacją na Allegro.');
  }

  const title = listingTitleOf(input.item).slice(0, 75);
  const description = listingDescriptionOf(input.item);
  const categoryId = input.categoryId ?? allegroCategoryIdForItem(input.item);
  const shipping = shippingAdviceText(input.item.shippingChoice ?? input.item.shippingAdvice);

  return {
    name: title,
    productSet: [
      {
        product: {
          name: title,
          category: { id: categoryId },
          images: input.imageUrls,
        },
        quantity: { value: 1 },
      },
    ],
    sellingMode: {
      format: 'BUY_NOW',
      price: { amount: formatAllegroAmount(price), currency: 'PLN' },
    },
    stock: { available: 1, unit: 'UNIT' },
    publication: { status: 'ACTIVE' },
    description: {
      sections: [{ items: [{ type: 'TEXT', content: descriptionHtml(description) }] }],
    },
    images: input.imageUrls,
    location: {
      city: 'Warszawa',
      countryCode: 'PL',
      postCode: '00-001',
      province: 'MAZOWIECKIE',
    },
    delivery: {
      handlingTime: 'PT24H',
      additionalInfo: shipping,
    },
    external: { id: input.item.id },
    language: 'pl-PL',
  };
}

export function buildAllegroPricePatch(price: number): { sellingMode: { price: { amount: string; currency: 'PLN' } } } {
  return {
    sellingMode: {
      price: { amount: formatAllegroAmount(price), currency: 'PLN' },
    },
  };
}

export function allegroOfferUrl(offerId: string): string {
  return `https://allegro.pl/oferta/${offerId}`;
}

export function allegroErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const data = (err as { response?: { data?: unknown; status?: number } }).response?.data;
    if (data && typeof data === 'object') {
      const errors = (data as { errors?: Array<{ userMessage?: string; message?: string }> }).errors;
      if (Array.isArray(errors) && errors.length > 0) {
        const text = errors.map((entry) => entry.userMessage || entry.message).filter(Boolean).join(' ');
        if (text) return text;
      }
      const message = (data as { error_description?: string; error?: string; message?: string }).error_description
        ?? (data as { message?: string }).message
        ?? (data as { error?: string }).error;
      if (typeof message === 'string' && message.trim()) return message;
    }
  }
  if (err instanceof Error && err.message) return err.message;
  return 'Publikacja na Allegro nie powiodła się.';
}
