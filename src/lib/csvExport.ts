/**
 * CSV export pipeline using SQLite keyset pagination in 1,000-row chunks.
 * Follows PRD v4.0 Section 6.8.
 */

import { DbLike } from '../db/types';
import { buildCsv, CSV_UTF8_BOM, CsvTransactionRow } from './csv';
import { addMonths, firstOfMonth, monthRange, todayLocal } from './dates';

export const CSV_EXPORT_CHUNK_SIZE = 1000;

export type ExportRangePreset =
  | 'this_month'
  | 'last_month'
  | 'this_year'
  | 'all_time'
  | 'custom';

export interface ExportDateRange {
  from: string | null;
  to: string | null;
}

export interface ExportTransactionKeysetCursor {
  date: string;
  id: string;
}

export interface ExportTransactionDbRow {
  id: string;
  date: string;
  type: string;
  category_name: string;
  amount: number;
  note: string | null;
}

/**
 * Computes inclusive YYYY-MM-DD bounds for a quick range preset.
 */
export function getExportPresetRange(
  preset: Exclude<ExportRangePreset, 'custom'>,
  today: string = todayLocal()
): ExportDateRange {
  switch (preset) {
    case 'this_month': {
      const { start, end } = monthRange(firstOfMonth(today));
      return { from: start, to: end };
    }
    case 'last_month': {
      const prevMonth = firstOfMonth(addMonths(firstOfMonth(today), -1));
      const { start, end } = monthRange(prevMonth);
      return { from: start, to: end };
    }
    case 'this_year': {
      const year = today.slice(0, 4);
      return { from: `${year}-01-01`, to: `${year}-12-31` };
    }
    case 'all_time':
      return { from: null, to: null };
  }
}

/**
 * Returns the CSV export filename: where-did-it-go-YYYY-MM-DD.csv
 */
export function getCsvExportFileName(today: string = todayLocal()): string {
  return `where-did-it-go-${today}.csv`;
}

function buildRangeWhereSql(range: ExportDateRange): {
  conditions: string[];
  params: (string | number)[];
} {
  const conditions: string[] = ['t.deleted_at IS NULL'];
  const params: (string | number)[] = [];

  if (range.from) {
    conditions.push('t.date >= ?');
    params.push(range.from);
  }
  if (range.to) {
    conditions.push('t.date <= ?');
    params.push(range.to);
  }

  return { conditions, params };
}

/**
 * Counts non-deleted local transactions (including pending) matching the range filter.
 */
export async function countExportTransactions(
  db: DbLike,
  range: ExportDateRange
): Promise<number> {
  const { conditions, params } = buildRangeWhereSql(range);
  const sql = `SELECT COUNT(*) AS count FROM transactions t WHERE ${conditions.join(' AND ')};`;
  const row = await db.getFirstAsync<{ count: number }>(sql, params);
  return row?.count ?? 0;
}

/**
 * Queries a single ordered chunk (by date ASC, id ASC) using keyset pagination.
 */
export async function queryExportTransactionsChunk(
  db: DbLike,
  params: {
    range: ExportDateRange;
    cursor: ExportTransactionKeysetCursor | null;
    limit?: number;
  }
): Promise<ExportTransactionDbRow[]> {
  const limit = params.limit ?? CSV_EXPORT_CHUNK_SIZE;
  const { conditions, params: sqlParams } = buildRangeWhereSql(params.range);

  if (params.cursor) {
    conditions.push('(t.date > ? OR (t.date = ? AND t.id > ?))');
    sqlParams.push(params.cursor.date, params.cursor.date, params.cursor.id);
  }

  sqlParams.push(limit);

  const sql = `
    SELECT
      t.id,
      t.date,
      t.type,
      COALESCE(c.name, 'Uncategorized') AS category_name,
      t.amount,
      t.note
    FROM transactions t
    LEFT JOIN categories c ON t.category_id = c.id
    WHERE ${conditions.join(' AND ')}
    ORDER BY t.date ASC, t.id ASC
    LIMIT ?;
  `;

  return db.getAllAsync<ExportTransactionDbRow>(sql, sqlParams);
}

/**
 * Streams non-deleted local transactions in keyset-paginated chunks (default 1000 rows)
 * through `writeChunk`, starting with a UTF-8 BOM and header line, without ever building
 * one giant CSV string in memory.
 */
export async function writeCsvInChunks(params: {
  db: DbLike;
  range: ExportDateRange;
  decimals: number;
  currency: string;
  chunkSize?: number;
  writeChunk: (chunk: string, isFirst: boolean) => Promise<void>;
}): Promise<{ rowCount: number; chunkCount: number }> {
  const {
    db,
    range,
    decimals,
    currency,
    chunkSize = CSV_EXPORT_CHUNK_SIZE,
    writeChunk,
  } = params;

  const headerLine =
    CSV_UTF8_BOM +
    buildCsv([], {
      decimals,
      currency,
      includeHeader: true,
    });

  await writeChunk(headerLine, true);

  let cursor: ExportTransactionKeysetCursor | null = null;
  let rowCount = 0;
  let chunkCount = 0;

  while (true) {
    const rows = await queryExportTransactionsChunk(db, {
      range,
      cursor,
      limit: chunkSize,
    });

    if (rows.length === 0) {
      break;
    }

    const csvRows: CsvTransactionRow[] = rows.map((row) => ({
      date: row.date,
      type: row.type,
      category: row.category_name,
      amount: row.amount,
      currency,
      note: row.note,
    }));

    const body = buildCsv(csvRows, {
      decimals,
      currency,
      includeHeader: false,
    });

    await writeChunk(`\r\n${body}`, false);

    rowCount += rows.length;
    chunkCount += 1;

    const last = rows[rows.length - 1];
    cursor = { date: last.date, id: last.id };

    if (rows.length < chunkSize) {
      break;
    }
  }

  return { rowCount, chunkCount };
}
