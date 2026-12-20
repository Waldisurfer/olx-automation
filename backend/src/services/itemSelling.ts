import type { ItemFolder, PriceDropRecord, ShippingAdvice } from '../types/Item.types.js';
import { ItemFolderRepository } from '../db/repositories/ItemFolderRepository.js';
import { ItemFolderService } from './ItemFolderService.js';
import {
  applyItemPriceDrop,
  ensureNextPriceDropDate,
  floorDecision,
  isAtFloor,
  isDropDue,
  nextPriceDropDateFrom,
} from './itemPriceDrop.js';
import { recommendShipping } from './shippingAdvice.js';

export function sellingPatchFor(
  item: Pick<
    ItemFolder,
    | 'name'
    | 'itemType'
    | 'listingTitle'
    | 'description'
    | 'photoQuality'
    | 'listingPrice'
    | 'nextPriceDropDate'
    | 'shippingOverridden'
    | 'shippingChoice'
    | 'floor'
    | 'status'
  >,
  now: Date = new Date(),
): Partial<ItemFolder> {
  const recommendation = recommendShipping(item);
  const nextPriceDropDate = ensureNextPriceDropDate(item.listingPrice, item.nextPriceDropDate, now);
  const patch: Partial<ItemFolder> = {
    shippingAdvice: recommendation.advice,
    shippingReason: recommendation.reason,
    nextPriceDropDate,
  };

  if (!item.shippingOverridden) {
    patch.shippingChoice = recommendation.advice;
  }

  if (item.status !== 'sold' && isAtFloor(item.listingPrice, item.floor) && isDropDue(nextPriceDropDate, now)) {
    const decision = floorDecision(item);
    patch.needsDecision = true;
    patch.decisionNote = decision.note;
    patch.suggestedPrice = decision.suggestedPrice;
    patch.suggestedAction = decision.suggestedAction;
  }

  return patch;
}

export async function persistSellingFields(item: ItemFolder, now: Date = new Date()): Promise<ItemFolder> {
  const patch = sellingPatchFor(item, now);
  const changed = (Object.keys(patch) as Array<keyof ItemFolder>).some((key) => item[key] !== patch[key]);
  if (!changed) return item;
  const updated = await ItemFolderRepository.update(item.id, patch);
  if (!updated) return item;
  ItemFolderService.writeItem(updated);
  return updated;
}

export async function applyDueDrop(item: ItemFolder, now: Date = new Date()): Promise<ItemFolder> {
  if (item.status === 'sold' || item.listingPrice == null) return item;
  if (!isDropDue(item.nextPriceDropDate, now)) return persistSellingFields(item, now);

  const result = applyItemPriceDrop(item.listingPrice, item.floor);
  const history: PriceDropRecord[] = [...(item.priceDropHistory ?? [])];

  if (result.kind === 'dropped') {
    history.push({
      oldPrice: item.listingPrice,
      newPrice: result.newPrice,
      droppedAt: now.toISOString(),
      reason: 'auto_drop',
    });
    const dropped: ItemFolder = {
      ...item,
      listingPrice: result.newPrice,
      nextPriceDropDate: nextPriceDropDateFrom(now),
      needsDecision: false,
      decisionNote: null,
      suggestedPrice: null,
      suggestedAction: null,
      priceDropHistory: history,
    };
    const recommendation = recommendShipping(dropped);
    const updated = await ItemFolderRepository.update(item.id, {
      listingPrice: dropped.listingPrice,
      nextPriceDropDate: dropped.nextPriceDropDate,
      needsDecision: false,
      decisionNote: null,
      suggestedPrice: null,
      suggestedAction: null,
      priceDropHistory: history,
      shippingAdvice: recommendation.advice,
      shippingReason: recommendation.reason,
      shippingChoice: item.shippingOverridden ? item.shippingChoice : recommendation.advice,
    });
    if (!updated) return item;
    ItemFolderService.writeItem(updated);
    return updated;
  }

  const decision = floorDecision(item);
  const last = history[history.length - 1];
  if (!(item.needsDecision && last?.reason === 'floor_hold' && last.oldPrice === item.listingPrice)) {
    history.push({
      oldPrice: item.listingPrice,
      newPrice: item.listingPrice,
      droppedAt: now.toISOString(),
      reason: 'floor_hold',
    });
  }
  const updated = await ItemFolderRepository.update(item.id, {
    needsDecision: true,
    decisionNote: decision.note,
    suggestedPrice: decision.suggestedPrice,
    suggestedAction: decision.suggestedAction,
    priceDropHistory: history,
  });
  if (!updated) return item;
  ItemFolderService.writeItem(updated);
  return updated;
}

export function parseShippingAdvice(value: unknown): ShippingAdvice | null {
  return value === 'shipping' || value === 'pickup' || value === 'either' ? value : null;
}
