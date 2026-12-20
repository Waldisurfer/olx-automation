import { getPool } from '../database.js';
import type { Owner } from './ListingRepository.js';
import type { SaleMarketplace } from '../../services/itemSales.js';
import { parseSaleMarketplace } from '../../services/itemSales.js';

export interface ItemSale {
  id: string;
  itemId: string;
  title: string;
  salePrice: number;
  soldAt: string;
  marketplace: SaleMarketplace | null;
  userId?: number;
  sessionId?: string;
}

function toISO(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  return String(val ?? '');
}

function rowToSale(row: Record<string, unknown>): ItemSale {
  return {
    id: row.id as string,
    itemId: row.item_id as string,
    title: row.title as string,
    salePrice: Number(row.sale_price),
    soldAt: toISO(row.sold_at),
    marketplace: parseSaleMarketplace(row.marketplace),
    userId: row.user_id == null ? undefined : Number(row.user_id),
    sessionId: (row.session_id as string | null) ?? undefined,
  };
}

function ownerClause(owner: Owner | undefined, startIndex: number): { sql: string; values: unknown[]; next: number } {
  if (owner?.userId) return { sql: `user_id = $${startIndex}`, values: [owner.userId], next: startIndex + 1 };
  if (owner?.sessionId) return { sql: `session_id = $${startIndex}`, values: [owner.sessionId], next: startIndex + 1 };
  return { sql: 'user_id IS NULL AND session_id IS NULL', values: [], next: startIndex };
}

export const SaleRepository = {
  async findAll(owner?: Owner): Promise<ItemSale[]> {
    const clause = ownerClause(owner, 1);
    const { rows } = await getPool().query(
      `SELECT * FROM item_sales WHERE ${clause.sql} ORDER BY sold_at DESC`,
      clause.values,
    );
    return rows.map(rowToSale);
  },

  async findByItemId(itemId: string): Promise<ItemSale | null> {
    const { rows } = await getPool().query('SELECT * FROM item_sales WHERE item_id = $1', [itemId]);
    return rows.length ? rowToSale(rows[0]) : null;
  },

  async create(sale: Omit<ItemSale, 'soldAt'> & { soldAt?: string }, owner?: Owner): Promise<ItemSale> {
    const { rows } = await getPool().query(`
      INSERT INTO item_sales (id, item_id, title, sale_price, sold_at, marketplace, session_id, user_id)
      VALUES ($1, $2, $3, $4, COALESCE($5, NOW()), $6, $7, $8)
      RETURNING *
    `, [
      sale.id,
      sale.itemId,
      sale.title,
      sale.salePrice,
      sale.soldAt ?? null,
      sale.marketplace,
      owner?.sessionId ?? null,
      owner?.userId ?? null,
    ]);
    return rowToSale(rows[0]);
  },
};
