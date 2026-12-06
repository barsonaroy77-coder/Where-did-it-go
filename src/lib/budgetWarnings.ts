/**
 * Budget threshold warning helpers (PRD v4.0 Section 6.4).
 * Compares a category's budget status for the transaction's calendar month
 * BEFORE and AFTER saving an expense, returning a toast payload only when the
 * warning level increases (ok -> warning, ok -> over, warning -> over).
 */

import { DbLike, TransactionType } from '../db/types';
import { getBudgetForCategory, spentByCategory } from '../db/repositories/budgets';
import { getCategory } from '../db/repositories/categories';
import { BudgetHealth, budgetStatus, BudgetStatusResult } from './calculations';
import { monthKey } from './dates';
import { formatMoneyDisplay } from './money';

export interface CategoryBudgetSnapshot {
  categoryId: string;
  month: string; // 'YYYY-MM'
  categoryName: string;
  status: BudgetStatusResult;
}

export interface BudgetWarningToast {
  message: string;
  variant: 'default' | 'error';
  level: BudgetHealth;
}

const LEVEL_RANK: Record<BudgetHealth, number> = {
  ok: 0,
  warning: 1,
  over: 2,
};

/**
 * Pure comparison helper between before and after budget statuses.
 * Returns null if there is no active budget or if the warning level did not increase.
 * Jumping from ok (<80%) directly to over (>=100%) produces only the exceeded/100% toast.
 */
export function evaluateBudgetWarning(params: {
  before: BudgetStatusResult | null;
  after: BudgetStatusResult | null;
  categoryName: string;
  currencyCode: string;
  currencyDecimals: number;
}): BudgetWarningToast | null {
  const { before, after, categoryName, currencyCode, currencyDecimals } = params;

  if (!after) {
    return null;
  }

  const beforeRank = before ? LEVEL_RANK[before.status] : 0;
  const afterRank = LEVEL_RANK[after.status];

  if (afterRank <= beforeRank) {
    return null;
  }

  if (after.status === 'over') {
    if (after.exceededAmount > 0) {
      const exceededFormatted = formatMoneyDisplay(
        after.exceededAmount,
        currencyDecimals,
        currencyCode,
        { sign: 'never' }
      );
      return {
        level: 'over',
        variant: 'error',
        message: `${categoryName} budget exceeded by ${exceededFormatted}`,
      };
    }
    return {
      level: 'over',
      variant: 'error',
      message: `${categoryName} budget: 100% used`,
    };
  }

  if (after.status === 'warning') {
    const pct = Math.floor(after.percent + 1e-9);
    return {
      level: 'warning',
      variant: 'default',
      message: `${categoryName} budget: ${pct}% used`,
    };
  }

  return null;
}

/**
 * Reads a category's active budget status for the calendar month of `dateOrMonth`
 * directly from SQLite. Returns null if there is no active budget or non-expense category.
 */
export async function getCategoryBudgetSnapshot(
  db: DbLike,
  categoryId: string,
  dateOrMonth: string
): Promise<CategoryBudgetSnapshot | null> {
  const budget = await getBudgetForCategory(db, categoryId);
  if (!budget) {
    return null;
  }

  const category = await getCategory(db, categoryId);
  if (!category || category.type !== 'expense') {
    return null;
  }

  const targetMonth = monthKey(dateOrMonth);
  const spentMap = await spentByCategory(db, targetMonth);
  const spent = spentMap[categoryId] ?? 0;

  return {
    categoryId,
    month: targetMonth,
    categoryName: category.name,
    status: budgetStatus(spent, budget.monthly_limit),
  };
}

/**
 * Computes the AFTER status from SQLite and compares it with `beforeSnapshot`
 * for the saved transaction's month and category. Ignores income transactions.
 */
export async function checkBudgetWarningAfterSave(
  db: DbLike,
  params: {
    type: TransactionType;
    categoryId: string;
    date: string;
    beforeSnapshot: CategoryBudgetSnapshot | null;
    currencyCode: string;
    currencyDecimals: number;
  }
): Promise<BudgetWarningToast | null> {
  if (params.type !== 'expense') {
    return null;
  }

  const targetMonth = monthKey(params.date);
  const afterSnapshot = await getCategoryBudgetSnapshot(db, params.categoryId, targetMonth);
  if (!afterSnapshot) {
    return null;
  }

  const matchedBefore =
    params.beforeSnapshot &&
    params.beforeSnapshot.categoryId === params.categoryId &&
    params.beforeSnapshot.month === targetMonth
      ? params.beforeSnapshot.status
      : null;

  return evaluateBudgetWarning({
    before: matchedBefore,
    after: afterSnapshot.status,
    categoryName: afterSnapshot.categoryName,
    currencyCode: params.currencyCode,
    currencyDecimals: params.currencyDecimals,
  });
}
