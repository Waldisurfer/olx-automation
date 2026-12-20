import { Router } from 'express';
import { IntakeService } from '../services/IntakeService.js';
import type { AuthRequest } from '../middleware/authMiddleware.js';

export const saleRouter = Router();

saleRouter.get('/', async (req: AuthRequest, res, next) => {
  try {
    res.json(await IntakeService.listSales({ userId: req.userId, sessionId: req.sessionId }));
  } catch (err) {
    next(err);
  }
});
