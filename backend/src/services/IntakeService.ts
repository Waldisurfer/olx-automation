import { v4 as uuidv4 } from 'uuid';
import { config } from '../config/AppConfig.js';
import { IntakeBatchRepository } from '../db/repositories/IntakeBatchRepository.js';
import { ItemFolderRepository } from '../db/repositories/ItemFolderRepository.js';
import type { Owner } from '../db/repositories/ListingRepository.js';
import { ownsListing } from '../db/ownership.js';
import type {
  GroupingResult,
  IntakeBatch,
  ItemFolder,
  NormalizedGroup,
  PhotoQuality,
} from '../types/Item.types.js';
import { ClaudeVisionService } from './ClaudeVisionService.js';
import { ImageStorageService } from './ImageStorageService.js';
import { ItemFolderService } from './ItemFolderService.js';
import { MarketLookupService } from './MarketLookupService.js';
import { persistSellingFields } from './itemSelling.js';
import { persistPublishResults, persistRemotePriceSync } from './marketplacePublish.js';
import { recommendShipping } from './shippingAdvice.js';
import { ensureNextPriceDropDate, nextPriceDropDateFrom } from './itemPriceDrop.js';
import type { SaleMarketplace, ShippingAdvice } from '../types/Item.types.js';
import { SaleRepository } from '../db/repositories/SaleRepository.js';
import {
  confirmedSalesTotal,
  parseConfirmedSalePrice,
  parseSaleMarketplace,
  saleTitle,
} from './itemSales.js';
import {
  CLAUDE_FAILED_ERROR,
  CLAUDE_MISSING_KEY_ERROR,
  fallbackUngrouped,
  groupingStatus,
  mergeChunkGroups,
  normalizeClaudeGroups,
  uniqueIds,
} from './itemGrouping.js';
import { claudeKeyConfigured, isAuctionReady } from './fastAuction.js';
import { mergeCoveredShots, missingShots, shotListForItem } from './photoGuidance.js';

const CHUNK_SIZE = 8;

function httpError(status: number, message: string): Error {
  return Object.assign(new Error(message), { status });
}

function requireOwner(owner: Owner): Owner {
  if (!owner.userId && !owner.sessionId) throw httpError(401, 'Zaloguj się albo kontynuuj jako gość.');
  return owner;
}

function assertOwned(record: { userId?: number; sessionId?: string } | null, owner: Owner, label: string): void {
  if (!record || !ownsListing(record, owner)) throw httpError(404, `${label} not found`);
}

function guidanceFor(group: Pick<NormalizedGroup, 'itemType' | 'name' | 'coveredShots' | 'photoIds' | 'photoQuality'>) {
  const shot = shotListForItem(group.itemType, group.name);
  const covered = group.coveredShots;
  return {
    recommendedPhotoCount: shot.recommendedPhotoCount,
    shotList: shot.shots,
    coveredShots: covered,
    missingShots: covered.length > 0 ? missingShots(shot.shots, covered) : shot.shots,
    photoQuality: group.photoQuality,
  };
}

async function persistItem(group: NormalizedGroup, owner: Owner, source: ItemFolder['groupingSource']): Promise<ItemFolder> {
  const guidance = guidanceFor(group);
  const shipping = recommendShipping({
    name: group.name,
    itemType: group.itemType,
    listingTitle: '',
    description: '',
    photoQuality: guidance.photoQuality,
    listingPrice: null,
  });
  const created = await ItemFolderRepository.create({
    id: uuidv4(),
    name: group.name,
    itemType: group.itemType,
    condition: group.condition,
    description: '',
    listingTitle: '',
    listingPrice: null,
    floor: null,
    nextPriceDropDate: null,
    status: 'active',
    salePrice: null,
    soldAt: null,
    marketplace: null,
    shippingAdvice: shipping.advice,
    shippingReason: shipping.reason,
    shippingChoice: shipping.advice,
    shippingOverridden: false,
    needsDecision: false,
    decisionNote: null,
    suggestedPrice: null,
    suggestedAction: null,
    priceDropHistory: [],
    priceBasis: null,
    priceWindowDays: null,
    priceNote: null,
    comps: [],
    draftNote: null,
    researchedAt: null,
    photoIds: group.photoIds,
    recommendedPhotoCount: guidance.recommendedPhotoCount,
    shotList: guidance.shotList,
    coveredShots: guidance.coveredShots,
    missingShots: guidance.missingShots,
    photoQuality: guidance.photoQuality,
    groupingSource: source,
    olxAdvertId: null,
    olxAdvertUrl: null,
    olxPublishStatus: null,
    olxPublishError: null,
    olxPriceUpdateError: null,
    allegroOfferId: null,
    allegroOfferUrl: null,
    allegroPublishStatus: null,
    allegroPublishError: null,
    allegroPriceUpdateError: null,
    vintedListingId: null,
    vintedListingUrl: null,
    vintedPublishStatus: null,
    vintedPublishError: null,
    vintedPriceUpdateError: null,
  }, owner);
  ItemFolderService.writeItem(created);
  return created;
}

async function refreshItem(item: ItemFolder): Promise<ItemFolder> {
  const shot = shotListForItem(item.itemType, item.name);
  let coveredShots = item.coveredShots;
  let photoQuality = { ...item.photoQuality };

  if (config.anthropic.apiKey && item.photoIds.length > 0) {
    try {
      const assessed = await ClaudeVisionService.assessItemPhotos(item.photoIds.slice(0, CHUNK_SIZE));
      coveredShots = mergeCoveredShots(coveredShots, assessed.coveredShots);
      for (const note of assessed.photos) {
        if (!note.photoId) continue;
        const issues = note.qualityIssues ?? [];
        const text = (note.qualityNote ?? '').trim();
        if (issues.length || text) {
          photoQuality[note.photoId] = { issues, note: text || photoQuality[note.photoId]?.note || '' };
        }
        if (note.coveredShots?.length) coveredShots = mergeCoveredShots(coveredShots, note.coveredShots);
      }
    } catch (err) {
      console.warn('[Intake] Photo assessment failed:', err);
    }
  }

  const updated = await ItemFolderRepository.update(item.id, {
    recommendedPhotoCount: shot.recommendedPhotoCount,
    shotList: shot.shots,
    coveredShots,
    missingShots: coveredShots.length > 0 ? missingShots(shot.shots, coveredShots) : shot.shots,
    photoQuality,
  });
  if (!updated) throw httpError(404, 'Item not found');
  ItemFolderService.writeItem(updated);
  return persistSellingFields(updated);
}

async function groupWithClaude(fileIds: string[]): Promise<GroupingResult> {
  const chunkGroups: NormalizedGroup[][] = [];
  const photoQuality: Record<string, PhotoQuality> = {};

  for (let i = 0; i < fileIds.length; i += CHUNK_SIZE) {
    const chunk = fileIds.slice(i, i + CHUNK_SIZE);
    const raw = await ClaudeVisionService.groupIntakePhotos(chunk);
    const normalized = normalizeClaudeGroups(chunk, raw.groups);
    chunkGroups.push(normalized.groups);
    Object.assign(photoQuality, normalized.photoQuality);
  }

  const groups = mergeChunkGroups(chunkGroups);
  const claimed = new Set(groups.flatMap((g) => g.photoIds));
  return {
    groups,
    ungroupedPhotoIds: fileIds.filter((id) => !claimed.has(id)),
    photoQuality,
    usedClaude: true,
    error: null,
  };
}

export const IntakeService = {
  async process(fileIds: string[], ownerInput: Owner): Promise<{ batch: IntakeBatch; items: ItemFolder[] }> {
    const owner = requireOwner(ownerInput);
    const ids = uniqueIds(fileIds).filter((id) => ImageStorageService.exists(id));
    if (ids.length === 0) throw httpError(400, 'Brak zdjęć do pogrupowania.');
    if (ids.length > 60) throw httpError(400, 'Maksymalnie 60 zdjęć w jednej partii.');

    let grouping: GroupingResult;
    if (!config.anthropic.apiKey) {
      grouping = fallbackUngrouped(ids, CLAUDE_MISSING_KEY_ERROR);
    } else {
      try {
        grouping = await groupWithClaude(ids);
        if (grouping.groups.length === 0) {
          grouping = { ...fallbackUngrouped(ids, CLAUDE_FAILED_ERROR), photoQuality: grouping.photoQuality };
        }
      } catch (err) {
        console.warn('[Intake] Claude grouping failed:', err);
        grouping = fallbackUngrouped(ids, CLAUDE_FAILED_ERROR);
      }
    }

    const items: ItemFolder[] = [];
    for (const group of grouping.groups) {
      items.push(await persistItem(group, owner, 'claude'));
    }

    const batch = await IntakeBatchRepository.create({
      id: uuidv4(),
      photoIds: ids,
      ungroupedPhotoIds: grouping.ungroupedPhotoIds,
      photoQuality: grouping.photoQuality,
      groupingStatus: groupingStatus(items.length, grouping.ungroupedPhotoIds.length),
      groupingError: grouping.error,
    }, owner);

    return { batch, items };
  },

  async fastPrepare(fileIds: string[], ownerInput: Owner): Promise<{
    batch: IntakeBatch;
    items: ItemFolder[];
    ungroupedPhotoIds: string[];
  }> {
    if (!claudeKeyConfigured(config.anthropic.apiKey)) {
      throw httpError(400, 'Szybkie wystawianie wymaga klucza Claude. Dodaj go w Ustawieniach.');
    }

    const grouped = await this.process(fileIds, ownerInput);
    if (grouped.items.length === 0) {
      throw httpError(400, grouped.batch.groupingError || 'Nie udało się rozdzielić zdjęć na przedmioty.');
    }

    const items: ItemFolder[] = [];
    for (const item of grouped.items) {
      items.push(await this.researchItem(item.id, ownerInput));
    }

    return {
      batch: grouped.batch,
      items,
      ungroupedPhotoIds: grouped.batch.ungroupedPhotoIds,
    };
  },

  async publishReady(itemIds: string[], ownerInput: Owner): Promise<ItemFolder[]> {
    const owner = requireOwner(ownerInput);
    const ids = uniqueIds(itemIds);
    if (ids.length === 0) throw httpError(400, 'Brak gotowych aukcji do wystawienia.');

    const published: ItemFolder[] = [];
    for (const id of ids) {
      const item = await this.getItem(id, owner);
      if (!isAuctionReady(item)) {
        throw httpError(400, `Aukcja „${item.name}” nie jest jeszcze gotowa.`);
      }
      published.push(await this.publishItem(id, owner));
    }
    return published;
  },

  async listItems(ownerInput: Owner): Promise<ItemFolder[]> {
    const items = await ItemFolderRepository.findAll(requireOwner(ownerInput));
    return Promise.all(items.map((item) => persistSellingFields(item)));
  },

  async getItem(id: string, ownerInput: Owner): Promise<ItemFolder> {
    const owner = requireOwner(ownerInput);
    const item = await ItemFolderRepository.findById(id);
    assertOwned(item, owner, 'Item');
    return persistSellingFields(item!);
  },

  async latestBatch(ownerInput: Owner): Promise<IntakeBatch | null> {
    return IntakeBatchRepository.findLatest(requireOwner(ownerInput));
  },

  async ungroupedPhotos(ownerInput: Owner): Promise<{ photoIds: string[]; photoQuality: Record<string, PhotoQuality>; batches: IntakeBatch[] }> {
    const owner = requireOwner(ownerInput);
    const batches = await IntakeBatchRepository.findAll(owner);
    const photoIds = uniqueIds(batches.flatMap((b) => b.ungroupedPhotoIds));
    const photoQuality: Record<string, PhotoQuality> = {};
    for (const batch of batches) Object.assign(photoQuality, batch.photoQuality);
    return { photoIds, photoQuality, batches };
  },

  async researchItem(id: string, ownerInput: Owner): Promise<ItemFolder> {
    const item = await this.getItem(id, ownerInput);
    const lookup = await MarketLookupService.lookup(item);

    let listingTitle = item.listingTitle;
    let description = item.description;
    let draftNote: string | null = item.draftNote;

    if (!config.anthropic.apiKey) {
      listingTitle = '';
      description = '';
      draftNote = 'Szkic wymaga klucza ANTHROPIC_API_KEY.';
    } else {
      try {
        const draft = await ClaudeVisionService.draftItemListing(item);
        listingTitle = draft.title;
        description = draft.description;
        draftNote = null;
      } catch (err) {
        console.warn('[Intake] Draft generation failed:', err);
        listingTitle = item.listingTitle;
        description = item.description;
        draftNote = 'Nie udało się napisać szkicu. Spróbuj ponownie.';
      }
    }

    const updated = await ItemFolderRepository.update(id, {
      listingPrice: lookup.listingPrice,
      floor: lookup.floor,
      nextPriceDropDate: ensureNextPriceDropDate(lookup.listingPrice, item.nextPriceDropDate),
      priceBasis: lookup.basis,
      priceWindowDays: lookup.windowDays,
      priceNote: lookup.note,
      comps: lookup.usedComps,
      listingTitle,
      description,
      draftNote,
      researchedAt: new Date().toISOString(),
    });
    if (!updated) throw httpError(404, 'Item not found');
    ItemFolderService.writeItem(updated);
    return persistSellingFields(updated);
  },

  async updateItem(id: string, ownerInput: Owner, patch: {
    name?: string;
    itemType?: string;
    condition?: ItemFolder['condition'];
    listingTitle?: string;
    description?: string;
    listingPrice?: number | null;
    shippingChoice?: ShippingAdvice | null;
    shippingOverridden?: boolean;
    status?: ItemFolder['status'];
    acceptSuggestedPrice?: boolean;
    acceptPickupOnly?: boolean;
  }): Promise<ItemFolder> {
    const item = await this.getItem(id, ownerInput);
    const name = patch.name?.trim() || item.name;
    const itemType = patch.itemType?.trim() || item.itemType || name;
    const shot = shotListForItem(itemType, name);
    let listingPrice = patch.listingPrice === undefined ? item.listingPrice : patch.listingPrice;
    let nextPriceDropDate = item.status === 'sold'
      ? item.nextPriceDropDate
      : ensureNextPriceDropDate(listingPrice, item.nextPriceDropDate);
    let needsDecision = item.needsDecision;
    let decisionNote = item.decisionNote;
    let suggestedPrice = item.suggestedPrice;
    let suggestedAction = item.suggestedAction;
    let priceDropHistory = item.priceDropHistory ?? [];
    let shippingChoice = item.shippingChoice;
    let shippingOverridden = item.shippingOverridden;
    const status = patch.status ?? item.status;

    if (patch.shippingOverridden === false) {
      shippingOverridden = false;
    } else if (patch.shippingChoice) {
      shippingChoice = patch.shippingChoice;
      shippingOverridden = true;
    }

    if (patch.acceptPickupOnly) {
      shippingChoice = 'pickup';
      shippingOverridden = true;
      needsDecision = false;
      decisionNote = null;
      suggestedPrice = null;
      suggestedAction = null;
    }

    if (patch.acceptSuggestedPrice) {
      if (item.suggestedPrice == null) throw httpError(400, 'Brak sugerowanej ceny do zaakceptowania.');
      if (listingPrice != null) {
        priceDropHistory = [...priceDropHistory, {
          oldPrice: listingPrice,
          newPrice: item.suggestedPrice,
          droppedAt: new Date().toISOString(),
          reason: 'accepted_suggestion',
        }];
      }
      listingPrice = item.suggestedPrice;
      nextPriceDropDate = nextPriceDropDateFrom();
      needsDecision = false;
      decisionNote = null;
      suggestedPrice = null;
      suggestedAction = null;
    }

    if (patch.status === 'sold' && item.status !== 'sold') {
      throw httpError(400, 'Aby oznaczyć przedmiot jako sprzedany, potwierdź cenę sprzedaży.');
    }

    if (status === 'sold') {
      needsDecision = false;
    }

    const updated = await ItemFolderRepository.update(id, {
      name,
      itemType,
      condition: patch.condition === undefined ? item.condition : patch.condition,
      listingTitle: patch.listingTitle === undefined ? item.listingTitle : patch.listingTitle.trim(),
      description: patch.description === undefined ? item.description : patch.description,
      listingPrice,
      nextPriceDropDate,
      status,
      shippingChoice,
      shippingOverridden,
      needsDecision,
      decisionNote,
      suggestedPrice,
      suggestedAction,
      priceDropHistory,
      recommendedPhotoCount: shot.recommendedPhotoCount,
      shotList: shot.shots,
      missingShots: item.coveredShots.length > 0 ? missingShots(shot.shots, item.coveredShots) : shot.shots,
    });
    if (!updated) throw httpError(404, 'Item not found');
    ItemFolderService.writeItem(updated);
    const saved = await persistSellingFields(updated);
    if (listingPrice != null && listingPrice !== item.listingPrice) {
      return persistRemotePriceSync(saved, listingPrice);
    }
    return saved;
  },

  async publishItem(id: string, ownerInput: Owner): Promise<ItemFolder> {
    const item = await this.getItem(id, ownerInput);
    if (item.status === 'sold') throw httpError(400, 'Nie można publikować sprzedanego przedmiotu.');
    const { item: published } = await persistPublishResults(item);
    return published;
  },

  async addPhotos(id: string, ownerInput: Owner, fileIds: string[]): Promise<ItemFolder> {
    const item = await this.getItem(id, ownerInput);
    const extra = uniqueIds(fileIds).filter((photoId) => ImageStorageService.exists(photoId) && !item.photoIds.includes(photoId));
    if (extra.length === 0) throw httpError(400, 'Brak nowych zdjęć.');
    const updated = await ItemFolderRepository.update(id, { photoIds: [...item.photoIds, ...extra] });
    if (!updated) throw httpError(404, 'Item not found');
    ItemFolderService.writeItem(updated);
    return refreshItem(updated);
  },

  async assignPhoto(
    ownerInput: Owner,
    payload: { photoId: string; fromItemId?: string | null; toItemId?: string | 'new'; newItemName?: string }
  ): Promise<{ items: ItemFolder[]; ungroupedPhotoIds: string[] }> {
    const owner = requireOwner(ownerInput);
    const photoId = payload.photoId;
    if (!ImageStorageService.exists(photoId)) throw httpError(404, 'Photo not found');

    if (payload.fromItemId) {
      const from = await this.getItem(payload.fromItemId, owner);
      if (!from.photoIds.includes(photoId)) throw httpError(400, 'To zdjęcie nie należy do wskazanego folderu.');
      const remaining = from.photoIds.filter((id) => id !== photoId);
      const quality = { ...from.photoQuality };
      delete quality[photoId];
      const updatedFrom = await ItemFolderRepository.update(from.id, { photoIds: remaining, photoQuality: quality });
      if (updatedFrom) ItemFolderService.writeItem(updatedFrom);
    } else {
      await this.removeFromUngrouped(owner, photoId);
    }

    if (payload.toItemId === 'new' || !payload.toItemId) {
      const name = payload.newItemName?.trim() || 'Nowy przedmiot';
      await persistItem({
        name,
        itemType: name,
        condition: null,
        photoIds: [photoId],
        coveredShots: [],
        photoQuality: {},
      }, owner, 'manual');
    } else {
      const to = await this.getItem(payload.toItemId, owner);
      if (!to.photoIds.includes(photoId)) {
        const updatedTo = await ItemFolderRepository.update(to.id, { photoIds: [...to.photoIds, photoId] });
        if (updatedTo) {
          ItemFolderService.writeItem(updatedTo);
          await refreshItem(updatedTo);
        }
      }
    }

    const items = await ItemFolderRepository.findAll(owner);
    const ungrouped = await this.ungroupedPhotos(owner);
    return { items, ungroupedPhotoIds: ungrouped.photoIds };
  },

  async removeFromUngrouped(owner: Owner, photoId: string): Promise<void> {
    const batches = await IntakeBatchRepository.findAll(owner);
    for (const batch of batches) {
      if (!batch.ungroupedPhotoIds.includes(photoId)) continue;
      const ungroupedPhotoIds = batch.ungroupedPhotoIds.filter((id) => id !== photoId);
      await IntakeBatchRepository.update(batch.id, {
        ungroupedPhotoIds,
        groupingStatus: groupingStatus(
          (await ItemFolderRepository.findAll(owner)).length,
          ungroupedPhotoIds.length
        ),
      });
    }
  },

  async markSold(
    id: string,
    ownerInput: Owner,
    payload: { salePrice: unknown; marketplace?: unknown },
  ): Promise<ItemFolder> {
    const owner = requireOwner(ownerInput);
    const item = await this.getItem(id, owner);
    if (item.status === 'sold') throw httpError(409, 'Ten przedmiot jest już oznaczony jako sprzedany.');

    const salePrice = parseConfirmedSalePrice(payload.salePrice);
    if (salePrice == null) throw httpError(400, 'Potwierdź albo wpisz cenę sprzedaży w PLN.');

    if (payload.marketplace != null && payload.marketplace !== '' && parseSaleMarketplace(payload.marketplace) == null) {
      throw httpError(400, 'Wybierz marketplace: OLX, Allegro, Vinted, lokalnie albo inne.');
    }
    const marketplace: SaleMarketplace | null = parseSaleMarketplace(payload.marketplace);
    const soldAt = new Date().toISOString();
    const title = saleTitle(item);

    await SaleRepository.create({
      id: uuidv4(),
      itemId: item.id,
      title,
      salePrice,
      soldAt,
      marketplace,
    }, owner);

    const updated = await ItemFolderRepository.update(item.id, {
      status: 'sold',
      salePrice,
      soldAt,
      marketplace,
      nextPriceDropDate: null,
      needsDecision: false,
      decisionNote: null,
      suggestedPrice: null,
      suggestedAction: null,
    });
    if (!updated) throw httpError(404, 'Item not found');
    ItemFolderService.writeItem(updated);
    return updated;
  },

  async listSales(ownerInput: Owner): Promise<{ sales: Awaited<ReturnType<typeof SaleRepository.findAll>>; total: number }> {
    const sales = await SaleRepository.findAll(requireOwner(ownerInput));
    return { sales, total: confirmedSalesTotal(sales) };
  },

  async deleteItem(id: string, ownerInput: Owner): Promise<void> {
    const item = await this.getItem(id, ownerInput);
    await ItemFolderRepository.delete(item.id);
    ItemFolderService.removeItem(item.id);
  },
};
