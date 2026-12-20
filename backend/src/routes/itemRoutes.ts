import { Router } from 'express';
import { z } from 'zod';
import { IntakeService } from '../services/IntakeService.js';
import { upload, ImageStorageService } from '../services/ImageStorageService.js';
import type { AuthRequest } from '../middleware/authMiddleware.js';
import type { Request } from 'express';

export const itemRouter = Router();

const ConditionEnum = z.enum(['nowy', 'używany_dobry', 'używany_dostateczny', 'używany_zły']);

function ownerOf(req: AuthRequest) {
  return { userId: req.userId, sessionId: req.sessionId };
}

itemRouter.get('/', async (req: AuthRequest, res, next) => {
  try {
    res.json(await IntakeService.listItems(ownerOf(req)));
  } catch (err) {
    next(err);
  }
});

itemRouter.get('/ungrouped', async (req: AuthRequest, res, next) => {
  try {
    res.json(await IntakeService.ungroupedPhotos(ownerOf(req)));
  } catch (err) {
    next(err);
  }
});

itemRouter.post('/assign', async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({
      photoId: z.string().uuid(),
      fromItemId: z.string().uuid().nullable().optional(),
      toItemId: z.union([z.string().uuid(), z.literal('new')]).optional(),
      newItemName: z.string().max(80).optional(),
    }).parse(req.body);
    res.json(await IntakeService.assignPhoto(ownerOf(req), body));
  } catch (err) {
    next(err);
  }
});

itemRouter.get('/:id', async (req: AuthRequest, res, next) => {
  try {
    res.json(await IntakeService.getItem(req.params.id, ownerOf(req)));
  } catch (err) {
    next(err);
  }
});

itemRouter.post('/:id/mark-sold', async (req: AuthRequest, res, next) => {
  try {
    const parsed = z.object({
      salePrice: z.number().positive(),
      marketplace: z.enum(['olx', 'allegro', 'vinted', 'local', 'other']).nullable().optional(),
    }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Potwierdź albo wpisz cenę sprzedaży w PLN.' });
      return;
    }
    res.json(await IntakeService.markSold(req.params.id, ownerOf(req), parsed.data));
  } catch (err) {
    next(err);
  }
});

itemRouter.patch('/:id', async (req: AuthRequest, res, next) => {
  try {
    const body = z.object({
      name: z.string().min(1).max(80).optional(),
      itemType: z.string().max(80).optional(),
      condition: ConditionEnum.nullable().optional(),
      listingTitle: z.string().max(70).optional(),
      description: z.string().max(4000).optional(),
      listingPrice: z.number().positive().nullable().optional(),
      shippingChoice: z.enum(['shipping', 'pickup', 'either']).nullable().optional(),
      shippingOverridden: z.boolean().optional(),
      status: z.enum(['active', 'sold']).optional(),
      acceptSuggestedPrice: z.boolean().optional(),
      acceptPickupOnly: z.boolean().optional(),
    }).parse(req.body);
    res.json(await IntakeService.updateItem(req.params.id, ownerOf(req), body));
  } catch (err) {
    next(err);
  }
});

itemRouter.post('/:id/publish', async (req: AuthRequest, res, next) => {
  try {
    res.json(await IntakeService.publishItem(req.params.id, ownerOf(req)));
  } catch (err) {
    next(err);
  }
});

itemRouter.post('/:id/research', async (req: AuthRequest, res, next) => {
  try {
    res.json(await IntakeService.researchItem(req.params.id, ownerOf(req)));
  } catch (err) {
    next(err);
  }
});

itemRouter.post('/:id/photos', upload.array('photos', 20), async (req: Request, res, next) => {
  try {
    const files = req.files as Express.Multer.File[];
    if (!files || files.length === 0) {
      res.status(400).json({ error: 'No files uploaded' });
      return;
    }
    const saved = await Promise.all(files.map((f) => ImageStorageService.saveFile(f.buffer, f.originalname)));
    const item = await IntakeService.addPhotos(req.params.id, ownerOf(req as AuthRequest), saved.map((s) => s.fileId));
    res.json(item);
  } catch (err) {
    next(err);
  }
});

itemRouter.delete('/:id', async (req: AuthRequest, res, next) => {
  try {
    await IntakeService.deleteItem(req.params.id, ownerOf(req));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
