import { Router } from 'express';
import { z } from 'zod';
import { IntakeService } from '../services/IntakeService.js';
import type { AuthRequest } from '../middleware/authMiddleware.js';

export const intakeRouter = Router();

intakeRouter.post('/fast', async (req: AuthRequest, res, next) => {
  try {
    const { fileIds } = z.object({
      fileIds: z.array(z.string().uuid()).min(1).max(60),
    }).parse(req.body);
    const result = await IntakeService.fastPrepare(fileIds, { userId: req.userId, sessionId: req.sessionId });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

intakeRouter.post('/publish', async (req: AuthRequest, res, next) => {
  try {
    const { itemIds } = z.object({
      itemIds: z.array(z.string().uuid()).min(1).max(60),
    }).parse(req.body);
    const items = await IntakeService.publishReady(itemIds, { userId: req.userId, sessionId: req.sessionId });
    res.json({ items });
  } catch (err) {
    next(err);
  }
});

intakeRouter.post('/', async (req: AuthRequest, res, next) => {
  try {
    const { fileIds } = z.object({
      fileIds: z.array(z.string().uuid()).min(1).max(60),
    }).parse(req.body);
    const result = await IntakeService.process(fileIds, { userId: req.userId, sessionId: req.sessionId });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

intakeRouter.get('/latest', async (req: AuthRequest, res, next) => {
  try {
    res.json(await IntakeService.latestBatch({ userId: req.userId, sessionId: req.sessionId }));
  } catch (err) {
    next(err);
  }
});
