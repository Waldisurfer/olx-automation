<script setup lang="ts">
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import type { ItemFolder, ShippingAdvice } from '@/types/Types.js';
import { SHIPPING_LABELS } from '@/types/Types.js';
import { uploadUrl } from '@/utils/urls.js';
import { photoCountLabel } from '@/utils/photoCount.js';

const props = defineProps<{ item: ItemFolder }>();
const router = useRouter();

const thumbUrl = computed(() => (props.item.photoIds[0] ? uploadUrl(props.item.photoIds[0]) : null));
const shippingLabel = computed(() => {
  const choice: ShippingAdvice | null = props.item.shippingOverridden && props.item.shippingChoice
    ? props.item.shippingChoice
    : props.item.shippingAdvice;
  return choice ? SHIPPING_LABELS[choice] : null;
});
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
      <p v-if="item.status === 'sold'" class="sold">Sprzedane{{ item.salePrice != null ? ` · ${item.salePrice} PLN` : '' }}</p>
      <p v-else-if="item.listingPrice != null" class="price">{{ item.listingPrice }} PLN</p>
      <p v-if="shippingLabel" class="meta">{{ shippingLabel }}</p>
      <p v-if="item.status !== 'sold' && item.nextPriceDropDate" class="meta">Obniżka: {{ new Date(item.nextPriceDropDate).toLocaleDateString('pl-PL') }}</p>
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
.price { margin: 6px 0 0; font-size: 14px; font-weight: 700; color: #6d28d9; }
.sold { margin: 6px 0 0; font-size: 14px; font-weight: 700; color: #047857; }
.missing { margin: 6px 0 0; font-size: 12px; color: #b45309; }
</style>
