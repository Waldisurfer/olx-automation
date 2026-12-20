import type { CompKind, PriceBasis, PriceComp } from '../types/Item.types.js';

export interface PriceWindowResult {
  listingPrice: number | null;
  floor: number | null;
  basis: PriceBasis | null;
  windowDays: 30 | 90 | null;
  usedComps: PriceComp[];
  note: string | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function isConfirmedSale(comp: Pick<PriceComp, 'kind'>): boolean {
  return comp.kind === 'sold';
}

export function classifyCompKind(kind: CompKind | string | null | undefined): CompKind {
  return kind === 'sold' ? 'sold' : 'asking';
}

export function roundAskingPrice(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  if (value < 20) return Math.max(1, Math.round(value));
  if (value < 100) return Math.max(5, Math.round(value / 5) * 5);
  return Math.max(10, Math.round(value / 10) * 10);
}

function parseDate(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function inWindow(comp: PriceComp, now: Date, days: number): boolean {
  const date = parseDate(comp.date);
  if (!date) return false;
  const age = now.getTime() - date.getTime();
  if (age < 0) return false;
  return age <= days * DAY_MS;
}

function usable(comp: PriceComp): boolean {
  return Boolean(comp.title?.trim())
    && Boolean(comp.url?.trim())
    && Number.isFinite(comp.price)
    && comp.price > 0;
}

function average(comps: PriceComp[]): number {
  return comps.reduce((sum, comp) => sum + comp.price, 0) / comps.length;
}

function priced(comps: PriceComp[], basis: PriceBasis, windowDays: 30 | 90 | null, note: string | null): PriceWindowResult {
  const rounded = roundAskingPrice(average(comps));
  return {
    listingPrice: rounded,
    floor: rounded,
    basis,
    windowDays,
    usedComps: comps,
    note,
  };
}

export function applyPriceWindow(comps: PriceComp[], now: Date = new Date()): PriceWindowResult {
  const valid = comps.filter(usable).map((comp) => ({
    ...comp,
    kind: classifyCompKind(comp.kind),
  }));

  const sales = valid.filter(isConfirmedSale);
  const asking = valid.filter((comp) => comp.kind === 'asking');

  const sales30 = sales.filter((comp) => inWindow(comp, now, 30));
  if (sales30.length >= 5) {
    return priced(sales30, 'sales', 30, null);
  }

  const sales90 = sales.filter((comp) => inWindow(comp, now, 90));
  if (sales90.length > 0) {
    const note = sales30.length === 0
      ? 'Brak 5 potwierdzonych sprzedaży z ostatnich 30 dni. Użyto sprzedaży z 90 dni.'
      : `Tylko ${sales30.length} potwierdzone sprzedaże z 30 dni. Użyto sprzedaży z 90 dni.`;
    return priced(sales90, 'sales', 90, note);
  }

  if (asking.length > 0) {
    return priced(
      asking,
      'asking',
      null,
      'Brak potwierdzonych sprzedaży. Cena pochodzi z aktualnych cen wywoławczych, nie ze sprzedaży.'
    );
  }

  return {
    listingPrice: null,
    floor: null,
    basis: null,
    windowDays: null,
    usedComps: [],
    note: 'Nie znaleziono porównywalnych ofert z ceną.',
  };
}
