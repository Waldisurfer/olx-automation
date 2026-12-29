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

  writeEnvValue('ANTHROPIC_API_KEY', key);
  config.anthropic.apiKey = key;
  process.env.ANTHROPIC_API_KEY = key;
  return claudeStatus();
}

export function olxAppStatus(): { configured: boolean } {
  return { configured: Boolean(config.olx.clientId && config.olx.clientSecret) };
}

export function saveOlxAppKeys(clientId: string, clientSecret: string): { configured: boolean } {
  const id = clientId.trim();
  const secret = clientSecret.trim();
  if (!id || !secret) {
    throw Object.assign(new Error('Wklej OLX_CLIENT_ID i OLX_CLIENT_SECRET z developer.olx.pl.'), { status: 400 });
  }
  writeEnvValue('OLX_CLIENT_ID', id);
  writeEnvValue('OLX_CLIENT_SECRET', secret);
  config.olx.clientId = id;
  config.olx.clientSecret = secret;
  process.env.OLX_CLIENT_ID = id;
  process.env.OLX_CLIENT_SECRET = secret;
  return olxAppStatus();
}

function writeEnvValue(name: string, value: string): void {
  let current = '';
  try {
    current = readFileSync(envPath, 'utf8');
  } catch {
    current = '';
  }
  const line = `${name}=${value}`;
  const pattern = new RegExp(`^${name}=.*$`, 'm');
  const next = pattern.test(current)
    ? current.replace(pattern, line)
    : `${current.replace(/\s*$/, '')}\n${line}\n`;
  writeFileSync(envPath, next.endsWith('\n') ? next : `${next}\n`);
}
