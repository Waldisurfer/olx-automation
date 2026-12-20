import { getPool } from '../database.js';
import type { Owner } from './ListingRepository.js';
import type {
  GroupingSource,
  ItemCondition,
  ItemFolder,
  ItemSaleStatus,
  PhotoQuality,
  PriceBasis,
  PriceComp,
  MarketplacePublishStatus,
  PriceDropRecord,
  SaleMarketplace,
  ShippingAdvice,
  Shot,
} from '../../types/Item.types.js';
import { parseSaleMarketplace } from '../../services/itemSales.js';

function toISO(val: unknown): string | undefined {
  if (val == null) return undefined;
  if (val instanceof Date) return val.toISOString();
  return val as string;
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value !== 'string') return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function parseAdvice(value: unknown): ShippingAdvice | null {
  return value === 'shipping' || value === 'pickup' || value === 'either' ? value : null;
}

function parsePublishStatus(value: unknown): MarketplacePublishStatus | null {
  return value === 'published' || value === 'not_connected' || value === 'failed' ? value : null;
}

function parseText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value : null;
}

function rowToItem(row: Record<string, unknown>): ItemFolder {
  const windowDays = row.price_window_days == null ? null : Number(row.price_window_days);
  return {
    id: row.id as string,
    name: row.name as string,
    itemType: (row.item_type as string) ?? '',
    condition: (row.condition as ItemCondition | null) ?? null,
    listingTitle: (row.listing_title as string) ?? '',
    description: (row.description as string) ?? '',
    listingPrice: row.listing_price == null ? null : Number(row.listing_price),
    floor: row.floor_price == null ? null : Number(row.floor_price),
    nextPriceDropDate: toISO(row.next_price_drop_at) ?? null,
    status: row.status === 'sold' ? 'sold' : 'active',
    salePrice: row.sale_price == null ? null : Number(row.sale_price),
    soldAt: toISO(row.sold_at) ?? null,
    marketplace: parseSaleMarketplace(row.marketplace) as SaleMarketplace | null,
    shippingAdvice: parseAdvice(row.shipping_advice),
    shippingReason: (row.shipping_reason as string | null) ?? null,
    shippingChoice: parseAdvice(row.shipping_choice),
    shippingOverridden: Boolean(row.shipping_overridden),
    needsDecision: Boolean(row.needs_decision),
    decisionNote: (row.decision_note as string | null) ?? null,
    suggestedPrice: row.suggested_price == null ? null : Number(row.suggested_price),
    suggestedAction: (row.suggested_action as string | null) ?? null,
    priceDropHistory: parseJson<PriceDropRecord[]>(row.price_drop_history, []),
    priceBasis: (row.price_basis as PriceBasis | null) ?? null,
    priceWindowDays: windowDays === 30 || windowDays === 90 ? windowDays : null,
    priceNote: (row.price_note as string | null) ?? null,
    comps: parseJson<PriceComp[]>(row.comps, []),
    draftNote: (row.draft_note as string | null) ?? null,
    researchedAt: toISO(row.researched_at) ?? null,
    photoIds: parseJson<string[]>(row.photo_ids, []),
    recommendedPhotoCount: Number(row.recommended_photo_count ?? 6),
    shotList: parseJson<Shot[]>(row.shot_list, []),
    coveredShots: parseJson<string[]>(row.covered_shots, []),
    missingShots: parseJson<Shot[]>(row.missing_shots, []),
    photoQuality: parseJson<Record<string, PhotoQuality>>(row.photo_quality, {}),
    groupingSource: (row.grouping_source as GroupingSource) ?? 'manual',
    olxAdvertId: parseText(row.olx_advert_id),
    olxAdvertUrl: parseText(row.olx_advert_url),
    olxPublishStatus: parsePublishStatus(row.olx_publish_status),
    olxPublishError: parseText(row.olx_publish_error),
    olxPriceUpdateError: parseText(row.olx_price_update_error),
    allegroOfferId: parseText(row.allegro_offer_id),
    allegroOfferUrl: parseText(row.allegro_offer_url),
    allegroPublishStatus: parsePublishStatus(row.allegro_publish_status),
    allegroPublishError: parseText(row.allegro_publish_error),
    allegroPriceUpdateError: parseText(row.allegro_price_update_error),
    vintedListingId: parseText(row.vinted_listing_id),
    vintedListingUrl: parseText(row.vinted_listing_url),
    vintedPublishStatus: parsePublishStatus(row.vinted_publish_status),
    vintedPublishError: parseText(row.vinted_publish_error),
    vintedPriceUpdateError: parseText(row.vinted_price_update_error),
    createdAt: toISO(row.created_at) ?? '',
    updatedAt: toISO(row.updated_at) ?? '',
    userId: row.user_id == null ? undefined : Number(row.user_id),
    sessionId: (row.session_id as string | null) ?? undefined,
  };
}

function ownerClause(owner: Owner | undefined, startIndex: number): { sql: string; values: unknown[]; next: number } {
  if (owner?.userId) return { sql: `user_id = $${startIndex}`, values: [owner.userId], next: startIndex + 1 };
  if (owner?.sessionId) return { sql: `session_id = $${startIndex}`, values: [owner.sessionId], next: startIndex + 1 };
  return { sql: 'user_id IS NULL AND session_id IS NULL', values: [], next: startIndex };
}

export const ItemFolderRepository = {
  async findAll(owner?: Owner): Promise<ItemFolder[]> {
    const clause = ownerClause(owner, 1);
    const { rows } = await getPool().query(
      `SELECT * FROM item_folders WHERE ${clause.sql} ORDER BY created_at DESC`,
      clause.values
    );
    return rows.map(rowToItem);
  },

  async findDueForDrop(): Promise<ItemFolder[]> {
    const { rows } = await getPool().query(`
      SELECT * FROM item_folders
      WHERE COALESCE(status, 'active') <> 'sold'
        AND listing_price IS NOT NULL
        AND next_price_drop_at IS NOT NULL
        AND next_price_drop_at <= NOW()
    `);
    return rows.map(rowToItem);
  },

  async findById(id: string): Promise<ItemFolder | null> {
    const { rows } = await getPool().query('SELECT * FROM item_folders WHERE id = $1', [id]);
    return rows.length ? rowToItem(rows[0]) : null;
  },

  async create(item: Omit<ItemFolder, 'createdAt' | 'updatedAt'>, owner?: Owner): Promise<ItemFolder> {
    const { rows } = await getPool().query(`
      INSERT INTO item_folders (
        id, name, item_type, condition, listing_title, description, listing_price, floor_price, next_price_drop_at,
        status, sale_price, sold_at, marketplace, shipping_advice, shipping_reason, shipping_choice, shipping_overridden,
        needs_decision, decision_note, suggested_price, suggested_action, price_drop_history,
        price_basis, price_window_days, price_note, comps, draft_note, researched_at,
        photo_ids, recommended_photo_count, shot_list, covered_shots, missing_shots, photo_quality,
        grouping_source, session_id, user_id
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33,$34,$35,$36,$37
      )
      RETURNING *
    `, [
      item.id,
      item.name,
      item.itemType,
      item.condition,
      item.listingTitle ?? '',
      item.description,
      item.listingPrice,
      item.floor,
      item.nextPriceDropDate,
      item.status ?? 'active',
      item.salePrice ?? null,
      item.soldAt ?? null,
      item.marketplace ?? null,
      item.shippingAdvice,
      item.shippingReason,
      item.shippingChoice,
      item.shippingOverridden ?? false,
      item.needsDecision ?? false,
      item.decisionNote,
      item.suggestedPrice,
      item.suggestedAction,
      JSON.stringify(item.priceDropHistory ?? []),
      item.priceBasis,
      item.priceWindowDays,
      item.priceNote,
      JSON.stringify(item.comps ?? []),
      item.draftNote,
      item.researchedAt,
      JSON.stringify(item.photoIds),
      item.recommendedPhotoCount,
      JSON.stringify(item.shotList),
      JSON.stringify(item.coveredShots),
      JSON.stringify(item.missingShots),
      JSON.stringify(item.photoQuality),
      item.groupingSource,
      owner?.sessionId ?? null,
      owner?.userId ?? null,
    ]);
    return rowToItem(rows[0]);
  },

  async update(id: string, patch: Partial<ItemFolder>): Promise<ItemFolder | null> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let i = 1;

    const map: Array<[keyof ItemFolder, string, (v: unknown) => unknown]> = [
      ['name', 'name', (v) => v],
      ['itemType', 'item_type', (v) => v],
      ['condition', 'condition', (v) => v],
      ['listingTitle', 'listing_title', (v) => v],
      ['description', 'description', (v) => v],
      ['listingPrice', 'listing_price', (v) => v],
      ['floor', 'floor_price', (v) => v],
      ['nextPriceDropDate', 'next_price_drop_at', (v) => v],
      ['status', 'status', (v) => v],
      ['salePrice', 'sale_price', (v) => v],
      ['soldAt', 'sold_at', (v) => v],
      ['marketplace', 'marketplace', (v) => v],
      ['shippingAdvice', 'shipping_advice', (v) => v],
      ['shippingReason', 'shipping_reason', (v) => v],
      ['shippingChoice', 'shipping_choice', (v) => v],
      ['shippingOverridden', 'shipping_overridden', (v) => v],
      ['needsDecision', 'needs_decision', (v) => v],
      ['decisionNote', 'decision_note', (v) => v],
      ['suggestedPrice', 'suggested_price', (v) => v],
      ['suggestedAction', 'suggested_action', (v) => v],
      ['priceDropHistory', 'price_drop_history', (v) => JSON.stringify(v)],
      ['priceBasis', 'price_basis', (v) => v],
      ['priceWindowDays', 'price_window_days', (v) => v],
      ['priceNote', 'price_note', (v) => v],
      ['comps', 'comps', (v) => JSON.stringify(v)],
      ['draftNote', 'draft_note', (v) => v],
      ['researchedAt', 'researched_at', (v) => v],
      ['photoIds', 'photo_ids', (v) => JSON.stringify(v)],
      ['recommendedPhotoCount', 'recommended_photo_count', (v) => v],
      ['shotList', 'shot_list', (v) => JSON.stringify(v)],
      ['coveredShots', 'covered_shots', (v) => JSON.stringify(v)],
      ['missingShots', 'missing_shots', (v) => JSON.stringify(v)],
      ['photoQuality', 'photo_quality', (v) => JSON.stringify(v)],
      ['groupingSource', 'grouping_source', (v) => v],
      ['olxAdvertId', 'olx_advert_id', (v) => v],
      ['olxAdvertUrl', 'olx_advert_url', (v) => v],
      ['olxPublishStatus', 'olx_publish_status', (v) => v],
      ['olxPublishError', 'olx_publish_error', (v) => v],
      ['olxPriceUpdateError', 'olx_price_update_error', (v) => v],
      ['allegroOfferId', 'allegro_offer_id', (v) => v],
      ['allegroOfferUrl', 'allegro_offer_url', (v) => v],
      ['allegroPublishStatus', 'allegro_publish_status', (v) => v],
      ['allegroPublishError', 'allegro_publish_error', (v) => v],
      ['allegroPriceUpdateError', 'allegro_price_update_error', (v) => v],
      ['vintedListingId', 'vinted_listing_id', (v) => v],
      ['vintedListingUrl', 'vinted_listing_url', (v) => v],
      ['vintedPublishStatus', 'vinted_publish_status', (v) => v],
      ['vintedPublishError', 'vinted_publish_error', (v) => v],
      ['vintedPriceUpdateError', 'vinted_price_update_error', (v) => v],
    ];

    for (const [key, column, serialize] of map) {
      if (patch[key] !== undefined) {
        fields.push(`${column} = $${i++}`);
        values.push(serialize(patch[key]));
      }
    }

    if (fields.length === 0) return this.findById(id);
    fields.push('updated_at = NOW()');
    values.push(id);
    await getPool().query(`UPDATE item_folders SET ${fields.join(', ')} WHERE id = $${i}`, values);
    return this.findById(id);
  },

  async delete(id: string): Promise<void> {
    await getPool().query('DELETE FROM item_folders WHERE id = $1', [id]);
  },
};

export type { ItemSaleStatus };
