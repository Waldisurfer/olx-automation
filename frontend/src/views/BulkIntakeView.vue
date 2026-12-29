<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { uploadApi } from '@/api/uploadApi.js';
import { itemsApi } from '@/api/itemsApi.js';
import { useNotificationStore } from '@/stores/useNotificationStore.js';
import AppButton from '@/components/common/AppButton.vue';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import { uploadUrl } from '@/utils/urls.js';
import { photoCountLabel } from '@/utils/photoCount.js';
import type { ItemFolder } from '@/types/Types.js';

const router = useRouter();
const notif = useNotificationStore();

const isDragging = ref(false);
const isWorking = ref(false);
const isPublishing = ref(false);
const progress = ref('');
const error = ref<string | null>(null);
const claudeReady = ref(false);
const auctions = ref<ItemFolder[]>([]);
const ungroupedPhotoIds = ref<string[]>([]);
const submitted = ref(false);

onMounted(async () => {
  try {
    claudeReady.value = (await itemsApi.claudeStatus()).configured;
  } catch {
    claudeReady.value = false;
  }
});

const readyAuctions = computed(() => auctions.value.filter((item) =>
  Boolean(item.listingTitle?.trim() && item.description?.trim() && item.listingPrice && item.photoIds.length),
));

function isPhoto(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|gif|heic|heif|avif)$/i.test(file.name);
}

async function handleFiles(files: FileList | File[]) {
  const arr = Array.from(files).filter(isPhoto);
  if (!arr.length) {
    notif.add('W tym folderze nie ma zdjęć JPG, PNG, WEBP ani HEIC.', 'error');
    return;
  }
  if (arr.length > 60) {
    notif.add('Maksymalnie 60 zdjęć w jednej partii.', 'error');
    return;
  }

  isWorking.value = true;
  submitted.value = false;
  error.value = null;
  auctions.value = [];
  ungroupedPhotoIds.value = [];
  progress.value = 'Wysyłam zdjęcia...';

  try {
    const fileIds: string[] = [];
    for (let i = 0; i < arr.length; i += 10) {
      const res = await uploadApi.uploadBulk(arr.slice(i, i + 10));
      fileIds.push(...res.fileIds);
    }

    progress.value = 'Rozdzielam przedmioty i przygotowuję aukcje...';
    const result = await itemsApi.fastPrepare(fileIds);
    auctions.value = result.items;
    ungroupedPhotoIds.value = result.ungroupedPhotoIds;
    if (result.items.length === 0) {
      error.value = result.batch.groupingError || 'Nie udało się przygotować aukcji.';
    }
  } catch (e) {
    error.value = (e as Error).message;
    notif.add(error.value, 'error');
  } finally {
    isWorking.value = false;
    progress.value = '';
  }
}

function onDrop(e: DragEvent) {
  isDragging.value = false;
  if (e.dataTransfer?.files?.length) handleFiles(e.dataTransfer.files);
}

function onFolderPicked(e: Event) {
  const input = e.target as HTMLInputElement;
  if (input.files?.length) handleFiles(input.files);
  input.value = '';
}

async function submitAuctions() {
  if (!readyAuctions.value.length) return;
  isPublishing.value = true;
  error.value = null;
  try {
    auctions.value = await itemsApi.publishReady(readyAuctions.value.map((item) => item.id));
    submitted.value = true;
    const published = auctions.value.some((item) =>
      item.olxPublishStatus === 'published'
      || item.allegroPublishStatus === 'published'
      || item.vintedPublishStatus === 'published',
    );
    notif.add(
      published
        ? 'Wystawiono aukcje na połączonych kontach.'
        : 'Aukcje są gotowe, ale żadne konto marketplace nie jest połączone.',
      published ? 'success' : 'info',
    );
  } catch (e) {
    error.value = (e as Error).message;
    notif.add(error.value, 'error');
  } finally {
    isPublishing.value = false;
  }
}

function publishLabel(item: ItemFolder): string {
  const parts = [
    item.olxPublishStatus === 'published' ? 'OLX' : null,
    item.allegroPublishStatus === 'published' ? 'Allegro' : null,
    item.vintedPublishStatus === 'published' ? 'Vinted' : null,
  ].filter(Boolean);
  if (parts.length) return `Wystawione: ${parts.join(', ')}`;
  if (submitted.value) return 'Nie wystawiono — brak połączonego konta albo publikacja się nie udała.';
  return 'Gotowe do wystawienia';
}
</script>

<template>
  <div class="page">
    <div class="header">
      <div>
        <h1>Szybkie wystawianie</h1>
        <p class="sub">Wrzuć zdjęcia różnych rzeczy. Nie musisz pisać, ile jest przedmiotów. Aplikacja sama je rozdzieli i przygotuje aukcje.</p>
      </div>
      <AppButton variant="ghost" @click="router.push('/dashboard')">← Dashboard</AppButton>
    </div>

    <p v-if="!claudeReady" class="notice">
      Brak klucza Claude. Dodaj go w
      <button class="link" @click="router.push('/settings')">Ustawieniach</button>,
      inaczej zdjęcia nie zostaną rozdzielone.
    </p>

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
      <div class="drop-label">
        <span style="font-size:36px">📷</span>
        <span>Przeciągnij zdjęcia albo kliknij, aby wybrać pliki</span>
        <span class="hint">Do 60 zdjęć. Po wrzuceniu aukcje przygotują się same.</span>
      </div>
    </div>

    <div class="folder-row">
      <p class="hint">Albo wrzuć zdjęcia do folderu na swoim komputerze i wskaż ten folder tutaj.</p>
      <input
        ref="folderInput"
        type="file"
        multiple
        webkitdirectory
        class="hidden"
        @change="onFolderPicked"
      />
      <AppButton variant="secondary" :disabled="isWorking" @click="($refs.folderInput as HTMLInputElement).click()">
        Wybierz folder z komputera
      </AppButton>
    </div>

    <LoadingSpinner v-if="isWorking" :label="progress || 'Przygotowuję aukcje...'" />
    <p v-if="error" class="notice">{{ error }}</p>

    <section v-if="auctions.length" class="results">
      <div class="results-head">
        <div>
          <h2>Gotowe aukcje</h2>
          <p class="hint">{{ readyAuctions.length }} z {{ auctions.length }} ma tytuł, opis, cenę i zdjęcia.</p>
        </div>
        <AppButton
          :loading="isPublishing"
          :disabled="readyAuctions.length === 0 || isWorking"
          @click="submitAuctions"
        >
          Wystaw wszystkie
        </AppButton>
      </div>

      <article v-for="item in auctions" :key="item.id" class="auction">
        <img v-if="item.photoIds[0]" :src="uploadUrl(item.photoIds[0])" class="cover" />
        <div>
          <strong>{{ item.listingTitle || item.name }}</strong>
          <p class="meta">{{ item.listingPrice == null ? 'Brak ceny' : `${item.listingPrice} PLN` }} · {{ photoCountLabel(item.photoIds.length) }}</p>
          <p class="desc">{{ item.description || item.draftNote || 'Brak opisu.' }}</p>
          <p class="meta">{{ publishLabel(item) }}</p>
          <p v-if="item.priceNote" class="meta">{{ item.priceNote }}</p>
        </div>
      </article>

      <p v-if="ungroupedPhotoIds.length" class="hint">
        {{ ungroupedPhotoIds.length }} zdjęć nie trafiło do żadnej aukcji.
      </p>
    </section>
  </div>
</template>

<style scoped>
.page { max-width: 1000px; margin: 0 auto; padding: 32px 20px; display: flex; flex-direction: column; gap: 20px; }
.header { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; }
h1 { font-size: 28px; font-weight: 700; margin: 0; }
h2 { font-size: 20px; margin: 0; }
.sub, .hint, .meta { color: #6b7280; font-size: 14px; }
.folder-row { display: flex; justify-content: space-between; gap: 12px; align-items: center; background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 14px 16px; }
.drop-zone { border: 2px dashed #d1d5db; border-radius: 12px; padding: 36px; display: flex; justify-content: center; cursor: pointer; background: #fff; }
.drop-zone--active { border-color: #7c3aed; background: #f5f3ff; }
.drop-label { display: flex; flex-direction: column; align-items: center; gap: 8px; color: #6b7280; text-align: center; }
.hidden { display: none; }
.notice { background: #fff7ed; border: 1px solid #fed7aa; color: #9a3412; border-radius: 10px; padding: 12px 14px; font-size: 14px; }
.link { border: 0; background: none; color: #7c3aed; cursor: pointer; padding: 0; font: inherit; text-decoration: underline; }
.results { background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 16px; display: flex; flex-direction: column; gap: 12px; }
.results-head { display: flex; justify-content: space-between; gap: 12px; align-items: center; }
.auction { display: grid; grid-template-columns: 120px 1fr; gap: 14px; border-top: 1px solid #f3f4f6; padding-top: 12px; }
.cover { width: 120px; height: 120px; object-fit: cover; border-radius: 10px; }
.desc { margin: 6px 0; white-space: pre-wrap; font-size: 14px; }
</style>
