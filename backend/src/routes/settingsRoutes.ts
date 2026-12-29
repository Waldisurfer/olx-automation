import { Router } from 'express';
import { z } from 'zod';
import { claudeStatus, olxAppStatus, saveClaudeKey, saveOlxAppKeys } from '../services/claudeKeyStore.js';

export const settingsRouter = Router();

settingsRouter.get('/claude', (_req, res) => {
  res.json(claudeStatus());
});

settingsRouter.put('/claude', (req, res, next) => {
  try {
    const { apiKey } = z.object({ apiKey: z.string().min(1).max(300) }).parse(req.body);
    res.json(saveClaudeKey(apiKey));
  } catch (err) {
    next(err);
  }
});

settingsRouter.get('/olx-app', (_req, res) => {
  res.json(olxAppStatus());
});

settingsRouter.put('/olx-app', (req, res, next) => {
  try {
    const body = z.object({
      clientId: z.string().min(1).max(200),
      clientSecret: z.string().min(1).max(300),
    }).parse(req.body);
    res.json(saveOlxAppKeys(body.clientId, body.clientSecret));
  } catch (err) {
    next(err);
  }
});
