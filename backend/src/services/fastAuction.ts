export interface AuctionDraft {
  listingTitle?: string | null;
  description?: string | null;
  listingPrice?: number | null;
  photoIds?: string[] | null;
  status?: string | null;
}

export function isAuctionReady(item: AuctionDraft): boolean {
  if (item.status === 'sold') return false;
  const title = item.listingTitle?.trim() ?? '';
  const description = item.description?.trim() ?? '';
  const photos = item.photoIds ?? [];
  return title.length > 0
    && description.length > 0
    && item.listingPrice != null
    && Number.isFinite(item.listingPrice)
    && item.listingPrice > 0
    && photos.length > 0;
}

export function claudeKeyConfigured(apiKey: string | null | undefined): boolean {
  return Boolean(apiKey && apiKey.trim() && apiKey.trim() !== 'sk-ant-...');
}
