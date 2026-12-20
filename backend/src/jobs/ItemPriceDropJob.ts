import cron from 'node-cron';
import { ItemFolderRepository } from '../db/repositories/ItemFolderRepository.js';
import { applyDueDrop } from '../services/itemSelling.js';
import { isDueForScheduledDrop } from '../services/itemPriceDrop.js';

export async function runDueItemPriceDrops(now: Date = new Date()): Promise<{ checked: number; dropped: number; held: number }> {
  const due = (await ItemFolderRepository.findDueForDrop()).filter((item) => isDueForScheduledDrop(item, now));
  let dropped = 0;
  let held = 0;

  for (const item of due) {
    try {
      const before = item.listingPrice;
      const updated = await applyDueDrop(item, now);
      if (updated.listingPrice != null && before != null && updated.listingPrice < before) dropped++;
      else if (updated.needsDecision) held++;
    } catch (err) {
      console.error(`[ItemPriceDropJob] Failed to process item ${item.id}:`, err);
    }
  }

  return { checked: due.length, dropped, held };
}

export function startItemPriceDropJob(): void {
  cron.schedule('0 */12 * * *', async () => {
    console.log('[ItemPriceDropJob] Checking item folders due for a price drop...');
    const result = await runDueItemPriceDrops();
    if (result.checked === 0) {
      console.log('[ItemPriceDropJob] No item folders due for a drop.');
      return;
    }
    console.log(`[ItemPriceDropJob] Done. Dropped ${result.dropped}, held at floor ${result.held}, checked ${result.checked}.`);
  });

  console.log('[ItemPriceDropJob] Scheduled (every 12h)');
}
