export type ListingStatus = 'draft' | 'active' | 'sold' | 'expired' | 'paused';
export type Condition = 'nowy' | 'używany_dobry' | 'używany_dostateczny' | 'używany_zły';

export const CONDITION_LABELS: Record<Condition, string> = {
  nowy: 'Nowy',
  używany_dobry: 'Używany — dobry',
  używany_dostateczny: 'Używany — dostateczny',
  używany_zły: 'Używany — zły',
};
export type WizardStep = 'document' | 'upload' | 'metadata' | 'analysis' | 'pricing' | 'review';

export interface DocumentExtractResult {
  itemName?: string;
  brand?: string;
  model?: string;
  yearOfProduction?: string;
  serialNumber?: string;
  specs?: string;
  purchasePrice?: number;
  purchaseDate?: string;
  additionalInfo?: string;
}

export interface ItemMetadata {
  itemName: string;
  model: string;
  yearOfProduction: string;
  category: string;
  additionalInfo: string;
}

export interface Listing {
  id: number;
  title: string;
  description: string;
  categoryId: number;
  categoryName: string;
  price: number;
  currency: 'PLN';
  status: ListingStatus;
  condition: Condition;
  city: string;
  negotiable: boolean;
  shipping: boolean;
  olxAdvertId?: string;
  olxAdvertUrl?: string;
  photos: string[];
  aiGeneratedDescription: string;
  reductionPercent: number;
  reductionIntervalDays: number;
  priceReductionEnabled: boolean;
  minPrice: number | null;
  nextReductionAt?: string;
  publishedAt?: string;
  soldAt?: string;
  createdAt: string;
  updatedAt: string;
  priceHistory?: PriceHistoryEntry[];
}

export type VerificationElement = 'title' | 'description' | 'price' | 'photos' | 'shipping' | 'city' | 'condition';
export type VerificationSeverity = 'error' | 'warning' | 'tip';

export interface VerificationSuggestion {
  id: string;
  element: VerificationElement;
  severity: VerificationSeverity;
  title: string;
  message: string;
  newValue?: string;
}

export interface VerificationResult {
  score: number;
  suggestions: VerificationSuggestion[];
}

export interface PriceHistoryEntry {
  id: number;
  listingId: number;
  price: number;
  reason: 'initial' | 'manual' | 'auto_reduction' | 'sold';
  recordedAt: string;
}

export interface SimilarListing {
  olxId: string;
  title: string;
  price: number;
  url: string;
  thumbnailUrl?: string;
  locationCity?: string;
}

export interface ListingWithDescription extends SimilarListing {
  description: string;
}

export interface PriceSuggestion {
  suggestedPrice: number;
  averagePrice: number;
  minPrice: number;
  maxPrice: number;
  sampleSize: number;
  similarListings: SimilarListing[];
}

export interface PhotoAnalysisResult {
  title: string;
  description: string;
  condition: string;
  suggestedCategory: string;
  keywords: string[];
  officialUrl?: string;
  estimatedPriceRange?: { min: number; max: number };
}

export type PhotoQualityIssue = 'blurry' | 'too_dark' | 'item_cut_off' | 'cluttered_background';

export const QUALITY_ISSUE_LABELS: Record<PhotoQualityIssue, string> = {
  blurry: 'rozmazane',
  too_dark: 'za ciemne',
  item_cut_off: 'przedmiot ucięty',
  cluttered_background: 'zagracone tło',
};

export interface Shot {
  id: string;
  label: string;
}

export interface PhotoQuality {
  issues: PhotoQualityIssue[];
  note: string;
}

export type PriceBasis = 'sales' | 'asking';
export type CompKind = 'sold' | 'asking';
export type ShippingAdvice = 'shipping' | 'pickup' | 'either';
export type ItemSaleStatus = 'active' | 'sold';
export type SaleMarketplace = 'olx' | 'allegro' | 'vinted' | 'local' | 'other';
export type MarketplacePublishStatus = 'published' | 'not_connected' | 'failed';

export const MARKETPLACE_LABELS: Record<SaleMarketplace, string> = {
  olx: 'OLX',
  allegro: 'Allegro',
  vinted: 'Vinted',
  local: 'Lokalnie',
  other: 'Inne',
};

export const SHIPPING_LABELS: Record<ShippingAdvice, string> = {
  shipping: 'Wysyłka',
  pickup: 'Odbiór osobisty',
  either: 'Wysyłka albo odbiór',
};

export interface PriceDropRecord {
  oldPrice: number;
  newPrice: number;
  droppedAt: string;
  reason: 'auto_drop' | 'floor_hold' | 'accepted_suggestion';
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
  condition: Condition | null;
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
  groupingSource: 'claude' | 'manual' | 'ungrouped';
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
}

export interface MarketplaceConnection {
  connected: boolean;
  credentialsConfigured: boolean;
  reason: string | null;
}

export interface MarketplaceConnections {
  olx: MarketplaceConnection;
  allegro: MarketplaceConnection;
  vinted: MarketplaceConnection;
}

export interface IntakeBatch {
  id: string;
  photoIds: string[];
  ungroupedPhotoIds: string[];
  photoQuality: Record<string, PhotoQuality>;
  groupingStatus: 'grouped' | 'ungrouped' | 'partial';
  groupingError: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface IntakeResult {
  batch: IntakeBatch;
  items: ItemFolder[];
}

export interface UngroupedPhotos {
  photoIds: string[];
  photoQuality: Record<string, PhotoQuality>;
  batches: IntakeBatch[];
}

export interface ItemSale {
  id: string;
  itemId: string;
  title: string;
  salePrice: number;
  soldAt: string;
  marketplace: SaleMarketplace | null;
}

export interface SalesLedger {
  sales: ItemSale[];
  total: number;
}
