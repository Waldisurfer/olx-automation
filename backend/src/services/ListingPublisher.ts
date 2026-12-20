import { olxApi } from './OlxApiClient.js';
import { ImageStorageService } from './ImageStorageService.js';
import { ListingRepository } from '../db/repositories/ListingRepository.js';
import { PriceHistoryRepository } from '../db/repositories/PriceHistoryRepository.js';
import { config } from '../config/AppConfig.js';
import { computeReducedPrice, effectiveFloor } from './priceReduction.js';
import { buildOlxAdvertPayload } from './olxAdvert.js';
import type { Listing } from '../types/Listing.types.js';
import type { OlxAdvertCreateRequest, OlxAdvertResponse } from '../types/OlxApi.types.js';

export const ListingPublisher = {
  async createAdvert(payload: OlxAdvertCreateRequest): Promise<OlxAdvertResponse> {
    const { data } = await olxApi.post<{ data: OlxAdvertResponse }>('/adverts', payload);
    return data.data;
  },

  async updateAdvert(advertId: string, payload: Record<string, unknown>): Promise<void> {
    await olxApi.put(`/adverts/${advertId}`, payload);
  },

  async updateAdvertPrice(advertId: string, newPrice: number, negotiable = true): Promise<void> {
    await this.updateAdvert(advertId, {
      price: { value: newPrice, currency: 'PLN', negotiable },
    });
  },

  async publish(listing: Listing): Promise<Listing> {
    if (listing.categoryId === 0) {
      throw new Error('Category must be set before publishing');
    }

    const images = listing.photos.map((fileId) => ImageStorageService.getPublicUrl(fileId));
    const payload = buildOlxAdvertPayload({
      title: listing.title,
      description: listing.description,
      categoryId: listing.categoryId,
      city: listing.city,
      condition: listing.condition,
      price: listing.price,
      negotiable: listing.negotiable,
      imageUrls: images,
      externalId: String(listing.id),
    });

    const advert = await this.createAdvert(payload);

    await ListingRepository.setOlxData(listing.id, advert.id, advert.url ?? '');
    await PriceHistoryRepository.add(listing.id, listing.price, 'initial');

    return (await ListingRepository.findById(listing.id))!;
  },

  async updatePrice(listing: Listing, newPrice: number, reason: 'manual' | 'auto_reduction'): Promise<void> {
    if (listing.olxAdvertId) {
      await this.updateAdvertPrice(listing.olxAdvertId, newPrice, true);
    }

    await ListingRepository.updatePrice(listing.id, newPrice);
    await PriceHistoryRepository.add(listing.id, newPrice, reason);
  },

  async deactivate(listing: Listing): Promise<void> {
    if (listing.olxAdvertId) {
      await olxApi.delete(`/adverts/${listing.olxAdvertId}`).catch((err: unknown) => {
        console.warn('OLX deactivate failed (advert may already be removed):', err);
      });
    }
    await ListingRepository.setStatus(listing.id, 'paused');
  },

  async markSold(listing: Listing): Promise<void> {
    if (listing.olxAdvertId) {
      await olxApi.delete(`/adverts/${listing.olxAdvertId}`).catch((err: unknown) => {
        console.warn('OLX markSold deactivate failed:', err);
      });
    }
    await ListingRepository.markSold(listing.id);
    await PriceHistoryRepository.add(listing.id, listing.price, 'sold');
  },

  async resume(listing: Listing): Promise<Listing> {
    if (listing.status !== 'paused') {
      throw Object.assign(new Error('Wznowić można tylko wstrzymane ogłoszenie.'), { status: 400 });
    }

    if (listing.olxAdvertId) {
      try {
        await olxApi.put(`/adverts/${listing.olxAdvertId}/activate`, {});
      } catch (err) {
        console.warn('OLX activate failed, republishing:', err);
        if (!listing.categoryId) {
          throw Object.assign(
            new Error('Nie udało się wznowić ogłoszenia na OLX — brak kategorii.'),
            { status: 400 },
          );
        }
        return this.publish(listing);
      }
    }

    await ListingRepository.setStatus(listing.id, 'active');
    if (listing.priceReductionEnabled) {
      const floor = effectiveFloor(listing.minPrice, config.priceReduction.minPricePln);
      const canDrop = computeReducedPrice(listing.price, listing.reductionPercent, floor) != null;
      if (canDrop) {
        await ListingRepository.scheduleNextReduction(listing.id, listing.reductionIntervalDays);
      }
    } else {
      await ListingRepository.clearNextReduction(listing.id);
    }

    return (await ListingRepository.findById(listing.id))!;
  },
};
