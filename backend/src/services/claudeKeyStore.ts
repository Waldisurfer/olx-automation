import { readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { config } from '../config/AppConfig.js';
import { claudeKeyConfigured } from './fastAuction.js';

const envPath = join(dirname(fileURLToPath(import.meta.url)), '../../../.env');

export function claudeStatus(): { configured: boolean } {
  return { configured: claudeKeyConfigured(config.anthropic.apiKey) };
}

export function saveClaudeKey(apiKey: string): { configured: boolean } {
  const key = apiKey.trim();
  if (!claudeKeyConfigured(key)) {
    throw Object.assign(new Error('Wklej klucz Claude API.'), { status: 400 });
  }

  let current = '';
  try {
    current = readFileSync(envPath, 'utf8');
  } catch {
    current = '';
  }

  const line = `ANTHROPIC_API_KEY=${key}`;
  const next = /^ANTHROPIC_API_KEY=.*$/m.test(current)
    ? current.replace(/^ANTHROPIC_API_KEY=.*$/m, line)
    : `${current.replace(/\s*$/, '')}\n${line}\n`;
  writeFileSync(envPath, next.endsWith('\n') ? next : `${next}\n`);
  config.anthropic.apiKey = key;
  process.env.ANTHROPIC_API_KEY = key;
  return claudeStatus();
}
