/**
 * Pure filter building, calculation, and formatting utilities for Transactions.
 * Follows PRD v4.0 Sections 4, 5.3, 5.4, 6.1, 10 and Phase 5 Part 4 rules.
 */

import { TransactionType } from '@/db/types';
import { monthRange, resolveRelativeDate, todayLocal } from './dates';
import { formatMinorUnits } from './money';

export interface ActiveFilters {
  type: TransactionType | 'all';
  categoryIds: string[];
  minAmount?: number; // In minor units
  maxAmount?: number; // In minor units
  customDateRange?: {
    from?: string; // YYYY-MM-DD
    to?: string;   // YYYY-MM-DD
  } | null;
}

export interface TransactionFilterOptions extends ActiveFilters {
  month?: string; // YYYY-MM-01 (used when customDateRange is not set)
  search?: string; // Raw note search text
}

export interface SqlFilterResult {
  whereClause: string;
  params: (string | number)[];
}

/**
 * Escapes characters with special meaning in SQLite LIKE clauses (% and _ and \).
 */
export function escapeLikeSearch(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/%/g, '\\%')
    .replace(/_/g, '\\_');
}

/**
 * Pure SQL filter builder for transactions.
 * Parameterized, case-insensitive, never concatenates raw user input into SQL.
 */
export function buildTransactionFilterSql(
  filters: TransactionFilterOptions,
  tableAlias: string = 'transactions'
): SqlFilterResult {
  const prefix = tableAlias ? `${tableAlias}.` : '';
  const conditions: string[] = [`${prefix}deleted_at IS NULL`];
  const params: (string | number)[] = [];

  // Date range: customDateRange overrides month
  if (
    filters.customDateRange &&
    (filters.customDateRange.from || filters.customDateRange.to)
  ) {
    if (filters.customDateRange.from) {
      conditions.push(`${prefix}date >= ?`);
      params.push(filters.customDateRange.from);
    }
    if (filters.customDateRange.to) {
      conditions.push(`${prefix}date <= ?`);
      params.push(filters.customDateRange.to);
    }
  } else if (filters.month) {
    const { start, end } = monthRange(filters.month);
    conditions.push(`${prefix}date >= ? AND ${prefix}date <= ?`);
    params.push(start, end);
  }

  // Type filter: income or expense
  if (filters.type && filters.type !== 'all') {
    conditions.push(`${prefix}type = ?`);
    params.push(filters.type);
  }

  // Categories filter (multi-select)
  if (filters.categoryIds && filters.categoryIds.length > 0) {
    const placeholders = filters.categoryIds.map(() => '?').join(', ');
    conditions.push(`${prefix}category_id IN (${placeholders})`);
    params.push(...filters.categoryIds);
  }

  // Amount range (minor units)
  if (filters.minAmount !== undefined && filters.minAmount !== null) {
    conditions.push(`${prefix}amount >= ?`);
    params.push(filters.minAmount);
  }
  if (filters.maxAmount !== undefined && filters.maxAmount !== null) {
    conditions.push(`${prefix}amount <= ?`);
    params.push(filters.maxAmount);
  }

  // Search in note: LIKE with ESCAPE, parameterized, case-insensitive
  if (filters.search && filters.search.trim().length > 0) {
    const escaped = escapeLikeSearch(filters.search.trim());
    conditions.push(`LOWER(${prefix}note) LIKE ? ESCAPE '\\'`);
    params.push(`%${escaped.toLowerCase()}%`);
  }

  return {
    whereClause: conditions.join(' AND '),
    params,
  };
}

export interface DateGroupHeaderInfo {
  label: string;
  isToday: boolean;
}

const SHORT_MONTHS = [
  'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN',
  'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC',
];

/**
 * Pure date-group header helper.
 * Returns:
 * - "TODAY" (isToday: true)
 * - "YESTERDAY"
 * - "NOV 24" (same year)
 * - "NOV 24, 2025" (different year)
 */
export function formatDateGroupHeader(
  dateStr: string,
  todayStr: string = todayLocal()
): DateGroupHeaderInfo {
  if (dateStr === todayStr) {
    return { label: 'TODAY', isToday: true };
  }

  const yesterdayStr = resolveRelativeDate('yesterday', todayStr);
  if (dateStr === yesterdayStr) {
    return { label: 'YESTERDAY', isToday: false };
  }

  const [yStr, mStr, dStr] = dateStr.split('-');
  const [todayYStr] = todayStr.split('-');
  const mIndex = parseInt(mStr, 10) - 1;
  const monthName = SHORT_MONTHS[mIndex] || mStr;
  const dNum = parseInt(dStr, 10);

  if (yStr !== todayYStr) {
    return { label: `${monthName} ${dNum}, ${yStr}`, isToday: false };
  }

  return { label: `${monthName} ${dNum}`, isToday: false };
}

export interface ActiveFilterChip {
  id: string;
  label: string;
  type: 'type' | 'category' | 'amount' | 'date';
}

export interface BuildChipsOptions {
  filters: ActiveFilters;
  categoriesById: Record<string, { name: string }>;
  currencySymbol: string;
  decimals: number;
}

/**
 * Pure active-filter chips builder.
 * Generates chips for type, category, amount, date range.
 * Explicitly excludes the month and search.
 */
export function buildActiveFilterChips(options: BuildChipsOptions): ActiveFilterChip[] {
  const { filters, categoriesById, currencySymbol, decimals } = options;
  const chips: ActiveFilterChip[] = [];

  // Type chip
  if (filters.type && filters.type !== 'all') {
    chips.push({
      id: 'type',
      label: filters.type === 'expense' ? 'Expenses' : 'Income',
      type: 'type',
    });
  }

  // Category chips
  if (filters.categoryIds && filters.categoryIds.length > 0) {
    for (const catId of filters.categoryIds) {
      const cat = categoriesById[catId];
      chips.push({
        id: `category_${catId}`,
        label: cat ? cat.name : 'Category',
        type: 'category',
      });
    }
  }

  // Amount range chip
  const hasMin = filters.minAmount !== undefined && filters.minAmount !== null;
  const hasMax = filters.maxAmount !== undefined && filters.maxAmount !== null;
  if (hasMin && hasMax) {
    const minStr = `${currencySymbol}${formatMinorUnits(filters.minAmount!, decimals)}`;
    const maxStr = `${currencySymbol}${formatMinorUnits(filters.maxAmount!, decimals)}`;
    chips.push({
      id: 'amount',
      label: `${minStr} - ${maxStr}`,
      type: 'amount',
    });
  } else if (hasMin) {
    const minStr = `${currencySymbol}${formatMinorUnits(filters.minAmount!, decimals)}`;
    chips.push({
      id: 'amount',
      label: `>= ${minStr}`,
      type: 'amount',
    });
  } else if (hasMax) {
    const maxStr = `${currencySymbol}${formatMinorUnits(filters.maxAmount!, decimals)}`;
    chips.push({
      id: 'amount',
      label: `<= ${maxStr}`,
      type: 'amount',
    });
  }

  // Date range chip
  if (
    filters.customDateRange &&
    (filters.customDateRange.from || filters.customDateRange.to)
  ) {
    const { from, to } = filters.customDateRange;
    let label = 'Custom range';
    if (from && to) {
      label = `${from} - ${to}`;
    } else if (from) {
      label = `From ${from}`;
    } else if (to) {
      label = `To ${to}`;
    }
    chips.push({
      id: 'customDateRange',
      label,
      type: 'date',
    });
  }

  return chips;
}

/**
 * Checks whether any non-month, non-search filter is active.
 */
export function hasActiveFilterChips(filters: ActiveFilters): boolean {
  if (filters.type && filters.type !== 'all') return true;
  if (filters.categoryIds && filters.categoryIds.length > 0) return true;
  if (filters.minAmount !== undefined && filters.minAmount !== null) return true;
  if (filters.maxAmount !== undefined && filters.maxAmount !== null) return true;
  if (
    filters.customDateRange &&
    (filters.customDateRange.from || filters.customDateRange.to)
  ) {
    return true;
  }
  return false;
}

/**
 * Resolves title and subtitle for a transaction row.
 * Title = note if present, else categoryName.
 * Subtitle = categoryName if note is present, else null (omitted).
 */
export function resolveTransactionTitles(
  note: string | null | undefined,
  categoryName: string
): { title: string; subtitle: string | null } {
  const cleanNote = note?.trim();
  if (cleanNote && cleanNote.length > 0) {
    return {
      title: cleanNote,
      subtitle: categoryName,
    };
  }
  return {
    title: categoryName,
    subtitle: null,
  };
}

/**
 * Determines if "Spent X more than earned." message should be displayed.
 * Shown only when NO filter is active, NO search is active, and net < 0.
 */
export function shouldShowDeficitMessage(
  net: number,
  filters: ActiveFilters,
  search?: string
): boolean {
  if (net >= 0) return false;
  if (hasActiveFilterChips(filters)) return false;
  if (search && search.trim().length > 0) return false;
  return true;
}

export interface DayGroupAggregate {
  count: number;
  net: number;
}

export interface TransactionTotalsResult {
  income: number;
  spent: number;
  net: number;
  count: number;
  exceedsMax: boolean;
}
