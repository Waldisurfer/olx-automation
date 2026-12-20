import type { ItemCondition, ItemFolder } from '../types/Item.types.js';
import type { OlxAdvertCreateRequest } from '../types/OlxApi.types.js';
import { detectItemKind, type ItemKind } from './photoGuidance.js';
import { listingDescriptionOf, listingTitleOf } from './allegroOffer.js';

const CITY_ID_MAP: Record<string, number> = {
  warszawa: 9, warsaw: 9,
  kraków: 14, krakow: 14,
  wrocław: 21, wroclaw: 21,
  poznań: 20, poznan: 20,
  gdańsk: 11, gdansk: 11,
  gdynia: 12,
  łódź: 15, lodz: 15,
  katowice: 13,
  lublin: 16,
  bydgoszcz: 10,
  białystok: 191, bialystok: 191,
  szczecin: 19,
  rzeszów: 191, rzeszow: 191,
  leszno: 214,
};

const OLX_CATEGORY_BY_KIND: Record<ItemKind, number> = {
  bike: 1800,
  clothes: 1773,
  shoes: 1777,
  electronics: 1471,
  furniture: 1719,
  book: 1744,
  toy: 1750,
  jewelry: 1781,
  appliance: 1721,
  generic: 1,
};

export function olxCityId(city: string | null | undefined): number {
  const cityKey = (city ?? '').toLowerCase().trim();
  return CITY_ID_MAP[cityKey] ?? 9;
}

export function olxCategoryIdForItem(item: Pick<ItemFolder, 'itemType' | 'name'>): number {
  return OLX_CATEGORY_BY_KIND[detectItemKind(item.itemType, item.name)];
}

export function olxConditionAttribute(condition: ItemCondition | string | null | undefined): Array<{ code: string; value: string }> {
  if (condition === 'nowy') return [{ code: 'state', value: 'nowy' }];
  if (condition === 'używany_dobry' || condition === 'używany_dostateczny' || condition === 'używany_zły') {
    return [{ code: 'state', value: condition }];
  }
  return [{ code: 'state', value: 'używany_dobry' }];
}

export function buildOlxAdvertPayload(input: {
  title: string;
  description: string;
  categoryId: number;
  city?: string | null;
  condition?: ItemCondition | string | null;
  price: number;
  negotiable?: boolean;
  imageUrls: string[];
  externalId: string;
}): OlxAdvertCreateRequest {
  return {
    title: input.title,
    description: input.description,
    category_id: input.categoryId,
    advertiser_type: 'private',
    contact: { name: 'Sprzedający' },
    location: { city_id: olxCityId(input.city) },
    attributes: olxConditionAttribute(input.condition),
    price: { value: input.price, currency: 'PLN', negotiable: input.negotiable ?? false },
    images: input.imageUrls.map((url) => ({ url })),
    external_id: input.externalId,
  };
}

export function buildOlxAdvertPayloadFromItem(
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
  >,
  imageUrls: string[],
): OlxAdvertCreateRequest {
  const price = item.listingPrice;
  if (price == null || !Number.isFinite(price) || price <= 0) {
    throw new Error('Ustaw cenę ogłoszenia przed publikacją na OLX.');
  }
  if (imageUrls.length === 0) {
    throw new Error('Dodaj co najmniej jedno zdjęcie przed publikacją na OLX.');
  }
  return buildOlxAdvertPayload({
    title: listingTitleOf(item).slice(0, 70),
    description: listingDescriptionOf(item),
    categoryId: olxCategoryIdForItem(item),
    condition: item.condition,
    price,
    imageUrls,
    externalId: item.id,
  });
}

export function olxErrorMessage(err: unknown): string {
  if (err && typeof err === 'object' && 'response' in err) {
    const data = (err as { response?: { data?: unknown } }).response?.data;
    if (data && typeof data === 'object') {
      const error = (data as { error?: { detail?: string; title?: string } | string; message?: string }).error;
      if (typeof error === 'string' && error.trim()) return error;
      if (error && typeof error === 'object') {
        const text = error.detail || error.title;
        if (text) return text;
      }
      const message = (data as { message?: string }).message;
      if (typeof message === 'string' && message.trim()) return message;
    }
  }
  if (err instanceof Error && err.message) return err.message;
  return 'Publikacja na OLX nie powiodła się.';
}
