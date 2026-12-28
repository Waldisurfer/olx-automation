import { Router } from 'express';
import { z } from 'zod';
import { claudeStatus, saveClaudeKey } from '../services/claudeKeyStore.js';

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
