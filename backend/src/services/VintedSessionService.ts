import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config/AppConfig.js';
import { VINTED_NEEDS_LOGIN, isVintedLoginUrl } from './vintedListing.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_SESSION_PATH = join(__dirname, '../../data/vinted/storage-state.json');
const LOGIN_WAIT_MS = 3 * 60 * 1000;

export interface VintedSessionStatus {
  connected: boolean;
  credentialsConfigured: boolean;
  reason?: string;
}

interface StorageStateFile {
  cookies?: Array<{ name?: string; value?: string }>;
}

let loginInProgress = false;

export function vintedSessionPath(): string {
  const override = process.env.VINTED_STORAGE_STATE?.trim();
  return override || DEFAULT_SESSION_PATH;
}

function readStorageState(): StorageStateFile | null {
  const path = vintedSessionPath();
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf-8')) as StorageStateFile;
  } catch {
    return null;
  }
}

export function hasSavedVintedSession(): boolean {
  const state = readStorageState();
  if (!state || !Array.isArray(state.cookies) || state.cookies.length === 0) return false;
  return state.cookies.some((cookie) => Boolean(cookie?.name && cookie?.value));
}

function cookieLooksLoggedIn(cookies: Array<{ name: string; value: string }>): boolean {
  return cookies.some((cookie) => {
    const name = cookie.name.toLowerCase();
    return Boolean(cookie.value) && (
      name === 'access_token_web'
      || name === 'refresh_token_web'
      || name.includes('access_token')
    );
  });
}

async function launchBrowser(headless: boolean) {
  const { chromium } = await import('playwright');
  try {
    return await chromium.launch({
      headless,
      channel: 'chrome',
      args: ['--disable-dev-shm-usage'],
    });
  } catch {
    return await chromium.launch({
      headless,
      args: ['--disable-dev-shm-usage'],
    });
  }
}

export const VintedSessionService = {
  getStatus(): VintedSessionStatus {
    if (hasSavedVintedSession()) {
      return { connected: true, credentialsConfigured: true };
    }
    return {
      connected: false,
      credentialsConfigured: false,
      reason: VINTED_NEEDS_LOGIN,
    };
  },

  sessionPath(): string {
    return vintedSessionPath();
  },

  disconnect(): void {
    const path = vintedSessionPath();
    if (existsSync(path)) unlinkSync(path);
  },

  async completeSellerLogin(): Promise<VintedSessionStatus> {
    if (loginInProgress) {
      throw Object.assign(new Error('Logowanie do Vinted już trwa. Dokończ je w otwartym oknie przeglądarki.'), { status: 409 });
    }
    if (!process.env.DISPLAY && process.platform !== 'darwin' && process.platform !== 'win32') {
      throw Object.assign(
        new Error('Brak ekranu do logowania. Zaloguj się na Vinted na komputerze z przeglądarką i zapisz sesję, potem spróbuj ponownie.'),
        { status: 400 },
      );
    }

    loginInProgress = true;
    const browser = await launchBrowser(false);
    try {
      const context = await browser.newContext();
      const page = await context.newPage();
      await page.goto(`${config.vinted.baseUrl}/member/login`, { waitUntil: 'domcontentloaded', timeout: 45000 });

      const deadline = Date.now() + LOGIN_WAIT_MS;
      while (Date.now() < deadline) {
        const cookies = await context.cookies();
        const url = page.url();
        if (cookieLooksLoggedIn(cookies) && !isVintedLoginUrl(url)) {
          const path = vintedSessionPath();
          mkdirSync(dirname(path), { recursive: true });
          const state = await context.storageState();
          writeFileSync(path, `${JSON.stringify(state, null, 2)}\n`, 'utf-8');
          return this.getStatus();
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      throw Object.assign(new Error(VINTED_NEEDS_LOGIN), { status: 400 });
    } finally {
      loginInProgress = false;
      await browser.close().catch(() => undefined);
    }
  },
};
