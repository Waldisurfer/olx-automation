import { Router } from 'express';
import { z } from 'zod';
import { ListingRepository } from '../db/repositories/ListingRepository.js';
import { ownsListing } from '../db/ownership.js';
import { PriceHistoryRepository } from '../db/repositories/PriceHistoryRepository.js';
import { ListingPublisher } from '../services/ListingPublisher.js';
import { ClaudeVisionService } from '../services/ClaudeVisionService.js';
import { shouldScheduleReduction } from '../services/priceReduction.js';
import { config } from '../config/AppConfig.js';
import { authMiddleware } from '../middleware/authMiddleware.js';
import type { AuthRequest } from '../middleware/authMiddleware.js';
import type { Listing } from '../types/Listing.types.js';

export const listingRouter = Router();
listingRouter.use(authMiddleware);

const ConditionEnum = z.enum(['nowy', 'używany_dobry', 'używany_dostateczny', 'używany_zły']);

const CreateBody = z.object({
  title: z.string().min(1).max(70),
  description: z.string().min(1),
  categoryId: z.number().int().default(0),
  categoryName: z.string().default(''),
  price: z.number().positive(),
  photos: z.array(z.string()).min(1),
  condition: ConditionEnum.default('używany_dobry'),
  city: z.string().default(''),
  negotiable: z.boolean().default(true),
  shipping: z.boolean().default(false),
  aiGeneratedDescription: z.string().optional(),
  reductionPercent: z.number().min(1).max(50).optional(),
  reductionIntervalDays: z.number().int().min(1).optional(),
  priceReductionEnabled: z.boolean().optional(),
  minPrice: z.number().positive().nullable().optional(),
});

const UpdateBody = z.object({
  title: z.string().min(1).max(70).optional(),
  description: z.string().min(1).optional(),
  categoryId: z.number().int().optional(),
  categoryName: z.string().optional(),
  price: z.number().positive().optional(),
  condition: ConditionEnum.optional(),
  city: z.string().optional(),
  negotiable: z.boolean().optional(),
  shipping: z.boolean().optional(),
  reductionPercent: z.number().min(1).max(50).optional(),
  reductionIntervalDays: z.number().int().min(1).optional(),
  priceReductionEnabled: z.boolean().optional(),
  minPrice: z.number().positive().nullable().optional(),
});

const PriceBody = z.object({ price: z.number().positive() });

function httpError(status: number, message: string): Error {
  return Object.assign(new Error(message), { status });
}

function assertMinPrice(minPrice: number | null | undefined, price: number): void {
  if (minPrice != null && minPrice >= price) {
    throw httpError(400, 'Próg ceny musi być niższy od aktualnej ceny.');
  }
}

async function requireOwned(req: AuthRequest, idRaw: string): Promise<Listing> {
  const listing = await ListingRepository.findById(Number(idRaw));
  const owner = { userId: req.userId, sessionId: req.sessionId };
  if (!listing || !ownsListing(listing, owner)) throw httpError(404, 'Not found');
  return listing;
}

async function syncReductionSchedule(listing: Listing, settingsTouched: boolean): Promise<void> {
  const action = shouldScheduleReduction(listing, settingsTouched, config.priceReduction.minPricePln);
  if (action === 'clear') await ListingRepository.clearNextReduction(listing.id);
  if (action === 'schedule') {
    await ListingRepository.scheduleNextReduction(listing.id, listing.reductionIntervalDays);
  }
}

// GET /api/listings
listingRouter.get('/', async (req: AuthRequest, res, next) => {
  try {
    const status = req.query.status as string | undefined;
    const owner = { userId: req.userId, sessionId: req.sessionId };
    const listings = await ListingRepository.findAll(status as never, owner);
    res.json(listings);
  } catch (err) { next(err); }
});

// GET /api/listings/:id
listingRouter.get('/:id', async (req: AuthRequest, res, next) => {
  try {
    const listing = await requireOwned(req, String(req.params.id));
    const history = await PriceHistoryRepository.findByListingId(listing.id);
    res.json({ ...listing, priceHistory: history });
  } catch (err) { next(err); }
});

// POST /api/listings
listingRouter.post('/', async (req: AuthRequest, res, next) => {
  try {
    const dto = CreateBody.parse(req.body);
    assertMinPrice(dto.minPrice, dto.price);
    const owner = { userId: req.userId, sessionId: req.sessionId };
    const listing = await ListingRepository.create(dto, owner);
    res.status(201).json(listing);
  } catch (err) { next(err); }
});

// PUT /api/listings/:id
listingRouter.put('/:id', async (req: AuthRequest, res, next) => {
  try {
    const dto = UpdateBody.parse(req.body);
    const current = await requireOwned(req, String(req.params.id));
    const nextMin = dto.minPrice !== undefined ? dto.minPrice : current.minPrice;
    assertMinPrice(nextMin, dto.price ?? current.price);

    const updated = await ListingRepository.update(current.id, dto);
    if (!updated) { res.status(404).json({ error: 'Not found' }); return; }

    const settingsTouched = dto.priceReductionEnabled !== undefined
      || dto.minPrice !== undefined
      || dto.reductionPercent !== undefined
      || dto.reductionIntervalDays !== undefined;
    await syncReductionSchedule(updated, settingsTouched);

    res.json(await ListingRepository.findById(current.id));
  } catch (err) { next(err); }
});

// DELETE /api/listings/:id
listingRouter.delete('/:id', async (req: AuthRequest, res, next) => {
  try {
    const listing = await requireOwned(req, String(req.params.id));
    if (listing.status === 'active') {
      res.status(400).json({ error: 'Cannot delete an active listing. Deactivate it first.' });
      return;
    }
    await ListingRepository.delete(listing.id);
    res.json({ ok: true });
  } catch (err) { next(err); }
});

// POST /api/listings/:id/publish
listingRouter.post('/:id/publish', async (req: AuthRequest, res, next) => {
  try {
    const listing = await requireOwned(req, String(req.params.id));
    if (listing.status !== 'draft') {
      res.status(400).json({ error: 'Only draft listings can be published' });
      return;
    }

    if (config.publicBaseUrl.includes('localhost')) {
      console.warn('[WARN] PUBLIC_BASE_URL is localhost — OLX may not be able to fetch images. Use ngrok/localtunnel.');
    }

    const published = await ListingPublisher.publish(listing);
    res.json(published);
  } catch (err) { next(err); }
});

// POST /api/listings/:id/price
listingRouter.post('/:id/price', async (req: AuthRequest, res, next) => {
  try {
    const { price } = PriceBody.parse(req.body);
    const listing = await requireOwned(req, String(req.params.id));
    assertMinPrice(listing.minPrice, price);
    await ListingPublisher.updatePrice(listing, price, 'manual');
    res.json(await ListingRepository.findById(listing.id));
  } catch (err) { next(err); }
});

// POST /api/listings/:id/deactivate
listingRouter.post('/:id/deactivate', async (req: AuthRequest, res, next) => {
  try {
    const listing = await requireOwned(req, String(req.params.id));
    await ListingPublisher.deactivate(listing);
    res.json(await ListingRepository.findById(listing.id));
  } catch (err) { next(err); }
});

// POST /api/listings/:id/resume
listingRouter.post('/:id/resume', async (req: AuthRequest, res, next) => {
  try {
    const listing = await requireOwned(req, String(req.params.id));
    const resumed = await ListingPublisher.resume(listing);
    res.json(resumed);
  } catch (err) { next(err); }
});

// POST /api/listings/:id/regenerate
listingRouter.post('/:id/regenerate', async (req: AuthRequest, res, next) => {
  try {
    const { changeRequest } = z.object({ changeRequest: z.string().min(1) }).parse(req.body);
    const listing = await requireOwned(req, String(req.params.id));

    const existing = {
      title: listing.title,
      description: listing.description,
      condition: 'używany_dobry' as const,
      suggestedCategory: listing.categoryName,
      keywords: [],
      officialUrl: undefined,
    };

    const result = await ClaudeVisionService.regenerateDescription(listing.photos, existing, changeRequest);

    await ListingRepository.update(listing.id, {
      title: result.title,
      description: result.description,
      categoryName: result.suggestedCategory,
    });

    res.json(result);
  } catch (err) { next(err); }
});

// POST /api/listings/:id/verify
listingRouter.post('/:id/verify', async (req: AuthRequest, res, next) => {
  try {
    const listing = await requireOwned(req, String(req.params.id));
    const result = await ClaudeVisionService.verifyListing(listing);
    res.json(result);
  } catch (err) { next(err); }
});

// POST /api/listings/:id/set-published
listingRouter.post('/:id/set-published', async (req: AuthRequest, res, next) => {
  try {
    const { publishedAt } = z.object({ publishedAt: z.string().min(1) }).parse(req.body);
    const listing = await requireOwned(req, String(req.params.id));

    const pubDate = new Date(publishedAt);
    let nextReduction: Date | null = null;
    if (listing.priceReductionEnabled) {
      nextReduction = new Date(pubDate);
      nextReduction.setDate(nextReduction.getDate() + listing.reductionIntervalDays);
    }

    await ListingRepository.setPublished(listing.id, pubDate, nextReduction);
    await PriceHistoryRepository.add(listing.id, listing.price, 'initial');

    res.json(await ListingRepository.findById(listing.id));
  } catch (err) { next(err); }
});

// POST /api/listings/:id/mark-sold
listingRouter.post('/:id/mark-sold', async (req: AuthRequest, res, next) => {
  try {
    const listing = await requireOwned(req, String(req.params.id));
    await ListingPublisher.markSold(listing);
    res.json(await ListingRepository.findById(listing.id));
  } catch (err) { next(err); }
});
