<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { itemsApi } from '@/api/itemsApi.js';
import { useItemsStore } from '@/stores/useItemsStore.js';
import { useNotificationStore } from '@/stores/useNotificationStore.js';
import AppButton from '@/components/common/AppButton.vue';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import { CONDITION_LABELS, MARKETPLACE_LABELS, QUALITY_ISSUE_LABELS, SHIPPING_LABELS, type Condition, type ItemFolder, type MarketplaceConnections, type MarketplacePublishStatus, type SaleMarketplace, type ShippingAdvice } from '@/types/Types.js';
import { uploadUrl } from '@/utils/urls.js';
import { photoCountLabel } from '@/utils/photoCount.js';

const route = useRoute();
const router = useRouter();
const store = useItemsStore();
const notif = useNotificationStore();

const item = ref<ItemFolder | null>(null);
const isLoading = ref(true);
const isUploading = ref(false);
const isResearching = ref(false);
const name = ref('');
const itemType = ref('');
const condition = ref<Condition | ''>('');
const listingPrice = ref('');
const listingTitle = ref('');
const description = ref('');
const shippingChoice = ref<ShippingAdvice | ''>('');
const salePrice = ref('');
const marketplace = ref<SaleMarketplace | ''>('');
const isMarkingSold = ref(false);
const isPublishing = ref(false);
const publishMessage = ref('');
const connections = ref<MarketplaceConnections | null>(null);
const moveTarget = ref<Record<string, string>>({});

const otherItems = computed(() => store.items.filter((entry) => entry.id !== item.value?.id));

async function load() {
  isLoading.value = true;
  try {
    await store.fetchAll();
    item.value = await itemsApi.getById(String(route.params.id));
    connections.value = await itemsApi.marketplaceStatus();
    name.value = item.value.name;
    itemType.value = item.value.itemType;
    condition.value = item.value.condition ?? '';
    listingPrice.value = item.value.listingPrice == null ? '' : String(item.value.listingPrice);
    listingTitle.value = item.value.listingTitle ?? '';
    description.value = item.value.description ?? '';
    shippingChoice.value = item.value.shippingChoice ?? item.value.shippingAdvice ?? '';
    salePrice.value = item.value.listingPrice == null ? '' : String(item.value.listingPrice);
    marketplace.value = item.value.marketplace ?? '';
    moveTarget.value = Object.fromEntries(item.value.photoIds.map((id) => [id, '']));
  } catch (e) {
    notif.add((e as Error).message, 'error');
    router.push('/dashboard');
  } finally {
    isLoading.value = false;
  }
}

onMounted(load);

async function saveMeta() {
  if (!item.value) return;
  try {
    item.value = await itemsApi.update(item.value.id, {
      name: name.value,
      itemType: itemType.value,
      condition: condition.value || null,
    });
    store.upsert(item.value);
    notif.add('Zapisano dane przedmiotu.', 'success');
  } catch (e) {
    notif.add((e as Error).message, 'error');
  }
}

async function researchPrice() {
  if (!item.value) return;
  isResearching.value = true;
  try {
    item.value = await itemsApi.research(item.value.id);
    store.upsert(item.value);
    listingPrice.value = item.value.listingPrice == null ? '' : String(item.value.listingPrice);
    listingTitle.value = item.value.listingTitle ?? '';
    description.value = item.value.description ?? '';
    shippingChoice.value = item.value.shippingChoice ?? item.value.shippingAdvice ?? '';
    if (item.value.status !== 'sold') {
      salePrice.value = item.value.listingPrice == null ? '' : String(item.value.listingPrice);
    }
    if (item.value.listingPrice == null) {
      notif.add(item.value.priceNote || 'Nie udało się ustalić ceny.', 'info');
    } else if (item.value.draftNote) {
      notif.add(item.value.draftNote, 'info');
    } else {
      notif.add('Zapisano cenę rynkową i szkic ogłoszenia.', 'success');
    }
  } catch (e) {
    notif.add((e as Error).message, 'error');
  } finally {
    isResearching.value = false;
  }
}

async function saveListing() {
  if (!item.value) return;
  const parsed = listingPrice.value.trim() === '' ? null : Number(listingPrice.value);
  if (parsed != null && (!Number.isFinite(parsed) || parsed <= 0)) {
    notif.add('Podaj cenę większą niż 0.', 'error');
    return;
  }
  try {
    item.value = await itemsApi.update(item.value.id, {
      listingPrice: parsed,
      listingTitle: listingTitle.value,
      description: description.value,
    });
    store.upsert(item.value);
    listingPrice.value = item.value.listingPrice == null ? '' : String(item.value.listingPrice);
    listingTitle.value = item.value.listingTitle ?? '';
    description.value = item.value.description ?? '';
    shippingChoice.value = item.value.shippingChoice ?? item.value.shippingAdvice ?? '';
    if (item.value.status !== 'sold') {
      salePrice.value = item.value.listingPrice == null ? '' : String(item.value.listingPrice);
    }
    notif.add('Zapisano cenę i szkic.', 'success');
  } catch (e) {
    notif.add((e as Error).message, 'error');
  }
}

function basisLabel(itemFolder: ItemFolder): string {
  if (itemFolder.priceBasis === 'sales') return 'Cena ze sprzedaży';
  if (itemFolder.priceBasis === 'asking') return 'Cena z ofert wywoławczych, nie ze sprzedaży';
  return 'Brak ustalonej ceny';
}

function windowLabel(itemFolder: ItemFolder): string {
  if (itemFolder.priceWindowDays === 30) return 'okno 30 dni';
  if (itemFolder.priceWindowDays === 90) return 'okno 90 dni';
  if (itemFolder.priceBasis === 'asking') return 'aktualne oferty';
  return 'brak okna';
}

function formatCompDate(value: string | null): string {
  if (!value) return 'data nieznana';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'data nieznana';
  return date.toLocaleDateString('pl-PL');
}

function formatDropDate(value: string | null): string {
  if (!value) return 'jeszcze nie ustawiono';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'jeszcze nie ustawiono';
  return date.toLocaleDateString('pl-PL');
}

async function saveShipping() {
  if (!item.value || !shippingChoice.value) return;
  try {
    item.value = await itemsApi.update(item.value.id, {
      shippingChoice: shippingChoice.value,
      shippingOverridden: shippingChoice.value !== item.value.shippingAdvice,
    });
    store.upsert(item.value);
    shippingChoice.value = item.value.shippingChoice ?? item.value.shippingAdvice ?? '';
    notif.add('Zapisano sposób sprzedaży.', 'success');
  } catch (e) {
    notif.add((e as Error).message, 'error');
  }
}

async function acceptSuggestedPrice() {
  if (!item.value) return;
  try {
    item.value = await itemsApi.update(item.value.id, { acceptSuggestedPrice: true });
    store.upsert(item.value);
    listingPrice.value = item.value.listingPrice == null ? '' : String(item.value.listingPrice);
    notif.add('Zaakceptowano sugerowaną cenę.', 'success');
  } catch (e) {
    notif.add((e as Error).message, 'error');
  }
}

async function acceptPickupOnly() {
  if (!item.value) return;
  try {
    item.value = await itemsApi.update(item.value.id, { acceptPickupOnly: true });
    store.upsert(item.value);
    shippingChoice.value = 'pickup';
    notif.add('Ustawiono sam odbiór osobisty.', 'success');
  } catch (e) {
    notif.add((e as Error).message, 'error');
  }
}

function publishStatusLabel(status: MarketplacePublishStatus | null, connected: boolean | undefined): string {
  if (status === 'published') return 'Opublikowane';
  if (status === 'failed') return 'Błąd publikacji';
  if (status === 'not_connected' || connected === false) return 'Nie połączono';
  return 'Jeszcze nie publikowano';
}

function marketplaceReason(
  connected: boolean | undefined,
  connectionReason: string | null | undefined,
  status: MarketplacePublishStatus | null,
  publishError: string | null,
  fallback: string,
): string {
  if (connected === false) return connectionReason || fallback;
  if (status === 'not_connected' || status === 'failed') return publishError || fallback;
  return '';
}

async function publishListing() {
  if (!item.value) return;
  isPublishing.value = true;
  publishMessage.value = '';
  try {
    item.value = await itemsApi.publish(item.value.id);
    store.upsert(item.value);
    connections.value = await itemsApi.marketplaceStatus();
    const olx = item.value.olxPublishStatus;
    const allegro = item.value.allegroPublishStatus;
    const vinted = item.value.vintedPublishStatus;
    if (olx === 'published' || allegro === 'published' || vinted === 'published') {
      publishMessage.value = 'Zakończono publikację na połączonych marketplace.';
      notif.add(publishMessage.value, 'success');
    } else if (olx === 'not_connected' && allegro === 'not_connected' && vinted === 'not_connected') {
      publishMessage.value = 'OLX, Allegro i Vinted nie są połączone. Ogłoszenie nie zostało opublikowane.';
      notif.add(publishMessage.value, 'info');
    } else {
      publishMessage.value = item.value.olxPublishError || item.value.allegroPublishError || item.value.vintedPublishError || 'Publikacja nie powiodła się.';
      notif.add(publishMessage.value, 'error');
    }
  } catch (e) {
    publishMessage.value = (e as Error).message;
    notif.add(publishMessage.value, 'error');
  } finally {
    isPublishing.value = false;
  }
}

async function markSold() {
  if (!item.value) return;
  const parsed = Number(salePrice.value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    notif.add('Potwierdź albo wpisz cenę sprzedaży w PLN.', 'error');
    return;
  }
  isMarkingSold.value = true;
  try {
    item.value = await itemsApi.markSold(item.value.id, {
      salePrice: parsed,
      marketplace: marketplace.value || null,
    });
    store.upsert(item.value);
    notif.add('Zapisano sprzedaż.', 'success');
  } catch (e) {
    notif.add((e as Error).message, 'error');
  } finally {
    isMarkingSold.value = false;
  }
}

async function addPhotos(files: FileList | null) {
  if (!item.value || !files?.length) return;
  isUploading.value = true;
  try {
    item.value = await itemsApi.addPhotos(item.value.id, Array.from(files));
    store.upsert(item.value);
    notif.add('Dodano zdjęcia do folderu.', 'success');
  } catch (e) {
    notif.add((e as Error).message, 'error');
  } finally {
    isUploading.value = false;
  }
}

async function movePhoto(photoId: string) {
  if (!item.value) return;
  const target = moveTarget.value[photoId];
  if (!target) return;
  try {
    const result = await itemsApi.assign({
      photoId,
      fromItemId: item.value.id,
      toItemId: target === 'new' ? 'new' : target,
      newItemName: target === 'new' ? 'Nowy przedmiot' : undefined,
    });
    store.setItems(result.items);
    if (target === 'new') {
      const created = result.items.find((entry) => entry.photoIds.includes(photoId));
      if (created) router.push(`/items/${created.id}`);
      return;
    }
    await load();
  } catch (e) {
    notif.add((e as Error).message, 'error');
  }
}

function qualityText(photoId: string): string {
  const quality = item.value?.photoQuality[photoId];
  if (!quality) return '';
  if (quality.note) return quality.note;
  return quality.issues.map((issue) => QUALITY_ISSUE_LABELS[issue]).join(', ');
}
</script>

<template>
  <div class="page">
    <LoadingSpinner v-if="isLoading" label="Ładowanie folderu..." />

    <template v-else-if="item">
      <div class="header">
        <div>
          <h1>{{ item.name }}</h1>
          <p class="sub">{{ item.itemType || 'Przedmiot' }} · {{ photoCountLabel(item.photoIds.length) }} · zalecane {{ item.recommendedPhotoCount }}</p>
        </div>
        <AppButton variant="ghost" @click="router.push('/dashboard')">← Dashboard</AppButton>
      </div>

      <section class="card">
        <h2>Rozpoznany przedmiot</h2>
        <div class="fields">
          <label>Nazwa <input v-model="name" /></label>
          <label>Rodzaj <input v-model="itemType" /></label>
          <label>Stan
            <select v-model="condition">
              <option value="">Nie oceniono</option>
              <option v-for="(label, key) in CONDITION_LABELS" :key="key" :value="key">{{ label }}</option>
            </select>
          </label>
        </div>
        <AppButton size="sm" @click="saveMeta">Zapisz</AppButton>
      </section>

      <section class="card">
        <div class="photos-head">
          <h2>Cena i szkic ogłoszenia</h2>
          <AppButton size="sm" :loading="isResearching" @click="researchPrice">Zbadaj cenę i napisz szkic</AppButton>
        </div>
        <p class="sub">Cena to średnia z rynku: nie maksimum i nie poniżej rynku, jeśli przedmiot da się sprzedać.</p>

        <div v-if="item.researchedAt" class="price-summary">
          <p><strong>Cena wystawienia:</strong> {{ item.listingPrice == null ? 'brak' : `${item.listingPrice} PLN` }}</p>
          <p><strong>Dolna granica:</strong> {{ item.floor == null ? 'brak' : `${item.floor} PLN` }}</p>
          <p><strong>Źródło ceny:</strong> {{ basisLabel(item) }} · {{ windowLabel(item) }}</p>
          <p v-if="item.priceNote" class="note">{{ item.priceNote }}</p>
        </div>
        <p v-else class="sub">Najpierw zbadaj cenę na podstawie podobnych ofert.</p>

        <div class="fields listing-fields">
          <label>Cena (PLN) <input v-model="listingPrice" inputmode="decimal" /></label>
          <label>Tytuł ogłoszenia <input v-model="listingTitle" maxlength="70" /></label>
        </div>
        <label class="draft-label">Opis
          <textarea v-model="description" rows="8" />
        </label>
        <p v-if="item.draftNote" class="note">{{ item.draftNote }}</p>
        <AppButton size="sm" variant="secondary" @click="saveListing">Zapisz cenę i szkic</AppButton>

        <div class="publish-box">
          <h3>Publikacja</h3>
          <p class="sub">Publikuje tytuł, opis, cenę, zdjęcia i radę o wysyłce na połączone konta OLX, Allegro i Vinted. Vinted wymaga zapisanej sesji po Twoim własnym logowaniu.</p>
          <div class="market-status">
            <div>
              <strong>OLX:</strong>
              {{ publishStatusLabel(item.olxPublishStatus, connections?.olx.connected) }}
              <span v-if="marketplaceReason(connections?.olx.connected, connections?.olx.reason, item.olxPublishStatus, item.olxPublishError, 'OLX nie jest połączone.')">
                — {{ marketplaceReason(connections?.olx.connected, connections?.olx.reason, item.olxPublishStatus, item.olxPublishError, 'OLX nie jest połączone.') }}
              </span>
              <a v-if="item.olxAdvertUrl" :href="item.olxAdvertUrl" target="_blank" rel="noreferrer">Otwórz ogłoszenie</a>
              <p v-if="item.olxPriceUpdateError" class="note">Lokalna obniżka została zapisana, ale aktualizacja ceny na OLX nie powiodła się: {{ item.olxPriceUpdateError }}</p>
            </div>
            <div>
              <strong>Allegro:</strong>
              {{ publishStatusLabel(item.allegroPublishStatus, connections?.allegro.connected) }}
              <span v-if="marketplaceReason(connections?.allegro.connected, connections?.allegro.reason, item.allegroPublishStatus, item.allegroPublishError, 'Allegro nie jest połączone.')">
                — {{ marketplaceReason(connections?.allegro.connected, connections?.allegro.reason, item.allegroPublishStatus, item.allegroPublishError, 'Allegro nie jest połączone.') }}
              </span>
              <a v-if="item.allegroOfferUrl" :href="item.allegroOfferUrl" target="_blank" rel="noreferrer">Otwórz ofertę</a>
              <p v-if="item.allegroPriceUpdateError" class="note">Lokalna obniżka została zapisana, ale aktualizacja ceny na Allegro nie powiodła się: {{ item.allegroPriceUpdateError }}</p>
            </div>
            <div>
              <strong>Vinted:</strong>
              {{ publishStatusLabel(item.vintedPublishStatus, connections?.vinted?.connected) }}
              <span v-if="marketplaceReason(connections?.vinted?.connected, connections?.vinted?.reason, item.vintedPublishStatus, item.vintedPublishError, 'Vinted wymaga logowania.')">
                — {{ marketplaceReason(connections?.vinted?.connected, connections?.vinted?.reason, item.vintedPublishStatus, item.vintedPublishError, 'Vinted wymaga logowania.') }}
              </span>
              <a v-if="item.vintedListingUrl" :href="item.vintedListingUrl" target="_blank" rel="noreferrer">Otwórz ogłoszenie</a>
              <p v-if="item.vintedPriceUpdateError" class="note">Lokalna obniżka została zapisana, ale aktualizacja ceny na Vinted nie powiodła się: {{ item.vintedPriceUpdateError }}</p>
            </div>
          </div>
          <p v-if="publishMessage" class="note">{{ publishMessage }}</p>
          <AppButton v-if="item.status !== 'sold'" size="sm" :loading="isPublishing" @click="publishListing">Publikuj na OLX, Allegro i Vinted</AppButton>
        </div>

        <div class="selling">
          <h3>Sprzedaż</h3>
          <p v-if="item.status !== 'sold'"><strong>Następna obniżka:</strong> {{ formatDropDate(item.nextPriceDropDate) }}</p>
          <p v-if="item.shippingAdvice">
            <strong>Rada:</strong> {{ SHIPPING_LABELS[item.shippingAdvice] }}
            <span v-if="item.shippingReason"> — {{ item.shippingReason }}</span>
          </p>
          <p v-else class="sub">Rada o wysyłce pojawi się po rozpoznaniu przedmiotu.</p>
          <label>Sposób sprzedaży
            <select v-model="shippingChoice">
              <option value="">Wybierz</option>
              <option value="shipping">Wysyłka</option>
              <option value="pickup">Odbiór osobisty</option>
              <option value="either">Wysyłka albo odbiór</option>
            </select>
          </label>
          <p v-if="item.shippingOverridden" class="sub">Wybrano ręcznie. Rada aplikacji: {{ item.shippingAdvice ? SHIPPING_LABELS[item.shippingAdvice] : 'brak' }}.</p>
          <AppButton size="sm" variant="secondary" @click="saveShipping">Zapisz sposób sprzedaży</AppButton>

          <div v-if="item.status === 'sold'" class="sold-box">
            <h3>Sprzedane</h3>
            <p><strong>Cena sprzedaży:</strong> {{ item.salePrice == null ? 'brak' : `${item.salePrice} PLN` }}</p>
            <p><strong>Data:</strong> {{ item.soldAt ? formatDropDate(item.soldAt) : 'brak' }}</p>
            <p><strong>Marketplace:</strong> {{ item.marketplace ? MARKETPLACE_LABELS[item.marketplace] : 'nie wybrano' }}</p>
          </div>
          <div v-else class="sold-box">
            <h3>Oznacz jako sprzedane</h3>
            <p class="sub">Cena jest wstępnie ustawiona na aktualną cenę wystawienia. Potwierdź ją albo popraw przed zapisaniem.</p>
            <label>Cena sprzedaży (PLN)
              <input v-model="salePrice" inputmode="decimal" />
            </label>
            <label>Marketplace
              <select v-model="marketplace">
                <option value="">Nie wybrano</option>
                <option value="olx">OLX</option>
                <option value="allegro">Allegro</option>
                <option value="vinted">Vinted</option>
                <option value="local">Lokalnie</option>
                <option value="other">Inne</option>
              </select>
            </label>
            <AppButton size="sm" :loading="isMarkingSold" @click="markSold">Potwierdź sprzedaż</AppButton>
          </div>

          <div v-if="item.needsDecision && item.status !== 'sold'" class="note decision">
            <p>{{ item.decisionNote }}</p>
            <div class="decision-actions">
              <AppButton v-if="item.suggestedPrice != null" size="sm" @click="acceptSuggestedPrice">
                Zaakceptuj {{ item.suggestedPrice }} PLN
              </AppButton>
              <AppButton size="sm" variant="secondary" @click="acceptPickupOnly">Tylko odbiór osobisty</AppButton>
            </div>
          </div>

          <div v-if="item.priceDropHistory?.length" class="history">
            <h3>Historia obniżek</h3>
            <ul>
              <li v-for="(entry, index) in item.priceDropHistory" :key="`${entry.droppedAt}-${index}`">
                {{ formatDropDate(entry.droppedAt) }}: {{ entry.oldPrice }} PLN → {{ entry.newPrice }} PLN
                <span v-if="entry.reason === 'floor_hold'"> (zatrzymano na dolnej granicy)</span>
                <span v-else-if="entry.reason === 'accepted_suggestion'"> (zaakceptowana sugestia)</span>
              </li>
            </ul>
          </div>
        </div>

        <div v-if="item.comps?.length" class="comps">
          <h3>Porównane oferty</h3>
          <ul>
            <li v-for="comp in item.comps" :key="comp.url">
              <a :href="comp.url" target="_blank" rel="noreferrer">{{ comp.title }}</a>
              — {{ comp.price }} PLN · {{ comp.kind === 'sold' ? 'sprzedane' : 'cena wywoławcza' }}
              · {{ formatCompDate(comp.date) }} · {{ comp.source }}
            </li>
          </ul>
        </div>
      </section>

      <section class="card">
        <h2>Jak fotografować</h2>
        <p class="sub">Zalecana liczba zdjęć: {{ item.recommendedPhotoCount }}</p>
        <ul class="shots">
          <li v-for="shot in item.shotList" :key="shot.id" :class="{ done: item.coveredShots.includes(shot.id) }">
            {{ shot.label }}
            <span v-if="item.coveredShots.includes(shot.id)"> — jest</span>
            <span v-else> — dodaj to ujęcie</span>
          </li>
        </ul>
        <div v-if="item.missingShots.length" class="missing">
          Brakujące ujęcia: {{ item.missingShots.map((s) => s.label).join(', ') }}.
        </div>
      </section>

      <section class="card">
        <div class="photos-head">
          <h2>Zdjęcia w folderze</h2>
          <label class="upload">
            Dodaj zdjęcia
            <input type="file" multiple accept="image/*" class="hidden" @change="addPhotos(($event.target as HTMLInputElement).files)" />
          </label>
        </div>
        <p v-if="isUploading" class="sub">Wysyłanie...</p>
        <div class="photos">
          <div v-for="id in item.photoIds" :key="id" class="photo">
            <img :src="uploadUrl(id)" :alt="item.name" />
            <p v-if="qualityText(id)" class="quality">{{ qualityText(id) }}</p>
            <div class="move">
              <select v-model="moveTarget[id]">
                <option value="">Przenieś...</option>
                <option v-for="other in otherItems" :key="other.id" :value="other.id">{{ other.name }}</option>
                <option value="new">Nowy przedmiot z tego zdjęcia</option>
              </select>
              <AppButton size="sm" variant="secondary" :disabled="!moveTarget[id]" @click="movePhoto(id)">OK</AppButton>
            </div>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.page { max-width: 900px; margin: 0 auto; padding: 32px 20px; display: flex; flex-direction: column; gap: 16px; }
.header { display: flex; justify-content: space-between; gap: 16px; }
h1 { margin: 0; font-size: 28px; }
h2 { margin: 0 0 10px; font-size: 18px; }
.sub { color: #6b7280; font-size: 14px; margin: 4px 0 0; }
.card { background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 16px; }
.fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px; margin-bottom: 12px; }
label { display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: #374151; }
input, select, textarea { border: 1px solid #d1d5db; border-radius: 8px; padding: 8px 10px; font: inherit; }
.listing-fields { margin-top: 12px; }
.draft-label { margin: 8px 0 12px; }
.price-summary p { margin: 4px 0; }
.note { background: #fff7ed; border: 1px solid #fed7aa; border-radius: 8px; padding: 10px; color: #9a3412; font-size: 14px; }
.comps { margin-top: 16px; }
.comps h3 { margin: 0 0 8px; font-size: 15px; }
.comps ul { margin: 0; padding-left: 18px; }
.comps li { margin: 6px 0; font-size: 14px; }
.comps a { color: #6d28d9; }
.publish-box { margin-top: 18px; display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.publish-box h3 { margin: 0; font-size: 15px; }
.market-status { width: 100%; display: flex; flex-direction: column; gap: 8px; font-size: 14px; }
.market-status a { margin-left: 8px; color: #6d28d9; }
.selling { margin-top: 18px; display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.selling h3 { margin: 8px 0 0; font-size: 15px; }
.selling p { margin: 0; }
.decision { width: 100%; }
.decision-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
.sold-box { width: 100%; display: flex; flex-direction: column; gap: 8px; align-items: flex-start; margin-top: 8px; }
.sold-box h3 { margin: 8px 0 0; font-size: 15px; }
.history { width: 100%; }
.history ul { margin: 0; padding-left: 18px; }
.history li { margin: 4px 0; font-size: 14px; }
.shots { margin: 0; padding-left: 18px; }
.shots li { margin: 4px 0; }
.shots li.done { color: #047857; }
.missing { margin-top: 10px; background: #fff7ed; border: 1px solid #fed7aa; border-radius: 8px; padding: 10px; color: #9a3412; font-size: 14px; }
.photos-head { display: flex; justify-content: space-between; align-items: center; }
.upload { background: #f3f0ff; color: #7c3aed; border-radius: 8px; padding: 8px 12px; cursor: pointer; font-weight: 600; }
.hidden { display: none; }
.photos { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; margin-top: 12px; }
.photo { min-width: 0; }
.photo img { width: 100%; height: 140px; object-fit: cover; border-radius: 8px; }
.quality { font-size: 12px; color: #b45309; margin: 6px 0; }
.move { display: flex; flex-direction: column; gap: 6px; margin-top: 8px; }
.move select { width: 100%; }
</style>
