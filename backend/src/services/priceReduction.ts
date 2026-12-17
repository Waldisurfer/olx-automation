export interface ReductionState {
  status: string;
  priceReductionEnabled: boolean;
  nextReductionAt?: string | null;
  price: number;
  reductionPercent: number;
  minPrice: number | null;
}

export type ReductionScheduleAction = 'clear' | 'schedule' | 'keep';

/** Next price after one reduction, rounded to 10 PLN, never below the floor. Null means the price cannot fall. */
export function computeReducedPrice(
  currentPrice: number,
  reductionPercent: number,
  floorPrice: number,
): number | null {
  if (!Number.isFinite(currentPrice) || currentPrice <= 0) return null;
  if (!Number.isFinite(reductionPercent) || reductionPercent <= 0) return null;

  const raw = currentPrice * (1 - reductionPercent / 100);
  const rounded = Math.round(raw / 10) * 10;
  const next = Math.max(rounded, Number.isFinite(floorPrice) ? floorPrice : 0);
  if (next >= currentPrice) return null;
  return next;
}

/** A listing floor can only raise the system-wide minimum, never undercut it. */
export function effectiveFloor(listingMin: number | null | undefined, globalMin: number): number {
  const global = Number.isFinite(globalMin) && globalMin > 0 ? globalMin : 0;
  if (listingMin == null || !Number.isFinite(listingMin) || listingMin <= 0) return global;
  return Math.max(listingMin, global);
}

/**
 * Decide what to do with next_reduction_at after a settings save.
 * An existing future date is left alone. A cleared date is restored only when a drop is still possible.
 */
export function shouldScheduleReduction(
  listing: ReductionState,
  settingsTouched: boolean,
  globalMin: number,
): ReductionScheduleAction {
  if (!listing.priceReductionEnabled) return settingsTouched ? 'clear' : 'keep';
  if (!settingsTouched || listing.status !== 'active' || listing.nextReductionAt) return 'keep';

  const floor = effectiveFloor(listing.minPrice, globalMin);
  const next = computeReducedPrice(listing.price, listing.reductionPercent, floor);
  return next == null ? 'keep' : 'schedule';
}
