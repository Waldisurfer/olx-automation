<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { uploadApi } from '@/api/uploadApi.js';
import { itemsApi } from '@/api/itemsApi.js';
import { useItemsStore } from '@/stores/useItemsStore.js';
import { useNotificationStore } from '@/stores/useNotificationStore.js';
import AppButton from '@/components/common/AppButton.vue';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import { uploadUrl } from '@/utils/urls.js';
import { photoCountLabel } from '@/utils/photoCount.js';
import type { ItemFolder } from '@/types/Types.js';

const router = useRouter();
const store = useItemsStore();
const notif = useNotificationStore();

const isDragging = ref(false);
const isUploading = ref(false);
const isGrouping = ref(false);
const uploadedIds = ref<string[]>([]);
const groupingError = ref<string | null>(null);
const selectedPhoto = ref<{ photoId: string; fromItemId: string | null } | null>(null);
const newItemName = ref('');

onMounted(() => store.fetchAll());

const hasResults = computed(() => store.items.length > 0 || store.ungroupedPhotoIds.length > 0);

async function handleFiles(files: FileList | File[]) {
  const arr = Array.from(files).filter((f) => f.type.startsWith('image/'));
  if (!arr.length) return;
  if (uploadedIds.value.length + arr.length > 60) {
    notif.add('Maksymalnie 60 zdjęć w jednej partii.', 'error');
    return;
  }
  isUploading.value = true;
  try {
    const chunks: File[][] = [];
    for (let i = 0; i < arr.length; i += 10) chunks.push(arr.slice(i, i + 10));
    for (const chunk of chunks) {
      const res = await uploadApi.uploadBulk(chunk);
      uploadedIds.value.push(...res.fileIds);
    }
  } catch (e) {
    notif.add((e as Error).message, 'error');
  } finally {
    isUploading.value = false;
  }
}

function onDrop(e: DragEvent) {
  isDragging.value = false;
  if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
}

async function groupPhotos() {
  if (!uploadedIds.value.length) {
    notif.add('Dodaj zdjęcia, zanim uruchomisz grupowanie.', 'error');
    return;
  }
  isGrouping.value = true;
  groupingError.value = null;
  try {
    const result = await itemsApi.processIntake(uploadedIds.value);
    groupingError.value = result.batch.groupingError;
    uploadedIds.value = [];
    await store.fetchAll();
    if (result.batch.groupingError) notif.add(result.batch.groupingError, 'info');
    else notif.add(`Pogrupowano zdjęcia na ${result.items.length} przedmiotów.`, 'success');
  } catch (e) {
    notif.add((e as Error).message, 'error');
  } finally {
    isGrouping.value = false;
  }
}

function onPhotoDragStart(e: DragEvent, photoId: string, fromItemId: string | null) {
  e.dataTransfer?.setData('text/plain', JSON.stringify({ photoId, fromItemId }));
}

function readDrag(e: DragEvent): { photoId: string; fromItemId: string | null } | null {
  const raw = e.dataTransfer?.getData('text/plain');
  if (!raw) return selectedPhoto.value;
  try {
    return JSON.parse(raw) as { photoId: string; fromItemId: string | null };
  } catch {
    return null;
  }
}

async function movePhoto(photoId: string, fromItemId: string | null, toItemId: string | 'new', name?: string) {
  try {
    const result = await itemsApi.assign({ photoId, fromItemId, toItemId, newItemName: name });
    store.setItems(result.items);
    store.ungroupedPhotoIds = result.ungroupedPhotoIds;
    selectedPhoto.value = null;
    newItemName.value = '';
  } catch (e) {
    notif.add((e as Error).message, 'error');
  }
}

async function onDropToItem(e: DragEvent, item: ItemFolder) {
  const payload = readDrag(e);
  if (!payload) return;
  if (payload.fromItemId === item.id) return;
  await movePhoto(payload.photoId, payload.fromItemId, item.id);
}

async function onDropToUngrouped(e: DragEvent) {
  const payload = readDrag(e);
  if (!payload || !payload.fromItemId) return;
  notif.add('Żeby odłożyć zdjęcie, utwórz z niego nowy folder albo przenieś do innego przedmiotu.', 'info');
}

async function createFromSelected() {
  if (!selectedPhoto.value) return;
  await movePhoto(selectedPhoto.value.photoId, selectedPhoto.value.fromItemId, 'new', newItemName.value || 'Nowy przedmiot');
}

async function assignSelected(toItemId: string) {
  if (!selectedPhoto.value) return;
  await movePhoto(selectedPhoto.value.photoId, selectedPhoto.value.fromItemId, toItemId);
}
</script>

<template>
  <div class="page">
    <div class="header">
      <div>
        <h1>Wgraj wiele przedmiotów</h1>
        <p class="sub">Wrzuć zdjęcia różnych rzeczy naraz. Aplikacja rozdzieli je na foldery i podpowie, jak fotografować każdy przedmiot.</p>
      </div>
      <AppButton variant="ghost" @click="router.push('/dashboard')">← Dashboard</AppButton>
    </div>

    <div
      class="drop-zone"
      :class="{ 'drop-zone--active': isDragging }"
      @dragover.prevent="isDragging = true"
      @dragleave="isDragging = false"
      @drop.prevent="onDrop"
      @click="($refs.fileInput as HTMLInputElement).click()"
    >
      <input
        ref="fileInput"
        type="file"
        multiple
        accept="image/*"
        class="hidden"
        @change="(e) => handleFiles((e.target as HTMLInputElement).files!)"
      />
      <div v-if="isUploading" class="drop-label">Przesyłanie zdjęć...</div>
      <div v-else class="drop-label">
        <span style="font-size:36px">📷</span>
        <span>Przeciągnij dziesiątki zdjęć albo kliknij, aby wybrać pliki</span>
        <span class="hint">Do 60 zdjęć w jednej partii. Kreator jednego ogłoszenia zostaje bez zmian.</span>
      </div>
    </div>

    <div v-if="uploadedIds.length" class="pending">
      <div class="pending-head">
        <strong>{{ uploadedIds.length }} zdjęć gotowych do grupowania</strong>
        <AppButton :loading="isGrouping" @click="groupPhotos">Rozdziel na przedmioty</AppButton>
      </div>
      <div class="grid">
        <img v-for="id in uploadedIds" :key="id" :src="uploadUrl(id)" class="thumb" />
      </div>
    </div>

    <LoadingSpinner v-if="isGrouping" label="Rozdzielanie zdjęć na przedmioty..." />

    <div v-if="groupingError" class="notice">{{ groupingError }}</div>

    <section v-if="hasResults" class="results">
      <h2>Foldery przedmiotów</h2>
      <p class="hint">Przeciągnij zdjęcie na inny folder albo zaznacz je i przypisz ręcznie.</p>

      <div
        class="ungrouped"
        @dragover.prevent
        @drop.prevent="onDropToUngrouped"
      >
        <h3>Niepogrupowane zdjęcia ({{ store.ungroupedPhotoIds.length }})</h3>
        <div v-if="store.ungroupedPhotoIds.length" class="grid">
          <button
            v-for="id in store.ungroupedPhotoIds"
            :key="id"
            class="photo-btn"
            :class="{ selected: selectedPhoto?.photoId === id }"
            draggable="true"
            @dragstart="onPhotoDragStart($event, id, null)"
            @click="selectedPhoto = { photoId: id, fromItemId: null }"
          >
            <img :src="uploadUrl(id)" class="thumb" />
          </button>
        </div>
        <p v-else class="hint">Wszystkie zdjęcia są w folderach.</p>
      </div>

      <div v-if="selectedPhoto" class="assign-bar">
        <span>Zaznaczone zdjęcie:</span>
        <select @change="assignSelected(($event.target as HTMLSelectElement).value)">
          <option value="">Przenieś do folderu...</option>
          <option v-for="item in store.items" :key="item.id" :value="item.id">{{ item.name }}</option>
        </select>
        <input v-model="newItemName" placeholder="Nazwa nowego przedmiotu" />
        <AppButton size="sm" @click="createFromSelected">Utwórz nowy folder</AppButton>
      </div>

      <div class="folders">
        <div
          v-for="item in store.items"
          :key="item.id"
          class="folder"
          @dragover.prevent
          @drop.prevent="onDropToItem($event, item)"
        >
          <div class="folder-head">
            <div>
              <strong>{{ item.name }}</strong>
              <span class="meta">{{ item.itemType }} · {{ photoCountLabel(item.photoIds.length) }}</span>
            </div>
            <AppButton size="sm" variant="secondary" @click="router.push(`/items/${item.id}`)">Otwórz folder</AppButton>
          </div>
          <div class="grid">
            <button
              v-for="id in item.photoIds"
              :key="id"
              class="photo-btn"
              :class="{ selected: selectedPhoto?.photoId === id }"
              draggable="true"
              @dragstart="onPhotoDragStart($event, id, item.id)"
              @click="selectedPhoto = { photoId: id, fromItemId: item.id }"
            >
              <img :src="uploadUrl(id)" class="thumb" />
            </button>
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.page { max-width: 1000px; margin: 0 auto; padding: 32px 20px; display: flex; flex-direction: column; gap: 20px; }
.header { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; }
h1 { font-size: 28px; font-weight: 700; margin: 0; }
.sub, .hint { color: #6b7280; font-size: 14px; }
.drop-zone { border: 2px dashed #d1d5db; border-radius: 12px; padding: 36px; display: flex; justify-content: center; cursor: pointer; background: #fff; }
.drop-zone--active { border-color: #7c3aed; background: #f5f3ff; }
.drop-label { display: flex; flex-direction: column; align-items: center; gap: 8px; color: #6b7280; text-align: center; }
.hidden { display: none; }
.pending, .results, .folder, .ungrouped { background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 16px; }
.pending-head, .folder-head { display: flex; justify-content: space-between; gap: 12px; align-items: center; margin-bottom: 12px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(90px, 1fr)); gap: 8px; }
.thumb { width: 100%; height: 90px; object-fit: cover; border-radius: 8px; display: block; }
.photo-btn { padding: 0; border: 2px solid transparent; border-radius: 10px; background: none; cursor: grab; }
.photo-btn.selected { border-color: #7c3aed; }
.notice { background: #fff7ed; border: 1px solid #fed7aa; color: #9a3412; border-radius: 10px; padding: 12px 14px; font-size: 14px; }
.folders { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; }
.meta { display: block; font-size: 12px; color: #6b7280; font-weight: 400; }
.assign-bar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; background: #f5f3ff; border-radius: 10px; padding: 10px; }
.assign-bar select, .assign-bar input { border: 1px solid #d1d5db; border-radius: 8px; padding: 6px 10px; }
</style>
