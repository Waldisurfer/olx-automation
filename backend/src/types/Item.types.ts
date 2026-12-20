export type PhotoQualityIssue = 'blurry' | 'too_dark' | 'item_cut_off' | 'cluttered_background';

export type ItemCondition = 'nowy' | 'używany_dobry' | 'używany_dostateczny' | 'używany_zły';

export type GroupingSource = 'claude' | 'manual' | 'ungrouped';

export type GroupingStatus = 'grouped' | 'ungrouped' | 'partial';

export interface Shot {
  id: string;
  label: string;
}

export interface PhotoQuality {
  issues: PhotoQualityIssue[];
  note: string;
}

export interface ItemFolder {
  id: string;
  name: string;
  itemType: string;
  condition: ItemCondition | null;
  description: string;
  listingPrice: number | null;
  floor: number | null;
  nextPriceDropDate: string | null;
  photoIds: string[];
  recommendedPhotoCount: number;
  shotList: Shot[];
  coveredShots: string[];
  missingShots: Shot[];
  photoQuality: Record<string, PhotoQuality>;
  groupingSource: GroupingSource;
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
  description: string;
  listingPrice: number | null;
  floor: number | null;
  nextPriceDropDate: string | null;
  createdAt: string;
  recommendedPhotoCount: number;
  shotList: Shot[];
  coveredShots: string[];
  missingShots: Shot[];
  photoQuality: Record<string, PhotoQuality>;
}
