<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import type { ItemFolder } from '@/types/Types.js';
import { uploadUrl } from '@/utils/urls.js';
import { photoCountLabel } from '@/utils/photoCount.js';

const props = defineProps<{ item: ItemFolder }>();
const router = useRouter();

const thumbUrl = computed(() => (props.item.photoIds[0] ? uploadUrl(props.item.photoIds[0]) : null));
</script>

<template>
  <div class="card" @click="router.push(`/items/${item.id}`)">
    <div class="thumb">
      <img v-if="thumbUrl" :src="thumbUrl" :alt="item.name" />
      <div v-else class="no-thumb">📁</div>
    </div>
    <div class="body">
      <h3 class="title">{{ item.name }}</h3>
      <p class="meta">{{ item.itemType || 'Przedmiot' }} · {{ photoCountLabel(item.photoIds.length) }}</p>
      <p v-if="item.missingShots.length" class="missing">Brakuje {{ item.missingShots.length }} ujęć</p>
    </div>
  </div>
</template>

<style scoped>
.card { background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; overflow: hidden; cursor: pointer; }
.card:hover { border-color: #c4b5fd; }
.thumb { height: 140px; background: #f3f4f6; }
.thumb img { width: 100%; height: 140px; object-fit: cover; display: block; }
.no-thumb { height: 140px; display: flex; align-items: center; justify-content: center; font-size: 32px; }
.body { padding: 12px; }
.title { font-size: 15px; font-weight: 700; margin: 0 0 4px; }
.meta { margin: 0; font-size: 12px; color: #6b7280; }
.missing { margin: 6px 0 0; font-size: 12px; color: #b45309; }
</style>
