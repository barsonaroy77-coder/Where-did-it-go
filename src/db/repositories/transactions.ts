import { DbLike, TransactionRow, CategoryRow } from '../types';
import { emitTableChange } from '../events';
import {
  CreateTransactionInput,
  UpdateTransactionInput,
  TransactionFilters,
  PaginationOptions,
  RepositoryResult,
  WriteOptions,
} from './types';
import { generateClientUuid } from './uuid';
import { recordOutboxMutation, restoreOutboxMutation } from './outbox';
import {
  SERVER_PLACEHOLDER_VERSION,
  SERVER_PLACEHOLDER_CHANGE_SEQ,
  SERVER_PLACEHOLDER_TIMESTAMP,
} from './constants';
import { validateTransactionInput } from '../../lib/validation';
import { monthRange, addDays, getDayOfWeek, firstOfMonth, addMonths, monthKey } from '../../lib/dates';
import { MAX_AMOUNT } from '../../lib/money';
import { BarChartItem } from '../../components/charts';
import {
  buildTransactionFilterSql,
  TransactionFilterOptions,
  TransactionTotalsResult,
  DayGroupAggregate,
} from '../../lib/transactionsFilters';

export interface TransactionWithCategoryRow extends TransactionRow {
  category_name: string;
  category_icon: string;
  category_color: string;
}

/**
 * Creates a financial transaction in SQLite and queues an outbox mutation atomically.
 *
 * Rules:
 * - Validates input using pure validateTransactionInput from src/lib/validation.ts.
 * - Verifies the referenced category exists locally, is NOT deleted, is NOT archived,
 *   and has a type compatible with the transaction (income vs expense).
 * - Row: assigns client UUID, local_revision = 1, sync_state = 'pending', server placeholders.
 * - Outbox: mutation_id = client UUID, op = 'create', base_version = null, payload with writable fields only.
 */
export async function createTransaction(
  db: DbLike,
  input: CreateTransactionInput,
  options?: WriteOptions
): Promise<RepositoryResult<TransactionRow>> {
  try {
    const valResult = validateTransactionInput(input);
    if (!valResult.ok) {
      return { ok: false, error: valResult.errors.join(', ') };
    }

    let createdTx: TransactionRow | null = null;

    await db.withTransactionAsync(async () => {
      // 1. Verify category rules locally
      const category = await db.getFirstAsync<CategoryRow>(
        'SELECT * FROM categories WHERE id = ?;',
        [input.category_id]
      );

      if (!category || category.deleted_at !== null) {
        throw new Error('Category does not exist or has been deleted');
      }

      if (category.archived_at !== null) {
        throw new Error('Category is archived and cannot be used for transactions');
      }

      if (category.type !== input.type) {
        throw new Error(
          `Category type mismatch: category is '${category.type}' but transaction is '${input.type}'`
        );
      }

      const txId = generateClientUuid();
      const localRevision = 1;
      const note = input.note?.trim() || null;
      const recurringId = input.recurring_id ?? null;
      const occurrenceDate = input.occurrence_date ?? null;

      // Foreign key requires matching user_id between category and transaction
      const userId = category.user_id;

      // 2. Insert row into SQLite
      await db.runAsync(
        `INSERT INTO transactions (
          id, user_id, type, amount, category_id, note, date,
          recurring_id, occurrence_date, version, change_seq,
          created_at, updated_at, deleted_at, local_revision, sync_state
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, 'pending');`,
        [
          txId,
          userId,
          input.type,
          input.amount,
          input.category_id,
          note,
          input.date,
          recurringId,
          occurrenceDate,
          SERVER_PLACEHOLDER_VERSION,
          SERVER_PLACEHOLDER_CHANGE_SEQ,
          SERVER_PLACEHOLDER_TIMESTAMP,
          SERVER_PLACEHOLDER_TIMESTAMP,
          localRevision,
        ]
      );

      // Simulation hook for atomicity testing
      if (options?._simulateFailureAfterRowWrite) {
        throw new Error('Simulated failure after row write');
      }

      // 3. Write outbox entry with ONLY writable fields accepted by apply_mutation
      const payload: Record<string, unknown> = {
        type: input.type,
        amount: input.amount,
        category_id: input.category_id,
        note,
        date: input.date,
        recurring_id: recurringId,
        occurrence_date: occurrenceDate,
      };

      await recordOutboxMutation(db, {
        tableName: 'transactions',
        entityId: txId,
        op: 'create',
        baseVersion: null,
        payload,
        localRevision,
      });

      createdTx = await db.getFirstAsync<TransactionRow>(
        'SELECT * FROM transactions WHERE id = ?;',
        [txId]
      );
    });

    if (!createdTx) {
      return { ok: false, error: 'Failed to create transaction' };
    }

    emitTableChange(['transactions', 'outbox']);
    return { ok: true, value: createdTx };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: errorMsg };
  }
}

/**
 * Updates an existing transaction locally and coalesces the mutation in the outbox.
 */
export async function updateTransaction(
  db: DbLike,
  id: string,
  input: UpdateTransactionInput,
  options?: WriteOptions
): Promise<RepositoryResult<TransactionRow>> {
  try {
    let updatedTx: TransactionRow | null = null;

    await db.withTransactionAsync(async () => {
      const existing = await db.getFirstAsync<TransactionRow>(
        'SELECT * FROM transactions WHERE id = ?;',
        [id]
      );

      if (!existing || existing.deleted_at !== null) {
        throw new Error('Transaction not found or deleted');
      }

      const merged = {
        type: input.type !== undefined ? input.type : existing.type,
        amount: input.amount !== undefined ? input.amount : existing.amount,
        category_id: input.category_id !== undefined ? input.category_id : existing.category_id,
        note: input.note !== undefined ? input.note : existing.note,
        date: input.date !== undefined ? input.date : existing.date,
        recurring_id:
          input.recurring_id !== undefined ? input.recurring_id : existing.recurring_id,
        occurrence_date:
          input.occurrence_date !== undefined ? input.occurrence_date : existing.occurrence_date,
      };

      const valResult = validateTransactionInput(merged);
      if (!valResult.ok) {
        throw new Error(valResult.errors.join(', '));
      }

      // If category or type changed, re-validate category rules
      if (merged.category_id !== existing.category_id || merged.type !== existing.type) {
        const category = await db.getFirstAsync<CategoryRow>(
          'SELECT * FROM categories WHERE id = ?;',
          [merged.category_id]
        );

        if (!category || category.deleted_at !== null) {
          throw new Error('Category does not exist or has been deleted');
        }

        // Only block archived category if category was explicitly changed
        if (merged.category_id !== existing.category_id && category.archived_at !== null) {
          throw new Error('Category is archived and cannot be selected for transaction');
        }

        if (category.type !== merged.type) {
          throw new Error(
            `Category type mismatch: category is '${category.type}' but transaction is '${merged.type}'`
          );
        }
      }

      const nextRev = existing.local_revision + 1;
      const note = merged.note?.trim() || null;

      await db.runAsync(
        `UPDATE transactions SET
          type = ?, amount = ?, category_id = ?, note = ?, date = ?,
          recurring_id = ?, occurrence_date = ?,
          local_revision = ?, sync_state = 'pending'
        WHERE id = ?;`,
        [
          merged.type,
          merged.amount,
          merged.category_id,
          note,
          merged.date,
          merged.recurring_id,
          merged.occurrence_date,
          nextRev,
          id,
        ]
      );

      if (options?._simulateFailureAfterRowWrite) {
        throw new Error('Simulated failure after row write');
      }

      const payload: Record<string, unknown> = {
        type: merged.type,
        amount: merged.amount,
        category_id: merged.category_id,
        note,
        date: merged.date,
        recurring_id: merged.recurring_id,
        occurrence_date: merged.occurrence_date,
      };

      await recordOutboxMutation(db, {
        tableName: 'transactions',
        entityId: id,
        op: 'update',
        baseVersion: existing.version,
        payload,
        localRevision: nextRev,
      });

      updatedTx = await db.getFirstAsync<TransactionRow>(
        'SELECT * FROM transactions WHERE id = ?;',
        [id]
      );
    });

    if (!updatedTx) {
      return { ok: false, error: 'Failed to update transaction' };
    }

    emitTableChange(['transactions', 'outbox']);
    return { ok: true, value: updatedTx };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: errorMsg };
  }
}

/**
 * Soft-deletes a transaction with a 10-second undo window.
 */
export async function softDeleteTransaction(
  db: DbLike,
  id: string,
  options?: WriteOptions
): Promise<RepositoryResult<TransactionRow>> {
  try {
    let resultRow: TransactionRow | null = null;

    await db.withTransactionAsync(async () => {
      const existing = await db.getFirstAsync<TransactionRow>(
        'SELECT * FROM transactions WHERE id = ?;',
        [id]
      );

      if (!existing || existing.deleted_at !== null) {
        throw new Error('Transaction not found or already deleted');
      }

      const nowIso = new Date().toISOString();
      const nextRev = existing.local_revision + 1;

      await db.runAsync(
        "UPDATE transactions SET deleted_at = ?, local_revision = ?, sync_state = 'pending' WHERE id = ?;",
        [nowIso, nextRev, id]
      );

      if (options?._simulateFailureAfterRowWrite) {
        throw new Error('Simulated failure after row write');
      }

      const outcome = await recordOutboxMutation(db, {
        tableName: 'transactions',
        entityId: id,
        op: 'delete',
        baseVersion: existing.version,
        payload: null,
        localRevision: nextRev,
      });

      if (outcome.rowDeletedLocally) {
        resultRow = { ...existing, deleted_at: nowIso };
      } else {
        const fresh = await db.getFirstAsync<TransactionRow>(
          'SELECT * FROM transactions WHERE id = ?;',
          [id]
        );
        resultRow = fresh ?? { ...existing, deleted_at: nowIso };
      }
    });

    if (!resultRow) {
      return { ok: false, error: 'Failed to delete transaction' };
    }

    emitTableChange(['transactions', 'outbox']);
    return { ok: true, value: resultRow };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    return { ok: false, error: errorMsg };
  }
}

/**
 * Restores a soft-deleted transaction within the 10-second undo window.
 */
export async function restoreTransaction(
  db: DbLike,
  id: string
): Promise<RepositoryResult<TransactionRow>> {
  return restoreOutboxMutation<TransactionRow>(db, 'transactions', id);
}

/**
 * Retrieves a single transaction by ID (excluding soft-deleted rows).
 */
export async function getTransaction(db: DbLike, id: string): Promise<TransactionRow | null> {
  return db.getFirstAsync<TransactionRow>(
    'SELECT * FROM transactions WHERE id = ? AND deleted_at IS NULL;',
    [id]
  );
}

/**
 * Lists transactions for a given calendar month (YYYY-MM or YYYY-MM-01).
 * Excludes soft-deleted rows. Sorted by date desc, then id desc.
 */
export async function listTransactionsForMonth(
  db: DbLike,
  monthStart: string
): Promise<TransactionRow[]> {
  const { start, end } = monthRange(monthStart);
  return db.getAllAsync<TransactionRow>(
    `SELECT * FROM transactions
     WHERE date >= ? AND date <= ? AND deleted_at IS NULL
     ORDER BY date DESC, id DESC;`,
    [start, end]
  );
}

/**
 * Filters and paginates transactions.
 * Excludes soft-deleted rows. Sorted by date desc, then id desc.
 */
export async function listTransactionsFiltered(
  db: DbLike,
  filter: TransactionFilters,
  pagination?: PaginationOptions
): Promise<TransactionRow[]> {
  const conditions: string[] = ['deleted_at IS NULL'];
  const params: (string | number)[] = [];

  if (filter.from) {
    conditions.push('date >= ?');
    params.push(filter.from);
  }

  if (filter.to) {
    conditions.push('date <= ?');
    params.push(filter.to);
  }

  if (filter.categoryId) {
    conditions.push('category_id = ?');
    params.push(filter.categoryId);
  }

  if (filter.type) {
    conditions.push('type = ?');
    params.push(filter.type);
  }

  if (filter.minAmount !== undefined) {
    conditions.push('amount >= ?');
    params.push(filter.minAmount);
  }

  if (filter.maxAmount !== undefined) {
    conditions.push('amount <= ?');
    params.push(filter.maxAmount);
  }

  if (filter.noteContains && filter.noteContains.trim().length > 0) {
    conditions.push("note LIKE '%' || ? || '%'");
    params.push(filter.noteContains.trim());
  }

  let sql = `SELECT * FROM transactions WHERE ${conditions.join(' AND ')} ORDER BY date DESC, id DESC`;

  if (pagination?.limit !== undefined && pagination.limit > 0) {
    sql += ' LIMIT ?';
    params.push(pagination.limit);

    if (pagination?.offset !== undefined && pagination.offset > 0) {
      sql += ' OFFSET ?';
      params.push(pagination.offset);
    }
  }

  return db.getAllAsync<TransactionRow>(sql, params);
}

/**
 * Calculates SQL aggregates for totals (Income, Spent, Net, Count) over the entire
 * filter result matching the provided filter options.
 * Excludes soft-deleted rows. Checks if sums exceed MAX_AMOUNT.
 */
export async function getTransactionTotals(
  db: DbLike,
  filters: TransactionFilterOptions
): Promise<TransactionTotalsResult> {
  const { whereClause, params } = buildTransactionFilterSql(filters, 'transactions');
  const sql = `
    SELECT
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS total_income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS total_spent,
      COUNT(*) AS total_count
    FROM transactions
    WHERE ${whereClause};
  `;
  const result = await db.getFirstAsync<{
    total_income: number;
    total_spent: number;
    total_count: number;
  }>(sql, params);

  const income = result?.total_income ?? 0;
  const spent = result?.total_spent ?? 0;
  const count = result?.total_count ?? 0;
  const exceedsMax = income > MAX_AMOUNT || spent > MAX_AMOUNT;
  const net = income - spent;

  return { income, spent, net, count, exceedsMax };
}

/**
 * Computes N and net per day with a SQL aggregate GROUPED BY date over the whole
 * filter result, NOT from a single loaded page.
 */
export async function getTransactionDayAggregates(
  db: DbLike,
  filters: TransactionFilterOptions
): Promise<Record<string, DayGroupAggregate>> {
  const { whereClause, params } = buildTransactionFilterSql(filters, 'transactions');
  const sql = `
    SELECT
      date,
      COUNT(*) AS day_count,
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE -amount END), 0) AS day_net
    FROM transactions
    WHERE ${whereClause}
    GROUP BY date
    ORDER BY date DESC;
  `;
  const rows = await db.getAllAsync<{
    date: string;
    day_count: number;
    day_net: number;
  }>(sql, params);

  const map: Record<string, DayGroupAggregate> = {};
  for (const r of rows) {
    map[r.date] = { count: r.day_count, net: r.day_net };
  }
  return map;
}

/**
 * Counts matching transactions for a filter configuration.
 */
export async function countTransactionsFiltered(
  db: DbLike,
  filters: TransactionFilterOptions
): Promise<number> {
  const { whereClause, params } = buildTransactionFilterSql(filters, 'transactions');
  const sql = `SELECT COUNT(*) AS count FROM transactions WHERE ${whereClause};`;
  const result = await db.getFirstAsync<{ count: number }>(sql, params);
  return result?.count ?? 0;
}

/**
 * Lists transactions joined with categories (for name, icon, color), filtered and paginated.
 */
export async function listTransactionsWithCategory(
  db: DbLike,
  filters: TransactionFilterOptions,
  pagination?: PaginationOptions
): Promise<TransactionWithCategoryRow[]> {
  const { whereClause, params } = buildTransactionFilterSql(filters, 't');
  let sql = `
    SELECT
      t.*,
      COALESCE(c.name, 'Uncategorized') AS category_name,
      COALESCE(c.icon, '') AS category_icon,
      COALESCE(c.color, '#FFE600') AS category_color
    FROM transactions t
    LEFT JOIN categories c ON t.category_id = c.id
    WHERE ${whereClause}
    ORDER BY t.date DESC, t.id DESC
  `;

  const queryParams = [...params];
  if (pagination?.limit !== undefined && pagination.limit > 0) {
    sql += ' LIMIT ?';
    queryParams.push(pagination.limit);

    if (pagination?.offset !== undefined && pagination.offset > 0) {
      sql += ' OFFSET ?';
      queryParams.push(pagination.offset);
    }
  }

  return db.getAllAsync<TransactionWithCategoryRow>(sql, queryParams);
}

export interface MonthTotalsResult {
  income: number;
  spent: number;
  incomeCount: number;
  spentCount: number;
  transactionCount: number;
  saved: number;
  exceedsMax: boolean;
}

/**
 * Calculates monthly totals via SQL aggregate:
 * Income = SUM(non-deleted income transactions)
 * Spent = SUM(non-deleted expense transactions)
 * Saved = Income - Spent
 *
 * Excludes soft-deleted rows, includes pending local rows.
 * Exactly matches monthlySummary.
 */
export async function monthTotals(
  db: DbLike,
  month: string
): Promise<MonthTotalsResult> {
  const { start, end } = monthRange(month);
  const sql = `
    SELECT
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS spent,
      COALESCE(SUM(CASE WHEN type = 'income' THEN 1 ELSE 0 END), 0) AS income_count,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN 1 ELSE 0 END), 0) AS spent_count
    FROM transactions
    WHERE date >= ? AND date <= ? AND deleted_at IS NULL;
  `;
  const result = await db.getFirstAsync<{
    income: number;
    spent: number;
    income_count: number;
    spent_count: number;
  }>(sql, [start, end]);

  const income = result?.income ?? 0;
  const spent = result?.spent ?? 0;
  const incomeCount = result?.income_count ?? 0;
  const spentCount = result?.spent_count ?? 0;
  const transactionCount = incomeCount + spentCount;
  const saved = income - spent;
  const exceedsMax = income > MAX_AMOUNT || spent > MAX_AMOUNT;

  return {
    income,
    spent,
    incomeCount,
    spentCount,
    transactionCount,
    saved,
    exceedsMax,
  };
}

/**
 * Computes daily expense totals from 'from' to 'to' inclusive via SQL aggregate.
 * Returns an entry for each date in the window with zeros for empty days.
 */
export async function spendingByDay(
  db: DbLike,
  from: string,
  to: string
): Promise<BarChartItem[]> {
  const sql = `
    SELECT
      date,
      COALESCE(SUM(amount), 0) AS total_amount
    FROM transactions
    WHERE date >= ? AND date <= ? AND type = 'expense' AND deleted_at IS NULL
    GROUP BY date;
  `;
  const rows = await db.getAllAsync<{ date: string; total_amount: number }>(sql, [from, to]);
  const amountMap: Record<string, number> = {};
  for (const r of rows) {
    amountMap[r.date] = r.total_amount;
  }

  const result: BarChartItem[] = [];
  let cur = from;
  while (cur <= to) {
    const dayInfo = getDayOfWeek(cur);
    const amount = amountMap[cur] ?? 0;
    result.push({
      date: cur,
      dayInitial: dayInfo.dayInitial,
      dayName: dayInfo.dayName,
      amount,
    });
    cur = addDays(cur, 1);
  }

  return result;
}

export interface TopExpenseCategory {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  amount: number;
  percent: number;
}

/**
 * Retrieves the top expense categories of the selected month by total spending.
 * Deterministic ordering: total_amount DESC, name ASC.
 * Excludes soft-deleted rows. Percent calculated against month's total spending.
 */
export async function topExpenseCategories(
  db: DbLike,
  month: string,
  limit: number = 3
): Promise<TopExpenseCategory[]> {
  const { start, end } = monthRange(month);

  const totalSql = `
    SELECT COALESCE(SUM(amount), 0) AS total_spent
    FROM transactions
    WHERE date >= ? AND date <= ? AND type = 'expense' AND deleted_at IS NULL;
  `;
  const totalRow = await db.getFirstAsync<{ total_spent: number }>(totalSql, [start, end]);
  const totalSpent = totalRow?.total_spent ?? 0;

  if (totalSpent === 0) {
    return [];
  }

  const sql = `
    SELECT
      t.category_id,
      COALESCE(c.name, 'Uncategorized') AS name,
      COALESCE(c.icon, '') AS icon,
      COALESCE(c.color, '#FFE600') AS color,
      COALESCE(SUM(t.amount), 0) AS total_amount
    FROM transactions t
    LEFT JOIN categories c ON t.category_id = c.id
    WHERE t.date >= ? AND t.date <= ? AND t.type = 'expense' AND t.deleted_at IS NULL
    GROUP BY t.category_id, c.name, c.icon, c.color
    ORDER BY total_amount DESC, name ASC
    LIMIT ?;
  `;

  const rows = await db.getAllAsync<{
    category_id: string;
    name: string;
    icon: string;
    color: string;
    total_amount: number;
  }>(sql, [start, end, limit]);

  return rows.map((r) => {
    const percent = Math.round((r.total_amount / totalSpent) * 100);
    return {
      categoryId: r.category_id,
      name: r.name,
      icon: r.icon,
      color: r.color,
      amount: r.total_amount,
      percent,
    };
  });
}

/**
 * Retrieves newest non-deleted transactions for the month (joined with category details).
 * Ordered by date DESC, then id DESC.
 */
export async function recentTransactions(
  db: DbLike,
  month: string,
  limit: number = 5
): Promise<TransactionWithCategoryRow[]> {
  const { start, end } = monthRange(month);
  const sql = `
    SELECT
      t.*,
      COALESCE(c.name, 'Uncategorized') AS category_name,
      COALESCE(c.icon, '') AS category_icon,
      COALESCE(c.color, '#FFE600') AS category_color
    FROM transactions t
    LEFT JOIN categories c ON t.category_id = c.id
    WHERE t.date >= ? AND t.date <= ? AND t.deleted_at IS NULL
    ORDER BY t.date DESC, t.id DESC
    LIMIT ?;
  `;
  return db.getAllAsync<TransactionWithCategoryRow>(sql, [start, end, limit]);
}

export interface MonthlyTotalsRangeRow {
  month: string; // 'YYYY-MM-01'
  income: number;
  spent: number;
  saved: number;
  exceedsMax: boolean;
}

/**
 * Computes monthly income, spent, and saved totals for every calendar month from
 * firstMonth through lastMonth inclusive via a single indexed SQL aggregate.
 * Months with no transactions are returned with zero income, spent, and saved.
 * Excludes soft-deleted rows and includes pending local rows.
 */
export async function monthlyTotalsRange(
  db: DbLike,
  firstMonth: string,
  lastMonth: string
): Promise<MonthlyTotalsRangeRow[]> {
  const startMonth = firstOfMonth(firstMonth);
  const endMonth = firstOfMonth(lastMonth);

  if (startMonth > endMonth) {
    return [];
  }

  const { start: startDate } = monthRange(startMonth);
  const { end: endDate } = monthRange(endMonth);

  const sql = `
    SELECT
      substr(date, 1, 7) AS month_key,
      COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) AS income,
      COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) AS spent
    FROM transactions
    WHERE date >= ? AND date <= ? AND deleted_at IS NULL
    GROUP BY substr(date, 1, 7)
    ORDER BY month_key ASC;
  `;

  const rows = await db.getAllAsync<{
    month_key: string;
    income: number;
    spent: number;
  }>(sql, [startDate, endDate]);

  const byMonthKey: Record<string, { income: number; spent: number }> = {};
  for (const r of rows) {
    byMonthKey[r.month_key] = { income: r.income, spent: r.spent };
  }

  const result: MonthlyTotalsRangeRow[] = [];
  let cur = startMonth;
  while (cur <= endMonth) {
    const key = monthKey(cur);
    const agg = byMonthKey[key];
    const income = agg?.income ?? 0;
    const spent = agg?.spent ?? 0;
    const exceedsMax =
      !Number.isSafeInteger(income) ||
      !Number.isSafeInteger(spent) ||
      income > MAX_AMOUNT ||
      spent > MAX_AMOUNT;
    const saved = exceedsMax ? 0 : income - spent;

    result.push({
      month: cur,
      income,
      spent,
      saved,
      exceedsMax,
    });

    cur = firstOfMonth(addMonths(cur, 1));
  }

  return result;
}

export interface CategoryBreakdownRow {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  amount: number;
  exceedsMax: boolean;
}

/**
 * Retrieves all expense category totals for the selected calendar month.
 * Archived categories are included because they remain part of historical spending.
 * Sorted deterministically by amount DESC, then name ASC.
 * Excludes soft-deleted transactions and includes pending local rows.
 */
export async function categoryBreakdown(
  db: DbLike,
  month: string
): Promise<CategoryBreakdownRow[]> {
  const { start, end } = monthRange(month);

  const sql = `
    SELECT
      t.category_id,
      COALESCE(c.name, 'Uncategorized') AS name,
      COALESCE(c.icon, '') AS icon,
      COALESCE(c.color, '#FFE600') AS color,
      COALESCE(SUM(t.amount), 0) AS total_amount
    FROM transactions t
    LEFT JOIN categories c ON t.category_id = c.id
    WHERE t.date >= ? AND t.date <= ? AND t.type = 'expense' AND t.deleted_at IS NULL
    GROUP BY t.category_id, c.name, c.icon, c.color
    ORDER BY total_amount DESC, name ASC;
  `;

  const rows = await db.getAllAsync<{
    category_id: string;
    name: string;
    icon: string;
    color: string;
    total_amount: number;
  }>(sql, [start, end]);

  return rows.map((r) => {
    const amount = r.total_amount;
    const exceedsMax = !Number.isSafeInteger(amount) || amount > MAX_AMOUNT;
    return {
      categoryId: r.category_id,
      name: r.name,
      icon: r.icon,
      color: r.color,
      amount,
      exceedsMax,
    };
  });
}

