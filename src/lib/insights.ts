/**
 * Pure financial calculations and formatting helpers for Insights and Charts.
 * Follows PRD v4.0 Sections 5.1, 5.3, 6.6, 10 and AGENTS.md rules.
 *
 * All money amounts are integers in minor units.
 * Never invents analysis (no forecasts, pace, velocity, scores, or AI wording).
 */

import { CategoryBreakdownRow } from '../db/repositories/transactions';
import { changePercent } from './calculations';
import { MAX_AMOUNT } from './money';

export interface SafeSumResult {
  ok: boolean;
  total: number;
}

/**
 * Sums non-negative or signed safe integers while guarding against exceeding MAX_AMOUNT.
 */
export function safeSumMoney(values: readonly number[]): SafeSumResult {
  let total = 0;
  for (const val of values) {
    if (!Number.isSafeInteger(val) || Math.abs(val) > MAX_AMOUNT) {
      return { ok: false, total: 0 };
    }
    const next = total + val;
    if (!Number.isSafeInteger(next) || next > MAX_AMOUNT || next < -MAX_AMOUNT) {
      return { ok: false, total: 0 };
    }
    total = next;
  }
  return { ok: true, total };
}

export interface PercentageInput {
  amount: number;
  name: string;
}

/**
 * Allocates integer percentages summing to 100 using the largest-remainder method
 * (Hamilton method) with exact BigInt integer arithmetic so totals up to MAX_AMOUNT
 * never suffer floating-point rounding drift.
 *
 * Deterministic tie-breaking when remainders are equal:
 * 1. Larger amount first (amount DESC)
 * 2. Alphabetical category name (name ASC)
 * 3. Original index ASC
 */
export function allocatePercentages<T extends PercentageInput>(
  items: readonly T[]
): (T & { percent: number })[] {
  if (items.length === 0) {
    return [];
  }

  let totalBig = BigInt(0);
  for (const item of items) {
    if (item.amount > 0) {
      totalBig += BigInt(item.amount);
    }
  }

  if (totalBig <= BigInt(0)) {
    return items.map((item) => ({ ...item, percent: 0 }));
  }

  const hundred = BigInt(100);

  interface Entry {
    index: number;
    floorPct: number;
    remainder: bigint;
    amount: number;
    name: string;
  }

  const entries: Entry[] = items.map((item, index) => {
    const safeAmount = item.amount > 0 ? BigInt(item.amount) : BigInt(0);
    const scaled = safeAmount * hundred;
    const floorPct = Number(scaled / totalBig);
    const remainder = scaled % totalBig;
    return {
      index,
      floorPct,
      remainder,
      amount: item.amount,
      name: item.name,
    };
  });

  const floorSum = entries.reduce((acc, e) => acc + e.floorPct, 0);
  const remaining = Math.max(0, 100 - floorSum);

  const sortedForBonus = entries.slice().sort((a, b) => {
    if (b.remainder !== a.remainder) {
      return b.remainder > a.remainder ? 1 : -1;
    }
    if (b.amount !== a.amount) {
      return b.amount - a.amount;
    }
    if (a.name !== b.name) {
      return a.name < b.name ? -1 : 1;
    }
    return a.index - b.index;
  });

  const bonusIndices = new Set<number>();
  for (let i = 0; i < remaining && i < sortedForBonus.length; i++) {
    bonusIndices.add(sortedForBonus[i].index);
  }

  return items.map((item, idx) => ({
    ...item,
    percent: entries[idx].floorPct + (bonusIndices.has(idx) ? 1 : 0),
  }));
}

export interface CategoryBreakdownBucket {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  amount: number;
  percent: number;
  isOther: boolean;
}

export interface CategoryBreakdownBucketsResult {
  items: CategoryBreakdownBucket[];
  totalSpent: number;
  exceedsMax: boolean;
}

const OTHER_BUCKET_COLOR = '#E5E5E5';

/**
 * Buckets sorted expense category rows into at most `maxTop` (default 6) top
 * categories plus one "Other" bucket for the remainder, then allocates integer
 * percentages summing to 100 across the displayed buckets.
 */
export function bucketCategoryBreakdown(
  rows: readonly CategoryBreakdownRow[],
  maxTop: number = 6
): CategoryBreakdownBucketsResult {
  if (rows.length === 0) {
    return { items: [], totalSpent: 0, exceedsMax: false };
  }

  if (rows.some((r) => r.exceedsMax)) {
    return { items: [], totalSpent: 0, exceedsMax: true };
  }

  const sorted = rows.slice().sort((a, b) => {
    if (b.amount !== a.amount) {
      return b.amount - a.amount;
    }
    if (a.name !== b.name) {
      return a.name < b.name ? -1 : 1;
    }
    return a.categoryId < b.categoryId ? -1 : a.categoryId > b.categoryId ? 1 : 0;
  });

  const totalSum = safeSumMoney(sorted.map((r) => r.amount));
  if (!totalSum.ok) {
    return { items: [], totalSpent: 0, exceedsMax: true };
  }

  if (totalSum.total <= 0) {
    return { items: [], totalSpent: 0, exceedsMax: false };
  }

  const topRows = sorted.slice(0, maxTop);
  const restRows = sorted.slice(maxTop);

  const bucketsWithoutPercent: Omit<CategoryBreakdownBucket, 'percent'>[] =
    topRows.map((r) => ({
      categoryId: r.categoryId,
      name: r.name,
      icon: r.icon,
      color: r.color,
      amount: r.amount,
      isOther: false,
    }));

  if (restRows.length > 0) {
    const otherSum = safeSumMoney(restRows.map((r) => r.amount));
    if (!otherSum.ok) {
      return { items: [], totalSpent: 0, exceedsMax: true };
    }
    if (otherSum.total > 0) {
      bucketsWithoutPercent.push({
        categoryId: '__other__',
        name: 'Other',
        icon: 'more-horizontal',
        color: OTHER_BUCKET_COLOR,
        amount: otherSum.total,
        isOther: true,
      });
    }
  }

  const withPercents = allocatePercentages(bucketsWithoutPercent);

  return {
    items: withPercents,
    totalSpent: totalSum.total,
    exceedsMax: false,
  };
}

export type SpendingComparisonDirection = 'more' | 'less' | 'same' | 'no_previous';

export interface SpendingComparisonSummary {
  currentSpent: number;
  previousSpent: number;
  rawPercent: number | null;
  roundedPercent: number | null;
  percentDisplay: string | null;
  direction: SpendingComparisonDirection;
  sentence: string;
  monthToDateLabel: string | null;
  comparisonNote: string | null;
}

/**
 * Rounds a non-negative number half up to the nearest integer.
 */
export function roundHalfUp(value: number): number {
  return Math.floor(value + 0.5);
}

/**
 * Builds the spending comparison summary for "Spending vs last month" (PRD 6.6):
 * - Previous month is 0 -> percent null -> "No spending last month"
 * - More -> "N% more than last month" (above 999 -> "999%+")
 * - Less -> "N% less than last month"
 * - Equal (or rounded to 0%) -> "Same as last month"
 * - Ongoing month -> "month to date" label and "Compared with the full last month."
 * - Past month -> no month-to-date label or note
 */
export function buildComparisonSummary(
  currentSpent: number,
  previousSpent: number,
  isOngoingMonth: boolean
): SpendingComparisonSummary {
  const rawPercent = changePercent(currentSpent, previousSpent);
  const monthToDateLabel = isOngoingMonth ? 'month to date' : null;
  const comparisonNote = isOngoingMonth
    ? 'Compared with the full last month.'
    : null;

  if (rawPercent === null) {
    return {
      currentSpent,
      previousSpent,
      rawPercent: null,
      roundedPercent: null,
      percentDisplay: null,
      direction: 'no_previous',
      sentence: 'No spending last month',
      monthToDateLabel,
      comparisonNote,
    };
  }

  const roundedPercent = roundHalfUp(Math.abs(rawPercent));

  if (roundedPercent === 0 || currentSpent === previousSpent) {
    return {
      currentSpent,
      previousSpent,
      rawPercent,
      roundedPercent: 0,
      percentDisplay: '0%',
      direction: 'same',
      sentence: 'Same as last month',
      monthToDateLabel,
      comparisonNote,
    };
  }

  const percentDisplay = roundedPercent > 999 ? '999%+' : `${roundedPercent}%`;

  if (rawPercent > 0) {
    return {
      currentSpent,
      previousSpent,
      rawPercent,
      roundedPercent,
      percentDisplay,
      direction: 'more',
      sentence: `${percentDisplay} more than last month`,
      monthToDateLabel,
      comparisonNote,
    };
  }

  return {
    currentSpent,
    previousSpent,
    rawPercent,
    roundedPercent,
    percentDisplay,
    direction: 'less',
    sentence: `${percentDisplay} less than last month`,
    monthToDateLabel,
    comparisonNote,
  };
}
