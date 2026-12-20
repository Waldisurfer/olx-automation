import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, unlinkSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import type { ItemFolder, ItemFolderJson } from '../types/Item.types.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const UPLOADS_DIR = join(__dirname, '../../uploads');
const ITEMS_DIR = join(__dirname, '../../data/items');

mkdirSync(ITEMS_DIR, { recursive: true });

function itemDir(itemId: string): string {
  return join(ITEMS_DIR, itemId);
}

function toJson(item: ItemFolder): ItemFolderJson {
  return {
    id: item.id,
    name: item.name,
    itemType: item.itemType,
    condition: item.condition,
    photoIds: item.photoIds,
    listingTitle: item.listingTitle ?? '',
    description: item.description,
    listingPrice: item.listingPrice,
    floor: item.floor,
    nextPriceDropDate: item.nextPriceDropDate,
    status: item.status ?? 'active',
    salePrice: item.salePrice ?? null,
    soldAt: item.soldAt ?? null,
    marketplace: item.marketplace ?? null,
    shippingAdvice: item.shippingAdvice ?? null,
    shippingReason: item.shippingReason ?? null,
    shippingChoice: item.shippingChoice ?? null,
    shippingOverridden: Boolean(item.shippingOverridden),
    needsDecision: Boolean(item.needsDecision),
    decisionNote: item.decisionNote ?? null,
    suggestedPrice: item.suggestedPrice ?? null,
    suggestedAction: item.suggestedAction ?? null,
    priceDropHistory: item.priceDropHistory ?? [],
    priceBasis: item.priceBasis,
    priceWindowDays: item.priceWindowDays,
    priceNote: item.priceNote,
    comps: item.comps ?? [],
    draftNote: item.draftNote,
    researchedAt: item.researchedAt,
    createdAt: item.createdAt,
    recommendedPhotoCount: item.recommendedPhotoCount,
    shotList: item.shotList,
    coveredShots: item.coveredShots,
    missingShots: item.missingShots,
    photoQuality: item.photoQuality,
    olxAdvertId: item.olxAdvertId ?? null,
    olxAdvertUrl: item.olxAdvertUrl ?? null,
    olxPublishStatus: item.olxPublishStatus ?? null,
    olxPublishError: item.olxPublishError ?? null,
    olxPriceUpdateError: item.olxPriceUpdateError ?? null,
    allegroOfferId: item.allegroOfferId ?? null,
    allegroOfferUrl: item.allegroOfferUrl ?? null,
    allegroPublishStatus: item.allegroPublishStatus ?? null,
    allegroPublishError: item.allegroPublishError ?? null,
    allegroPriceUpdateError: item.allegroPriceUpdateError ?? null,
    vintedListingId: item.vintedListingId ?? null,
    vintedListingUrl: item.vintedListingUrl ?? null,
    vintedPublishStatus: item.vintedPublishStatus ?? null,
    vintedPublishError: item.vintedPublishError ?? null,
    vintedPriceUpdateError: item.vintedPriceUpdateError ?? null,
  };
}

export const ItemFolderService = {
  itemsDir(): string {
    return ITEMS_DIR;
  },

  folderPath(itemId: string): string {
    return itemDir(itemId);
  },

  writeItem(item: ItemFolder): void {
    const dir = itemDir(item.id);
    mkdirSync(dir, { recursive: true });

    const keep = new Set(item.photoIds.map((id) => `${id}.jpg`));
    for (const file of readdirSync(dir)) {
      if (file === 'item.json') continue;
      if (!keep.has(file)) unlinkSync(join(dir, file));
    }

    for (const photoId of item.photoIds) {
      const src = join(UPLOADS_DIR, `${photoId}.jpg`);
      const dest = join(dir, `${photoId}.jpg`);
      if (existsSync(src)) copyFileSync(src, dest);
    }

    writeFileSync(join(dir, 'item.json'), `${JSON.stringify(toJson(item), null, 2)}\n`, 'utf-8');
  },

  removeItem(itemId: string): void {
    const dir = itemDir(itemId);
    if (existsSync(dir)) rmSync(dir, { recursive: true, force: true });
  },
};
