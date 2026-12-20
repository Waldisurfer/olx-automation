import { existsSync } from 'fs';
import { join } from 'path';
import type { ItemCondition, ItemFolder, ShippingAdvice } from '../types/Item.types.js';
import { listingDescriptionOf, listingTitleOf } from './allegroOffer.js';
import { detectItemKind, type ItemKind } from './photoGuidance.js';

export const VINTED_BASE_URL = 'https://www.vinted.pl';
export const VINTED_NEW_LISTING_PATH = '/items/new';
export const VINTED_MAX_PHOTOS = 20;
export const VINTED_TITLE_MAX = 100;

export const VINTED_NEEDS_LOGIN =
  'Vinted wymaga logowania. Zaloguj się samodzielnie na Vinted i zapisz sesję. Aplikacja nie wpisuje hasła i nie omija captcha, 2FA ani ściany logowania.';

export type VintedParcelSize = 'small' | 'medium' | 'large';

export interface VintedFormFields {
  title: string;
  description: string;
  price: number;
  priceText: string;
  photoPaths: string[];
  shippingChoice: ShippingAdvice | null;
  parcelSize: VintedParcelSize;
  parcelLabels: string[];
  conditionLabels: string[];
  categoryHints: string[];
  brandFallback: string;
  wantsPickup: boolean;
  wantsShipping: boolean;
}

const PARCEL_LABELS: Record<VintedParcelSize, string[]> = {
  small: ['Mała', 'Mały', 'Small'],
  medium: ['Średnia', 'Średni', 'Medium'],
  large: ['Duża', 'Duży', 'Large'],
};

const CONDITION_LABELS: Record<ItemCondition, string[]> = {
  nowy: ['Nowy z metką', 'Nowy bez metki', 'Nowy'],
  używany_dobry: ['Bardzo dobry', 'Dobry'],
  używany_dostateczny: ['Dobry', 'Zadowalający'],
  używany_zły: ['Zadowalający'],
};

const CATEGORY_HINTS: Record<ItemKind, string[]> = {
  bike: ['Rowery', 'Sport', 'Hobby i kolekcje'],
  clothes: ['Ubrania', 'Odzież', 'Kobiety', 'Mężczyźni'],
  shoes: ['Buty', 'Obuwie'],
  electronics: ['Elektronika'],
  furniture: ['Meble', 'Dom'],
  book: ['Książki', 'Rozrywka'],
  toy: ['Zabawki', 'Dzieci'],
  jewelry: ['Biżuteria', 'Akcesoria'],
  appliance: ['AGD', 'Dom'],
  generic: ['Dom', 'Hobby i kolekcje'],
};

const PARCEL_BY_KIND: Record<ItemKind, VintedParcelSize> = {
  bike: 'large',
  clothes: 'small',
  shoes: 'medium',
  electronics: 'medium',
  furniture: 'large',
  book: 'small',
  toy: 'medium',
  jewelry: 'small',
  appliance: 'large',
  generic: 'medium',
};

export function vintedNewListingUrl(baseUrl = VINTED_BASE_URL): string {
  return `${baseUrl.replace(/\/$/, '')}${VINTED_NEW_LISTING_PATH}`;
}

export function vintedListingUrl(listingId: string, baseUrl = VINTED_BASE_URL): string {
  return `${baseUrl.replace(/\/$/, '')}/items/${listingId}`;
}

export function vintedEditListingUrl(listingId: string, baseUrl = VINTED_BASE_URL): string {
  return `${baseUrl.replace(/\/$/, '')}/items/${listingId}/edit`;
}

export function formatVintedPrice(price: number): string {
  if (!Number.isFinite(price)) return '';
  return Number.isInteger(price) ? String(price) : price.toFixed(2).replace('.', ',');
}

export function parseVintedListingRef(
  value: string | null | undefined,
  baseUrl = VINTED_BASE_URL,
): { id: string; url: string } | null {
  if (!value || !value.trim()) return null;
  const text = value.trim();
  const fromUrl = text.match(/\/items\/(\d+)(?:[-/?#]|$)/i);
  if (fromUrl?.[1]) {
    return { id: fromUrl[1], url: vintedListingUrl(fromUrl[1], baseUrl) };
  }
  if (/^\d+$/.test(text)) {
    return { id: text, url: vintedListingUrl(text, baseUrl) };
  }
  return null;
}

export function isVintedLoginUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url, VINTED_BASE_URL);
    const path = parsed.pathname.toLowerCase();
    return (
      path.includes('/member/login')
      || path.includes('/member/signup')
      || path.includes('/member/register')
      || path.includes('/member/general/login')
      || path === '/login'
      || path.startsWith('/login/')
    );
  } catch {
    return /login|signup|register/i.test(url);
  }
}

export function isVintedLoginWall(input: { url?: string | null; bodyText?: string | null }): boolean {
  if (isVintedLoginUrl(input.url)) return true;
  const text = (input.bodyText ?? '').toLowerCase();
  if (!text) return false;
  const asksLogin = /(zaloguj się|zaloguj sie|log in|sign in|utwórz konto|create an account)/.test(text);
  const looksLikeForm = /(tytuł|tytul|title|dodaj zdjęcia|upload photos|cena|price)/.test(text);
  return asksLogin && !looksLikeForm;
}

export function vintedConditionLabels(condition: ItemCondition | null | undefined): string[] {
  if (condition && CONDITION_LABELS[condition]) return CONDITION_LABELS[condition];
  return CONDITION_LABELS.używany_dobry;
}

export function vintedParcelSizeForItem(item: Pick<ItemFolder, 'itemType' | 'name'>): VintedParcelSize {
  return PARCEL_BY_KIND[detectItemKind(item.itemType, item.name)];
}

export function vintedCategoryHints(item: Pick<ItemFolder, 'itemType' | 'name'>): string[] {
  return CATEGORY_HINTS[detectItemKind(item.itemType, item.name)];
}

export function localPhotoPaths(
  photoIds: string[],
  uploadsDir: string,
  itemFolderDir?: string | null,
): string[] {
  const paths: string[] = [];
  for (const photoId of photoIds.slice(0, VINTED_MAX_PHOTOS)) {
    const uploadPath = join(uploadsDir, `${photoId}.jpg`);
    if (existsSync(uploadPath)) {
      paths.push(uploadPath);
      continue;
    }
    if (itemFolderDir) {
      const folderPath = join(itemFolderDir, `${photoId}.jpg`);
      if (existsSync(folderPath)) paths.push(folderPath);
    }
  }
  return paths;
}

export function mapItemToVintedForm(
  item: Pick<
    ItemFolder,
    | 'name'
    | 'itemType'
    | 'listingTitle'
    | 'description'
    | 'listingPrice'
    | 'condition'
    | 'shippingChoice'
    | 'shippingAdvice'
  >,
  photoPaths: string[],
): VintedFormFields {
  const price = item.listingPrice;
  if (price == null || !Number.isFinite(price) || price <= 0) {
    throw new Error('Ustaw cenę ogłoszenia przed publikacją na Vinted.');
  }
  if (photoPaths.length === 0) {
    throw new Error('Dodaj co najmniej jedno zdjęcie przed publikacją na Vinted.');
  }

  const shippingChoice = item.shippingChoice ?? item.shippingAdvice ?? null;
  const parcelSize = vintedParcelSizeForItem(item);
  const title = listingTitleOf(item).slice(0, VINTED_TITLE_MAX);

  return {
    title,
    description: listingDescriptionOf(item),
    price,
    priceText: formatVintedPrice(price),
    photoPaths: photoPaths.slice(0, VINTED_MAX_PHOTOS),
    shippingChoice,
    parcelSize,
    parcelLabels: PARCEL_LABELS[parcelSize],
    conditionLabels: vintedConditionLabels(item.condition),
    categoryHints: vintedCategoryHints(item),
    brandFallback: 'Bez marki',
    wantsPickup: shippingChoice === 'pickup' || shippingChoice === 'either',
    wantsShipping: shippingChoice !== 'pickup',
  };
}

export function vintedErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  if (typeof err === 'string' && err.trim()) return err;
  return 'Publikacja na Vinted nie powiodła się.';
}
