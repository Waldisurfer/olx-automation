<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { itemsApi } from '@/api/itemsApi.js';
import { useNotificationStore } from '@/stores/useNotificationStore.js';
import AppButton from '@/components/common/AppButton.vue';
import LoadingSpinner from '@/components/common/LoadingSpinner.vue';
import { MARKETPLACE_LABELS, type ItemSale } from '@/types/Types.js';

const router = useRouter();
const notif = useNotificationStore();
const sales = ref<ItemSale[]>([]);
const total = ref(0);
const isLoading = ref(true);

async function load() {
  isLoading.value = true;
  try {
    const ledger = await itemsApi.sales();
    sales.value = ledger.sales;
    total.value = ledger.total;
  } catch (e) {
    notif.add((e as Error).message, 'error');
  } finally {
    isLoading.value = false;
  }
}

onMounted(load);

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'data nieznana';
  return date.toLocaleDateString('pl-PL');
}

function marketplaceLabel(sale: ItemSale): string {
  return sale.marketplace ? MARKETPLACE_LABELS[sale.marketplace] : '—';
}
</script>

<template>
  <div class="page">
    <div class="header">
      <div>
        <h1>Sprzedaże</h1>
        <p class="sub">Pieniądze z przedmiotów, które zajmowały miejsce.</p>
      </div>
      <AppButton variant="ghost" @click="router.push('/dashboard')">← Dashboard</AppButton>
    </div>

    <LoadingSpinner v-if="isLoading" label="Ładowanie sprzedaży..." />

    <template v-else>
      <section class="total-card">
        <p class="total-label">Łącznie zarobione</p>
        <p class="total-value">{{ total.toLocaleString('pl-PL') }} PLN</p>
      </section>

      <section v-if="sales.length" class="card">
        <table>
          <thead>
            <tr>
              <th>Data</th>
              <th>Przedmiot</th>
              <th>Cena</th>
              <th>Marketplace</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="sale in sales" :key="sale.id">
              <td>{{ formatDate(sale.soldAt) }}</td>
              <td>
                <button class="link" @click="router.push(`/items/${sale.itemId}`)">{{ sale.title }}</button>
              </td>
              <td>{{ sale.salePrice.toLocaleString('pl-PL') }} PLN</td>
              <td>{{ marketplaceLabel(sale) }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-else class="empty">
        <p>Nie ma jeszcze sprzedanych przedmiotów.</p>
        <p class="sub">Oznacz przedmiot jako sprzedany w jego folderze i potwierdź cenę.</p>
        <AppButton @click="router.push('/dashboard')">Wróć do folderów</AppButton>
      </section>
    </template>
  </div>
</template>

<style scoped>
.page { max-width: 900px; margin: 0 auto; padding: 32px 20px; display: flex; flex-direction: column; gap: 16px; }
.header { display: flex; justify-content: space-between; gap: 16px; }
h1 { margin: 0; font-size: 28px; }
.sub { color: #6b7280; font-size: 14px; margin: 4px 0 0; }
.total-card { background: #f3f0ff; border: 1px solid #ddd6fe; border-radius: 12px; padding: 16px; }
.total-label { margin: 0; color: #6d28d9; font-size: 13px; font-weight: 600; }
.total-value { margin: 6px 0 0; font-size: 28px; font-weight: 700; color: #5b21b6; }
.card { background: #fff; border: 1px solid #e5e7eb; border-radius: 12px; padding: 8px 0; overflow-x: auto; }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; padding: 12px 16px; font-size: 14px; border-bottom: 1px solid #f3f4f6; }
th { color: #6b7280; font-weight: 600; font-size: 12px; }
.link { background: none; border: none; padding: 0; color: #6d28d9; cursor: pointer; font: inherit; }
.empty { text-align: center; padding: 48px 20px; display: flex; flex-direction: column; align-items: center; gap: 10px; color: #6b7280; }
</style>
