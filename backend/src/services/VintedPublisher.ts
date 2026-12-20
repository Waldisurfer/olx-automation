import type { Browser, Page } from 'playwright';
import { config } from '../config/AppConfig.js';
import type { ItemFolder } from '../types/Item.types.js';
import { ImageStorageService } from './ImageStorageService.js';
import { ItemFolderService } from './ItemFolderService.js';
import { VintedSessionService, hasSavedVintedSession, vintedSessionPath } from './VintedSessionService.js';
import {
  VINTED_NEEDS_LOGIN,
  isVintedLoginWall,
  localPhotoPaths,
  mapItemToVintedForm,
  parseVintedListingRef,
  vintedEditListingUrl,
  vintedErrorMessage,
  vintedNewListingUrl,
  type VintedFormFields,
} from './vintedListing.js';

async function launchBrowser(): Promise<Browser> {
  const { chromium } = await import('playwright');
  try {
    return await chromium.launch({
      headless: true,
      channel: 'chrome',
      args: ['--disable-dev-shm-usage'],
    });
  } catch {
    return await chromium.launch({
      headless: true,
      args: ['--disable-dev-shm-usage'],
    });
  }
}

async function pageSnapshot(page: Page): Promise<{ url: string; bodyText: string }> {
  const bodyText = await page.locator('body').innerText().catch(() => '');
  return { url: page.url(), bodyText };
}

async function assertLoggedIn(page: Page): Promise<void> {
  const snapshot = await pageSnapshot(page);
  if (isVintedLoginWall(snapshot)) {
    throw new Error(VINTED_NEEDS_LOGIN);
  }
}

async function fillFirstVisible(
  page: Page,
  selectors: string[],
  value: string,
): Promise<boolean> {
  for (const selector of selectors) {
    const locator = page.locator(selector).first();
    if (await locator.count() === 0) continue;
    if (!(await locator.isVisible().catch(() => false))) continue;
    await locator.fill(value);
    return true;
  }
  return false;
}

async function clickByText(page: Page, labels: string[]): Promise<boolean> {
  for (const label of labels) {
    const option = page.getByText(label, { exact: false }).first();
    if (await option.count() === 0) continue;
    if (!(await option.isVisible().catch(() => false))) continue;
    await option.click({ timeout: 3000 }).catch(() => undefined);
    return true;
  }
  return false;
}

async function uploadPhotos(page: Page, photoPaths: string[]): Promise<void> {
  const input = page.locator('input[type="file"]').first();
  await input.waitFor({ state: 'attached', timeout: 20000 });
  await input.setInputFiles(photoPaths);
}

async function fillListingForm(page: Page, fields: VintedFormFields): Promise<void> {
  await uploadPhotos(page, fields.photoPaths);

  const titleFilled = await fillFirstVisible(page, [
    '[data-testid="title--input"]',
    'input[name="title"]',
    '#title',
    'input[placeholder*="Tytuł" i]',
    'input[placeholder*="Title" i]',
  ], fields.title);
  if (!titleFilled) {
    const byLabel = page.getByLabel(/tytuł|title/i).first();
    if (await byLabel.count()) await byLabel.fill(fields.title);
    else throw new Error('Nie znaleziono pola tytułu na formularzu Vinted.');
  }

  const descriptionFilled = await fillFirstVisible(page, [
    '[data-testid="description--input"]',
    'textarea[name="description"]',
    '#description',
    'textarea[placeholder*="Opis" i]',
    'textarea[placeholder*="Describe" i]',
  ], fields.description);
  if (!descriptionFilled) {
    const byLabel = page.getByLabel(/opis|description/i).first();
    if (await byLabel.count()) await byLabel.fill(fields.description);
    else throw new Error('Nie znaleziono pola opisu na formularzu Vinted.');
  }

  await clickByText(page, fields.categoryHints);
  await clickByText(page, [fields.brandFallback, 'No brand', 'Bez marki']);
  await clickByText(page, fields.conditionLabels);

  const priceFilled = await fillFirstVisible(page, [
    '[data-testid="price-input--input"]',
    'input[name="price"]',
    '#price',
    'input[placeholder*="Cena" i]',
    'input[placeholder*="Price" i]',
  ], fields.priceText);
  if (!priceFilled) {
    const byLabel = page.getByLabel(/cena|price/i).first();
    if (await byLabel.count()) await byLabel.fill(fields.priceText);
    else throw new Error('Nie znaleziono pola ceny na formularzu Vinted.');
  }

  if (fields.wantsPickup) {
    await clickByText(page, ['Odbiór osobisty', 'Tylko odbiór', 'Personal pickup', 'Pickup']);
  }
  if (fields.wantsShipping) {
    await clickByText(page, ['Wysyłka', 'Shipping']);
    await clickByText(page, fields.parcelLabels);
  } else {
    const pickupChosen = await clickByText(page, ['Odbiór osobisty', 'Tylko odbiór', 'Personal pickup']);
    if (!pickupChosen) await clickByText(page, fields.parcelLabels);
  }
}

async function submitListing(page: Page): Promise<void> {
  const submit = page.locator([
    '[data-testid="upload-form-save-button"]',
    'button[type="submit"]',
    'button:has-text("Dodaj")',
    'button:has-text("Wystaw")',
    'button:has-text("Upload")',
    'button:has-text("Zapisz")',
  ].join(', ')).first();
  await submit.waitFor({ state: 'visible', timeout: 15000 });
  await submit.click();
}

async function waitForPublishedListing(page: Page): Promise<{ id: string; url: string }> {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    await assertLoggedIn(page);
    const parsed = parseVintedListingRef(page.url(), config.vinted.baseUrl);
    if (parsed && !page.url().includes('/items/new') && !page.url().includes('/edit')) {
      return parsed;
    }
    const href = await page.locator('a[href*="/items/"]').first().getAttribute('href').catch(() => null);
    const fromLink = parseVintedListingRef(href, config.vinted.baseUrl);
    if (fromLink && href && !href.includes('/items/new')) {
      return fromLink;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  const snapshot = await pageSnapshot(page);
  const visibleError = snapshot.bodyText
    .split('\n')
    .map((line) => line.trim())
    .find((line) => /(błąd|error|wymagane|required|nie można|can't|cannot)/i.test(line));
  throw new Error(visibleError || 'Vinted nie pokazało opublikowanego ogłoszenia.');
}

async function withLoggedInPage<T>(run: (page: Page) => Promise<T>): Promise<T> {
  if (!hasSavedVintedSession()) {
    throw new Error(VINTED_NEEDS_LOGIN);
  }

  const browser = await launchBrowser();
  try {
    const context = await browser.newContext({ storageState: vintedSessionPath() });
    const page = await context.newPage();
    return await run(page);
  } finally {
    await browser.close().catch(() => undefined);
  }
}

function photoPathsForItem(item: ItemFolder): string[] {
  return localPhotoPaths(item.photoIds, ImageStorageService.uploadsDir(), ItemFolderService.folderPath(item.id));
}

export const VintedPublisher = {
  photoPathsForItem,

  async createListing(item: ItemFolder, photoPaths = photoPathsForItem(item)): Promise<{ id: string; url: string | null }> {
    const fields = mapItemToVintedForm(item, photoPaths);
    return withLoggedInPage(async (page) => {
      await page.goto(vintedNewListingUrl(config.vinted.baseUrl), { waitUntil: 'domcontentloaded', timeout: 45000 });
      await assertLoggedIn(page);
      await fillListingForm(page, fields);
      await submitListing(page);
      const published = await waitForPublishedListing(page);
      return { id: published.id, url: published.url };
    });
  },

  async updateListing(item: ItemFolder, photoPaths = photoPathsForItem(item)): Promise<void> {
    if (!item.vintedListingId) return;
    const fields = mapItemToVintedForm(item, photoPaths);
    await withLoggedInPage(async (page) => {
      await page.goto(vintedEditListingUrl(item.vintedListingId!, config.vinted.baseUrl), {
        waitUntil: 'domcontentloaded',
        timeout: 45000,
      });
      await assertLoggedIn(page);
      await fillListingForm(page, fields);
      await submitListing(page);
      await page.waitForLoadState('domcontentloaded').catch(() => undefined);
      await assertLoggedIn(page);
      const parsed = parseVintedListingRef(page.url(), config.vinted.baseUrl);
      if (!parsed) {
        throw new Error('Vinted nie potwierdziło aktualizacji ogłoszenia.');
      }
    });
  },

  async updatePrice(listingId: string, price: number): Promise<void> {
    if (!Number.isFinite(price) || price <= 0) {
      throw new Error('Nieprawidłowa cena do aktualizacji na Vinted.');
    }
    await withLoggedInPage(async (page) => {
      await page.goto(vintedEditListingUrl(listingId, config.vinted.baseUrl), {
        waitUntil: 'domcontentloaded',
        timeout: 45000,
      });
      await assertLoggedIn(page);
      const priceText = Number.isInteger(price) ? String(price) : price.toFixed(2).replace('.', ',');
      const filled = await fillFirstVisible(page, [
        '[data-testid="price-input--input"]',
        'input[name="price"]',
        '#price',
      ], priceText);
      if (!filled) {
        const byLabel = page.getByLabel(/cena|price/i).first();
        if (await byLabel.count()) await byLabel.fill(priceText);
        else throw new Error('Nie znaleziono pola ceny przy aktualizacji ogłoszenia Vinted.');
      }
      await submitListing(page);
      await page.waitForLoadState('domcontentloaded').catch(() => undefined);
      await assertLoggedIn(page);
    });
  },

  errorMessage: vintedErrorMessage,
  sessionStatus: () => VintedSessionService.getStatus(),
};
