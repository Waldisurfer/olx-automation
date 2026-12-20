export type PhotoQualityIssue = 'blurry' | 'too_dark' | 'item_cut_off' | 'cluttered_background';

export type ItemCondition = 'nowy' | 'używany_dobry' | 'używany_dostateczny' | 'używany_zły';

export type GroupingSource = 'claude' | 'manual' | 'ungrouped';

export type GroupingStatus = 'grouped' | 'ungrouped' | 'partial';

export type PriceBasis = 'sales' | 'asking';

export type CompKind = 'sold' | 'asking';

export type ShippingAdvice = 'shipping' | 'pickup' | 'either';

export type ItemSaleStatus = 'active' | 'sold';

export type SaleMarketplace = 'olx' | 'allegro' | 'vinted' | 'local' | 'other';

export type MarketplacePublishStatus = 'published' | 'not_connected' | 'failed';

export interface PriceDropRecord {
  oldPrice: number;
  newPrice: number;
  droppedAt: string;
  reason: 'auto_drop' | 'floor_hold' | 'accepted_suggestion';
}

export interface Shot {
  id: string;
  label: string;
}

export interface PhotoQuality {
  issues: PhotoQualityIssue[];
  note: string;
}

export interface PriceComp {
  title: string;
  price: number;
  kind: CompKind;
  date: string | null;
  source: string;
  url: string;
}

export interface ItemFolder {
  id: string;
  name: string;
  itemType: string;
  condition: ItemCondition | null;
  listingTitle: string;
  description: string;
  listingPrice: number | null;
  floor: number | null;
  nextPriceDropDate: string | null;
  status: ItemSaleStatus;
  salePrice: number | null;
  soldAt: string | null;
  marketplace: SaleMarketplace | null;
  shippingAdvice: ShippingAdvice | null;
  shippingReason: string | null;
  shippingChoice: ShippingAdvice | null;
  shippingOverridden: boolean;
  needsDecision: boolean;
  decisionNote: string | null;
  suggestedPrice: number | null;
  suggestedAction: string | null;
  priceDropHistory: PriceDropRecord[];
  priceBasis: PriceBasis | null;
  priceWindowDays: 30 | 90 | null;
  priceNote: string | null;
  comps: PriceComp[];
  draftNote: string | null;
  researchedAt: string | null;
  photoIds: string[];
  recommendedPhotoCount: number;
  shotList: Shot[];
  coveredShots: string[];
  missingShots: Shot[];
  photoQuality: Record<string, PhotoQuality>;
  groupingSource: GroupingSource;
  olxAdvertId: string | null;
  olxAdvertUrl: string | null;
  olxPublishStatus: MarketplacePublishStatus | null;
  olxPublishError: string | null;
  olxPriceUpdateError: string | null;
  allegroOfferId: string | null;
  allegroOfferUrl: string | null;
  allegroPublishStatus: MarketplacePublishStatus | null;
  allegroPublishError: string | null;
  allegroPriceUpdateError: string | null;
  vintedListingId: string | null;
  vintedListingUrl: string | null;
  vintedPublishStatus: MarketplacePublishStatus | null;
  vintedPublishError: string | null;
  vintedPriceUpdateError: string | null;
  createdAt: string;
  updatedAt: string;
  userId?: number;
  sessionId?: string;
}

export interface IntakeBatch {
  id: string;
  photoIds: string[];
  ungroupedPhotoIds: string[];
  photoQuality: Record<string, PhotoQuality>;
  groupingStatus: GroupingStatus;
  groupingError: string | null;
  createdAt: string;
  updatedAt: string;
  userId?: number;
  sessionId?: string;
}

export interface ClaudePhotoNote {
  photoId: string;
  qualityIssues?: PhotoQualityIssue[];
  qualityNote?: string;
  coveredShots?: string[];
}

export interface ClaudeGroupInput {
  name?: string;
  itemType?: string;
  condition?: string | null;
  photoIds?: string[];
  coveredShots?: string[];
  photos?: ClaudePhotoNote[];
}

export interface NormalizedGroup {
  name: string;
  itemType: string;
  condition: ItemCondition | null;
  photoIds: string[];
  coveredShots: string[];
  photoQuality: Record<string, PhotoQuality>;
}

export interface GroupingResult {
  groups: NormalizedGroup[];
  ungroupedPhotoIds: string[];
  photoQuality: Record<string, PhotoQuality>;
  usedClaude: boolean;
  error: string | null;
}

export interface ItemFolderJson {
  id: string;
  name: string;
  itemType: string;
  condition: ItemCondition | null;
  photoIds: string[];
  listingTitle: string;
  description: string;
  listingPrice: number | null;
  floor: number | null;
  nextPriceDropDate: string | null;
  status: ItemSaleStatus;
  salePrice: number | null;
  soldAt: string | null;
  marketplace: SaleMarketplace | null;
  shippingAdvice: ShippingAdvice | null;
  shippingReason: string | null;
  shippingChoice: ShippingAdvice | null;
  shippingOverridden: boolean;
  needsDecision: boolean;
  decisionNote: string | null;
  suggestedPrice: number | null;
  suggestedAction: string | null;
  priceDropHistory: PriceDropRecord[];
  priceBasis: PriceBasis | null;
  priceWindowDays: 30 | 90 | null;
  priceNote: string | null;
  comps: PriceComp[];
  draftNote: string | null;
  researchedAt: string | null;
  createdAt: string;
  recommendedPhotoCount: number;
  shotList: Shot[];
  coveredShots: string[];
  missingShots: Shot[];
  photoQuality: Record<string, PhotoQuality>;
  olxAdvertId: string | null;
  olxAdvertUrl: string | null;
  olxPublishStatus: MarketplacePublishStatus | null;
  olxPublishError: string | null;
  olxPriceUpdateError: string | null;
  allegroOfferId: string | null;
  allegroOfferUrl: string | null;
  allegroPublishStatus: MarketplacePublishStatus | null;
  allegroPublishError: string | null;
  allegroPriceUpdateError: string | null;
  vintedListingId: string | null;
  vintedListingUrl: string | null;
  vintedPublishStatus: MarketplacePublishStatus | null;
  vintedPublishError: string | null;
  vintedPriceUpdateError: string | null;
}
