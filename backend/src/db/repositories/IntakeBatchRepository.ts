import { getPool } from '../database.js';
import type { Owner } from './ListingRepository.js';
import type { GroupingStatus, IntakeBatch, PhotoQuality } from '../../types/Item.types.js';

function toISO(val: unknown): string | undefined {
  if (val == null) return undefined;
  if (val instanceof Date) return val.toISOString();
  return val as string;
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (value == null) return fallback;
  if (typeof value !== 'string') return value as T;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function rowToBatch(row: Record<string, unknown>): IntakeBatch {
  return {
    id: row.id as string,
    photoIds: parseJson<string[]>(row.photo_ids, []),
    ungroupedPhotoIds: parseJson<string[]>(row.ungrouped_photo_ids, []),
    photoQuality: parseJson<Record<string, PhotoQuality>>(row.photo_quality, {}),
    groupingStatus: (row.grouping_status as GroupingStatus) ?? 'ungrouped',
    groupingError: (row.grouping_error as string | null) ?? null,
    createdAt: toISO(row.created_at) ?? '',
    updatedAt: toISO(row.updated_at) ?? '',
    userId: row.user_id == null ? undefined : Number(row.user_id),
    sessionId: (row.session_id as string | null) ?? undefined,
  };
}

function ownerClause(owner: Owner | undefined, startIndex: number): { sql: string; values: unknown[]; next: number } {
  if (owner?.userId) return { sql: `user_id = $${startIndex}`, values: [owner.userId], next: startIndex + 1 };
  if (owner?.sessionId) return { sql: `session_id = $${startIndex}`, values: [owner.sessionId], next: startIndex + 1 };
  return { sql: 'user_id IS NULL AND session_id IS NULL', values: [], next: startIndex };
}

export const IntakeBatchRepository = {
  async findAll(owner?: Owner): Promise<IntakeBatch[]> {
    const clause = ownerClause(owner, 1);
    const { rows } = await getPool().query(
      `SELECT * FROM intake_batches WHERE ${clause.sql} ORDER BY created_at DESC`,
      clause.values
    );
    return rows.map(rowToBatch);
  },

  async findById(id: string): Promise<IntakeBatch | null> {
    const { rows } = await getPool().query('SELECT * FROM intake_batches WHERE id = $1', [id]);
    return rows.length ? rowToBatch(rows[0]) : null;
  },

  async findLatest(owner?: Owner): Promise<IntakeBatch | null> {
    const clause = ownerClause(owner, 1);
    const { rows } = await getPool().query(
      `SELECT * FROM intake_batches WHERE ${clause.sql} ORDER BY created_at DESC LIMIT 1`,
      clause.values
    );
    return rows.length ? rowToBatch(rows[0]) : null;
  },

  async create(batch: Omit<IntakeBatch, 'createdAt' | 'updatedAt'>, owner?: Owner): Promise<IntakeBatch> {
    const { rows } = await getPool().query(`
      INSERT INTO intake_batches (
        id, photo_ids, ungrouped_photo_ids, photo_quality, grouping_status, grouping_error, session_id, user_id
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
      RETURNING *
    `, [
      batch.id,
      JSON.stringify(batch.photoIds),
      JSON.stringify(batch.ungroupedPhotoIds),
      JSON.stringify(batch.photoQuality),
      batch.groupingStatus,
      batch.groupingError,
      owner?.sessionId ?? null,
      owner?.userId ?? null,
    ]);
    return rowToBatch(rows[0]);
  },

  async update(id: string, patch: Partial<IntakeBatch>): Promise<IntakeBatch | null> {
    const fields: string[] = [];
    const values: unknown[] = [];
    let i = 1;

    if (patch.photoIds !== undefined) { fields.push(`photo_ids = $${i++}`); values.push(JSON.stringify(patch.photoIds)); }
    if (patch.ungroupedPhotoIds !== undefined) { fields.push(`ungrouped_photo_ids = $${i++}`); values.push(JSON.stringify(patch.ungroupedPhotoIds)); }
    if (patch.photoQuality !== undefined) { fields.push(`photo_quality = $${i++}`); values.push(JSON.stringify(patch.photoQuality)); }
    if (patch.groupingStatus !== undefined) { fields.push(`grouping_status = $${i++}`); values.push(patch.groupingStatus); }
    if (patch.groupingError !== undefined) { fields.push(`grouping_error = $${i++}`); values.push(patch.groupingError); }

    if (fields.length === 0) return this.findById(id);
    fields.push('updated_at = NOW()');
    values.push(id);
    await getPool().query(`UPDATE intake_batches SET ${fields.join(', ')} WHERE id = $${i}`, values);
    return this.findById(id);
  },
};
