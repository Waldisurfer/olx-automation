export const SALE_MARKETPLACES = ['olx', 'allegro', 'vinted', 'local', 'other'] as const;

export type SaleMarketplace = (typeof SALE_MARKETPLACES)[number];

export interface ConfirmedSale {
  salePrice: number;
}

export function isSaleMarketplace(value: unknown): value is SaleMarketplace {
  return typeof value === 'string' && (SALE_MARKETPLACES as readonly string[]).includes(value);
}

export function parseSaleMarketplace(value: unknown): SaleMarketplace | null {
  if (value == null || value === '') return null;
  return isSaleMarketplace(value) ? value : null;
}

/** Seller must send a confirmed PLN amount. Listing price is never used as a fallback. */
export function parseConfirmedSalePrice(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return Math.round(value * 100) / 100;
}

/** Running total of confirmed sale prices only. Unsold listing prices are ignored. */
export function confirmedSalesTotal(sales: ConfirmedSale[]): number {
  return sales.reduce((sum, sale) => {
    const price = parseConfirmedSalePrice(sale.salePrice);
    return price == null ? sum : sum + price;
  }, 0);
}

export function saleTitle(item: { listingTitle?: string | null; name: string }): string {
  const title = item.listingTitle?.trim();
  return title || item.name;
}
