import { apiClient } from './ApiClient.js';
import type { Condition, IntakeResult, ItemFolder, MarketplaceConnections, SaleMarketplace, SalesLedger, ShippingAdvice, UngroupedPhotos } from '@/types/Types.js';

export const itemsApi = {
  async list(): Promise<ItemFolder[]> {
    const { data } = await apiClient.get<ItemFolder[]>('/items');
    return data;
  },

  async getById(id: string): Promise<ItemFolder> {
    const { data } = await apiClient.get<ItemFolder>(`/items/${id}`);
    return data;
  },

  async ungrouped(): Promise<UngroupedPhotos> {
    const { data } = await apiClient.get<UngroupedPhotos>('/items/ungrouped');
    return data;
  },

  async processIntake(fileIds: string[]): Promise<IntakeResult> {
    const { data } = await apiClient.post<IntakeResult>('/intake', { fileIds });
    return data;
  },

  async fastPrepare(fileIds: string[]): Promise<IntakeResult & { ungroupedPhotoIds: string[] }> {
    const { data } = await apiClient.post<IntakeResult & { ungroupedPhotoIds: string[] }>('/intake/fast', { fileIds });
    return data;
  },

  async publishReady(itemIds: string[]): Promise<ItemFolder[]> {
    const { data } = await apiClient.post<{ items: ItemFolder[] }>('/intake/publish', { itemIds });
    return data.items;
  },

  async claudeStatus(): Promise<{ configured: boolean }> {
    const { data } = await apiClient.get<{ configured: boolean }>('/settings/claude');
    return data;
  },

  async saveClaudeKey(apiKey: string): Promise<{ configured: boolean }> {
    const { data } = await apiClient.put<{ configured: boolean }>('/settings/claude', { apiKey });
    return data;
  },

  async update(id: string, patch: {
    name?: string;
    itemType?: string;
    condition?: Condition | null;
    listingTitle?: string;
    description?: string;
    listingPrice?: number | null;
    shippingChoice?: ShippingAdvice | null;
    shippingOverridden?: boolean;
    status?: ItemFolder['status'];
    acceptSuggestedPrice?: boolean;
    acceptPickupOnly?: boolean;
  }): Promise<ItemFolder> {
    const { data } = await apiClient.patch<ItemFolder>(`/items/${id}`, patch);
    return data;
  },

  async research(id: string): Promise<ItemFolder> {
    const { data } = await apiClient.post<ItemFolder>(`/items/${id}/research`);
    return data;
  },

  async publish(id: string): Promise<ItemFolder> {
    const { data } = await apiClient.post<ItemFolder>(`/items/${id}/publish`);
    return data;
  },

  async marketplaceStatus(): Promise<MarketplaceConnections> {
    const { data } = await apiClient.get<MarketplaceConnections>('/marketplaces/status');
    return data;
  },

  async markSold(id: string, payload: { salePrice: number; marketplace?: SaleMarketplace | null }): Promise<ItemFolder> {
    const { data } = await apiClient.post<ItemFolder>(`/items/${id}/mark-sold`, payload);
    return data;
  },

  async sales(): Promise<SalesLedger> {
    const { data } = await apiClient.get<SalesLedger>('/sales');
    return data;
  },

  async addPhotos(id: string, files: File[]): Promise<ItemFolder> {
    const form = new FormData();
    files.forEach((f) => form.append('photos', f));
    const { data } = await apiClient.post<ItemFolder>(`/items/${id}/photos`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  async assign(payload: {
    photoId: string;
    fromItemId?: string | null;
    toItemId?: string | 'new';
    newItemName?: string;
  }): Promise<{ items: ItemFolder[]; ungroupedPhotoIds: string[] }> {
    const { data } = await apiClient.post('/items/assign', payload);
    return data;
  },

  async remove(id: string): Promise<void> {
    await apiClient.delete(`/items/${id}`);
  },
};
