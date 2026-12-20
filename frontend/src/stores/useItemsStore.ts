import { defineStore } from 'pinia';
import { ref } from 'vue';
import { itemsApi } from '@/api/itemsApi.js';
import type { ItemFolder, PhotoQuality } from '@/types/Types.js';

export const useItemsStore = defineStore('items', () => {
  const items = ref<ItemFolder[]>([]);
  const ungroupedPhotoIds = ref<string[]>([]);
  const ungroupedQuality = ref<Record<string, PhotoQuality>>({});
  const isLoading = ref(false);
  const error = ref<string | null>(null);

  async function fetchAll() {
    isLoading.value = true;
    error.value = null;
    try {
      const [list, ungrouped] = await Promise.all([itemsApi.list(), itemsApi.ungrouped()]);
      items.value = list;
      ungroupedPhotoIds.value = ungrouped.photoIds;
      ungroupedQuality.value = ungrouped.photoQuality;
    } catch (e) {
      error.value = (e as Error).message;
    } finally {
      isLoading.value = false;
    }
  }

  function setItems(next: ItemFolder[]) {
    items.value = next;
  }

  function upsert(item: ItemFolder) {
    const idx = items.value.findIndex((entry) => entry.id === item.id);
    if (idx === -1) items.value = [item, ...items.value];
    else items.value[idx] = item;
  }

  return { items, ungroupedPhotoIds, ungroupedQuality, isLoading, error, fetchAll, setItems, upsert };
});
