<script setup lang="ts">
import { onMounted, computed, ref } from 'vue';
import { useRouter } from 'vue-router';
import { useListingsStore } from '@/stores/useListingsStore.js';
import { useItemsStore } from '@/stores/useItemsStore.js';
import { itemsApi } from '@/api/itemsApi.js';
import ListingCard from '@/components/listing/ListingCard.vue';
import ItemFolderCard from '@/components/items/ItemFolderCard.vue';
import AppButton from '@/components/common/AppButton.vue';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import { uploadUrl } from '@/utils/urls.js';

const store = useListingsStore();
const itemsStore = useItemsStore();
const router = useRouter();
const earnedTotal = ref(0);

onMounted(() => {
  store.fetchAll();
  itemsStore.fetchAll();
  itemsApi.sales().then((ledger) => {
    earnedTotal.value = ledger.total;
  }).catch(() => {
    earnedTotal.value = 0;
  });
});

const active = computed(() => store.listings.filter((l) => l.status === 'active'));
const drafts = computed(() => store.listings.filter((l) => l.status === 'draft'));
const paused = computed(() => store.listings.filter((l) => l.status === 'paused'));
const sold = computed(() => store.listings.filter((l) => l.status === 'sold'));
const totalValue = computed(() => active.value.reduce((s, l) => s + l.price, 0));

function dropDateArrived(value: string | null): boolean {
  if (!value) return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime()) && date.getTime() <= Date.now();
}

const itemReminders = computed(() => itemsStore.items.filter((item) => {
  if (item.status === 'sold' || item.listingPrice == null) return false;
  if (item.needsDecision) return true;
  return dropDateArrived(item.nextPriceDropDate);
}));
</script>

<template>
  <div class="dashboard">
    <div class="header">
      <div>
        <h1>Moje ogłoszenia</h1>
        <p class="sub" v-if="active.length">{{ active.length }} aktywnych · {{ totalValue.toLocaleString('pl-PL') }} PLN łączna wartość</p>
      </div>
      <div class="header-actions">
        <AppButton variant="secondary" @click="router.push('/intake')">Wgraj wiele przedmiotów</AppButton>
        <AppButton @click="router.push('/listings/new')">+ Nowe ogłoszenie</AppButton>
      </div>
    </div>

    <section class="earnings">
      <div>
        <p class="earnings-label">Zarobione ze sprzedaży</p>
        <p class="earnings-value">{{ earnedTotal.toLocaleString('pl-PL') }} PLN</p>
      </div>
      <AppButton size="sm" variant="secondary" @click="router.push('/sales')">Zobacz sprzedaże</AppButton>
    </section>

    <section class="items-section">
      <div class="items-head">
        <h2 class="section-title">Foldery przedmiotów</h2>
        <AppButton size="sm" variant="secondary" @click="router.push('/intake')">Otwórz przyjmowanie zdjęć</AppButton>
      </div>
      <LoadingSpinner v-if="itemsStore.isLoading" label="Ładowanie folderów..." />
      <div v-else-if="itemsStore.items.length" class="grid">
        <ItemFolderCard v-for="item in itemsStore.items" :key="item.id" :item="item" />
      </div>
      <p v-else class="hint">Brak folderów. Wgraj zdjęcia wielu przedmiotów, aby je utworzyć.</p>
      <div v-if="itemsStore.ungroupedPhotoIds.length" class="ungrouped-box">
        <strong>Niepogrupowane zdjęcia ({{ itemsStore.ungroupedPhotoIds.length }})</strong>
        <p class="hint">Przypisz je do folderów na ekranie przyjmowania zdjęć.</p>
        <div class="ungrouped-thumbs">
          <img v-for="id in itemsStore.ungroupedPhotoIds" :key="id" :src="uploadUrl(id)" />
        </div>
        <AppButton size="sm" @click="router.push('/intake')">Przypisz zdjęcia</AppButton>
      </div>
    </section>

    <div v-if="itemReminders.length" class="reduction-alerts">
      <div class="reduction-title">Przypomnienie o przedmiotach</div>
      <div v-for="item in itemReminders" :key="item.id" class="reduction-item" @click="router.push(`/items/${item.id}`)">
        <span class="reduction-name">{{ item.name }}</span>
        <span class="reduction-meta">
          <template v-if="item.needsDecision || (item.floor != null && item.listingPrice != null && item.listingPrice <= item.floor)">
            {{ item.decisionNote || `Cena ${item.listingPrice} PLN jest na dolnej granicy. Potrzebna decyzja: odbiór, zestaw albo inna forma sprzedaży.` }}
          </template>
          <template v-else>
            Termin obniżki minął {{ item.nextPriceDropDate ? new Date(item.nextPriceDropDate).toLocaleDateString('pl-PL') : '' }}.
            Cena {{ item.listingPrice }} PLN.
          </template>
        </span>
      </div>
    </div>

    <!-- Price reduction alerts -->
    <div v-if="store.reductionsDue.length" class="reduction-alerts">
      <div class="reduction-title">🔔 Czas obniżyć cenę!</div>
      <div v-for="l in store.reductionsDue" :key="l.id" class="reduction-item" @click="router.push(`/listings/${l.id}`)">
        <span class="reduction-name">{{ l.title }}</span>
        <span class="reduction-meta">
          Termin minął {{ new Date(l.nextReductionAt!).toLocaleDateString('pl-PL') }} · obniż o {{ l.reductionPercent }}%
          ({{ Math.round(l.price * (1 - l.reductionPercent / 100)).toLocaleString('pl-PL') }} PLN)
        </span>
      </div>
    </div>

    <h2 class="section-title">Ogłoszenia</h2>
    <LoadingSpinner v-if="store.isLoading" label="Ładowanie..." />

    <template v-else-if="store.listings.length">
      <section v-if="active.length">
        <h2 class="section-title">Aktywne</h2>
        <div class="grid">
          <ListingCard v-for="l in active" :key="l.id" :listing="l" />
        </div>
      </section>

      <section v-if="drafts.length">
        <h2 class="section-title">Szkice</h2>
        <div class="grid">
          <ListingCard v-for="l in drafts" :key="l.id" :listing="l" />
        </div>
      </section>

      <section v-if="paused.length">
        <h2 class="section-title">Wstrzymane</h2>
        <div class="grid">
          <ListingCard v-for="l in paused" :key="l.id" :listing="l" />
        </div>
      </section>

      <section v-if="sold.length">
        <h2 class="section-title">Sprzedane</h2>
        <div class="grid">
          <ListingCard v-for="l in sold" :key="l.id" :listing="l" />
        </div>
      </section>
    </template>

    <div v-else class="empty">
      <p>Brak ogłoszeń. Zacznij od dodania pierwszego przedmiotu.</p>
      <AppButton @click="router.push('/listings/new')">+ Dodaj ogłoszenie</AppButton>
    </div>
  </div>
</template>

<style scoped>
.dashboard { max-width: 1000px; margin: 0 auto; padding: 32px 20px; }
.header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 28px; gap: 12px; }
.header-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.earnings { display: flex; justify-content: space-between; align-items: center; gap: 12px; background: #f3f0ff; border: 1px solid #ddd6fe; border-radius: 12px; padding: 16px; margin-bottom: 20px; }
.earnings-label { margin: 0; color: #6d28d9; font-size: 13px; font-weight: 600; }
.earnings-value { margin: 4px 0 0; font-size: 24px; font-weight: 700; color: #5b21b6; }
.items-section { margin-bottom: 28px; }
.items-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.hint { color: #6b7280; font-size: 14px; }
.ungrouped-box { margin-top: 16px; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; align-items: flex-start; gap: 8px; }
.ungrouped-thumbs { display: flex; gap: 8px; flex-wrap: wrap; }
.ungrouped-thumbs img { width: 64px; height: 64px; object-fit: cover; border-radius: 8px; }
h1 { font-size: 28px; font-weight: 700; }
.sub { color: #6b7280; font-size: 14px; margin-top: 4px; }
.section-title { font-size: 16px; font-weight: 600; color: #374151; margin: 24px 0 12px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 16px; }
.reduction-alerts { background: #fff7ed; border: 1px solid #fed7aa; border-radius: 12px; padding: 16px; margin-bottom: 20px; display: flex; flex-direction: column; gap: 10px; }
.reduction-title { font-weight: 700; font-size: 15px; color: #c2410c; }
.reduction-item { background: #fff; border: 1px solid #fed7aa; border-radius: 8px; padding: 10px 14px; cursor: pointer; display: flex; flex-direction: column; gap: 2px; transition: background 0.15s; }
.reduction-item:hover { background: #fef3c7; }
.reduction-name { font-size: 14px; font-weight: 600; color: #1f2937; }
.reduction-meta { font-size: 12px; color: #92400e; }
.empty { text-align: center; padding: 60px 20px; display: flex; flex-direction: column; align-items: center; gap: 16px; color: #9ca3af; }
</style>
