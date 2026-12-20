import { config } from '../config/AppConfig.js';
import { ItemFolderRepository } from '../db/repositories/ItemFolderRepository.js';
import type { ItemFolder, MarketplacePublishStatus } from '../types/Item.types.js';
import { allegroApi } from './AllegroApiClient.js';
import { AllegroAuthService } from './AllegroAuthService.js';
import {
  allegroCategoryIdForItem,
  allegroErrorMessage,
  allegroOfferUrl,
  buildAllegroPricePatch,
  buildAllegroProductOfferPayload,
} from './allegroOffer.js';
import { ItemFolderService } from './ItemFolderService.js';
import { ListingPublisher } from './ListingPublisher.js';
import { OlxAuthService } from './OlxAuthService.js';
import { buildOlxAdvertPayloadFromItem, olxErrorMessage } from './olxAdvert.js';
import { MISSING_PUBLIC_PHOTO_URL, isPublicPhotoBaseUrl, publicPhotoUrls } from './publicPhotoUrl.js';

export const OLX_NOT_CONNECTED =
  'OLX nie jest połączone. Brak OLX_CLIENT_ID, OLX_CLIENT_SECRET albo tokenu użytkownika.';
export const ALLEGRO_NOT_CONNECTED =
  'Allegro nie jest połączone. Brak ALLEGRO_CLIENT_ID, ALLEGRO_CLIENT_SECRET albo tokenu użytkownika.';

export interface MarketplaceConnection {
  connected: boolean;
  credentialsConfigured: boolean;
  reason: string | null;
}

export interface MarketplaceConnections {
  olx: MarketplaceConnection;
  allegro: MarketplaceConnection;
}

export interface MarketplacePublishOutcome {
  marketplace: 'olx' | 'allegro';
  status: MarketplacePublishStatus;
  advertId: string | null;
  url: string | null;
  error: string | null;
}

export interface PublishDeps {
  getConnections: () => Promise<MarketplaceConnections>;
  publicBaseUrl: () => string;
  createOlxAdvert: (item: ItemFolder, imageUrls: string[]) => Promise<{ id: string; url: string | null }>;
  updateOlxAdvert: (item: ItemFolder, imageUrls: string[]) => Promise<void>;
  createAllegroOffer: (item: ItemFolder, imageUrls: string[]) => Promise<{ id: string; url: string | null }>;
  updateAllegroOffer: (item: ItemFolder, imageUrls: string[]) => Promise<void>;
  updateOlxPrice: (advertId: string, price: number) => Promise<void>;
  updateAllegroPrice: (offerId: string, price: number) => Promise<void>;
}

function connectionFromStatus(status: {
  connected: boolean;
  credentialsConfigured?: boolean;
  reason?: string;
}, fallbackReason: string): MarketplaceConnection {
  return {
    connected: status.connected,
    credentialsConfigured: Boolean(status.credentialsConfigured),
    reason: status.connected ? null : (status.reason ?? fallbackReason),
  };
}

export async function getMarketplaceConnections(): Promise<MarketplaceConnections> {
  const [olx, allegro] = await Promise.all([
    OlxAuthService.getStatus(),
    AllegroAuthService.getStatus(),
  ]);
  return {
    olx: connectionFromStatus(olx, OLX_NOT_CONNECTED),
    allegro: connectionFromStatus(allegro, ALLEGRO_NOT_CONNECTED),
  };
}

async function resolveAllegroCategoryId(item: ItemFolder): Promise<string> {
  try {
    const { data } = await allegroApi.get<{ matchingCategories?: Array<{ id?: string }> }>(
      '/sale/matching-categories',
      { params: { name: item.itemType || item.listingTitle || item.name } },
    );
    const id = data.matchingCategories?.[0]?.id;
    if (id) return String(id);
  } catch (err) {
    console.warn('[Allegro] matching-categories failed, using fallback category:', err);
  }
  return allegroCategoryIdForItem(item);
}

async function defaultCreateOlxAdvert(item: ItemFolder, imageUrls: string[]): Promise<{ id: string; url: string | null }> {
  const payload = buildOlxAdvertPayloadFromItem(item, imageUrls);
  const advert = await ListingPublisher.createAdvert(payload);
  return { id: String(advert.id), url: advert.url ?? null };
}

async function defaultUpdateOlxAdvert(item: ItemFolder, imageUrls: string[]): Promise<void> {
  if (!item.olxAdvertId) return;
  const payload = buildOlxAdvertPayloadFromItem(item, imageUrls);
  await ListingPublisher.updateAdvert(item.olxAdvertId, payload as unknown as Record<string, unknown>);
}

async function defaultCreateAllegroOffer(item: ItemFolder, imageUrls: string[]): Promise<{ id: string; url: string | null }> {
  const categoryId = await resolveAllegroCategoryId(item);
  const payload = buildAllegroProductOfferPayload({ item, imageUrls, categoryId });
  const { data } = await allegroApi.post<{ id: string }>('/sale/product-offers', payload);
  return { id: String(data.id), url: allegroOfferUrl(String(data.id)) };
}

async function defaultUpdateAllegroOffer(item: ItemFolder, imageUrls: string[]): Promise<void> {
  if (!item.allegroOfferId) return;
  const payload = buildAllegroProductOfferPayload({ item, imageUrls });
  await allegroApi.patch(`/sale/product-offers/${item.allegroOfferId}`, payload);
}

export const defaultPublishDeps: PublishDeps = {
  getConnections: getMarketplaceConnections,
  publicBaseUrl: () => config.publicBaseUrl,
  createOlxAdvert: defaultCreateOlxAdvert,
  updateOlxAdvert: defaultUpdateOlxAdvert,
  createAllegroOffer: defaultCreateAllegroOffer,
  updateAllegroOffer: defaultUpdateAllegroOffer,
  updateOlxPrice: (advertId, price) => ListingPublisher.updateAdvertPrice(advertId, price, false),
  updateAllegroPrice: async (offerId, price) => {
    await allegroApi.patch(`/sale/product-offers/${offerId}`, buildAllegroPricePatch(price));
  },
};

function skipped(marketplace: 'olx' | 'allegro', reason: string): MarketplacePublishOutcome {
  return { marketplace, status: 'not_connected', advertId: null, url: null, error: reason };
}

function failed(
  marketplace: 'olx' | 'allegro',
  error: string,
  advertId: string | null,
  url: string | null,
): MarketplacePublishOutcome {
  return { marketplace, status: 'failed', advertId, url, error };
}

function published(marketplace: 'olx' | 'allegro', advertId: string, url: string | null): MarketplacePublishOutcome {
  return { marketplace, status: 'published', advertId, url, error: null };
}

async function publishOlx(
  item: ItemFolder,
  connections: MarketplaceConnections,
  imageUrls: string[] | null,
  photoError: string | null,
  deps: PublishDeps,
): Promise<MarketplacePublishOutcome> {
  if (!connections.olx.connected) {
    return skipped('olx', connections.olx.reason ?? OLX_NOT_CONNECTED);
  }
  if (photoError || !imageUrls) {
    return failed('olx', photoError ?? MISSING_PUBLIC_PHOTO_URL, item.olxAdvertId, item.olxAdvertUrl);
  }
  try {
    if (item.olxAdvertId) {
      await deps.updateOlxAdvert(item, imageUrls);
      return published('olx', item.olxAdvertId, item.olxAdvertUrl);
    }
    const created = await deps.createOlxAdvert(item, imageUrls);
    return published('olx', created.id, created.url);
  } catch (err) {
    return failed('olx', olxErrorMessage(err), item.olxAdvertId, item.olxAdvertUrl);
  }
}

async function publishAllegro(
  item: ItemFolder,
  connections: MarketplaceConnections,
  imageUrls: string[] | null,
  photoError: string | null,
  deps: PublishDeps,
): Promise<MarketplacePublishOutcome> {
  if (!connections.allegro.connected) {
    return skipped('allegro', connections.allegro.reason ?? ALLEGRO_NOT_CONNECTED);
  }
  if (photoError || !imageUrls) {
    return failed('allegro', photoError ?? MISSING_PUBLIC_PHOTO_URL, item.allegroOfferId, item.allegroOfferUrl);
  }
  try {
    if (item.allegroOfferId) {
      await deps.updateAllegroOffer(item, imageUrls);
      return published('allegro', item.allegroOfferId, item.allegroOfferUrl);
    }
    const created = await deps.createAllegroOffer(item, imageUrls);
    return published('allegro', created.id, created.url);
  } catch (err) {
    return failed('allegro', allegroErrorMessage(err), item.allegroOfferId, item.allegroOfferUrl);
  }
}

function photoUrlsForPublish(item: ItemFolder, baseUrl: string): { imageUrls: string[] | null; photoError: string | null } {
  if (!isPublicPhotoBaseUrl(baseUrl)) {
    return { imageUrls: null, photoError: MISSING_PUBLIC_PHOTO_URL };
  }
  try {
    return { imageUrls: publicPhotoUrls(item.photoIds, baseUrl), photoError: null };
  } catch (err) {
    return { imageUrls: null, photoError: err instanceof Error ? err.message : MISSING_PUBLIC_PHOTO_URL };
  }
}

export async function publishItemToMarketplaces(
  item: ItemFolder,
  deps: PublishDeps = defaultPublishDeps,
): Promise<{ itemPatch: Partial<ItemFolder>; results: MarketplacePublishOutcome[] }> {
  const connections = await deps.getConnections();
  const photos = photoUrlsForPublish(item, deps.publicBaseUrl());
  const [olx, allegro] = await Promise.all([
    publishOlx(item, connections, photos.imageUrls, photos.photoError, deps),
    publishAllegro(item, connections, photos.imageUrls, photos.photoError, deps),
  ]);

  return {
    results: [olx, allegro],
    itemPatch: {
      olxAdvertId: olx.advertId ?? item.olxAdvertId,
      olxAdvertUrl: olx.url ?? item.olxAdvertUrl,
      olxPublishStatus: olx.status,
      olxPublishError: olx.error,
      allegroOfferId: allegro.advertId ?? item.allegroOfferId,
      allegroOfferUrl: allegro.url ?? item.allegroOfferUrl,
      allegroPublishStatus: allegro.status,
      allegroPublishError: allegro.error,
    },
  };
}

export async function persistPublishResults(item: ItemFolder, deps: PublishDeps = defaultPublishDeps): Promise<{
  item: ItemFolder;
  results: MarketplacePublishOutcome[];
}> {
  const { itemPatch, results } = await publishItemToMarketplaces(item, deps);
  const updated = await ItemFolderRepository.update(item.id, itemPatch);
  if (!updated) throw Object.assign(new Error('Item not found'), { status: 404 });
  ItemFolderService.writeItem(updated);
  return { item: updated, results };
}

export async function syncPublishedAdPrices(
  item: ItemFolder,
  newPrice: number,
  deps: PublishDeps = defaultPublishDeps,
): Promise<Partial<ItemFolder>> {
  const patch: Partial<ItemFolder> = {
    olxPriceUpdateError: null,
    allegroPriceUpdateError: null,
  };

  if (item.olxAdvertId) {
    try {
      const connections = await deps.getConnections();
      if (!connections.olx.connected) {
        patch.olxPriceUpdateError = connections.olx.reason ?? OLX_NOT_CONNECTED;
      } else {
        await deps.updateOlxPrice(item.olxAdvertId, newPrice);
      }
    } catch (err) {
      patch.olxPriceUpdateError = olxErrorMessage(err);
    }
  }

  if (item.allegroOfferId) {
    try {
      const connections = await deps.getConnections();
      if (!connections.allegro.connected) {
        patch.allegroPriceUpdateError = connections.allegro.reason ?? ALLEGRO_NOT_CONNECTED;
      } else {
        await deps.updateAllegroPrice(item.allegroOfferId, newPrice);
      }
    } catch (err) {
      patch.allegroPriceUpdateError = allegroErrorMessage(err);
    }
  }

  return patch;
}

export async function persistRemotePriceSync(
  item: ItemFolder,
  newPrice: number,
  deps: PublishDeps = defaultPublishDeps,
): Promise<ItemFolder> {
  if (!item.olxAdvertId && !item.allegroOfferId) return item;
  const patch = await syncPublishedAdPrices(item, newPrice, deps);
  const updated = await ItemFolderRepository.update(item.id, patch);
  if (!updated) return item;
  ItemFolderService.writeItem(updated);
  return updated;
}
