/**
 * Pure form helpers and display calculations for Budgets list and form screens.
 * Follows PRD v4.0 Sections 6.4, 10 and Large text rules.
 */

import { BudgetRow, CategoryRow } from '../db/types';
import { BudgetHealth, budgetStatus, BudgetStatusResult } from './calculations';
import { MAX_AMOUNT, formatMoneyDisplay, parseAmountToMinorUnits } from './money';
import { cleanAmountInputForParse } from './transactionForm';

export interface BudgetCategoryChipItem {
  category: CategoryRow;
  isArchived: boolean;
}

function compareCategoriesByName(a: CategoryRow, b: CategoryRow): number {
  const cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  if (cmp !== 0) return cmp;
  return a.id.localeCompare(b.id);
}

/**
 * Builds selectable expense category chips for the Budget form:
 * - Create mode: non-deleted, non-archived EXPENSE categories without an active budget.
 * - Edit mode: active expense categories without another active budget, plus the
 *   budget's current category (marked isArchived if archived).
 */
export function buildBudgetCategoryChips(params: {
  mode: 'create' | 'edit';
  categories: readonly CategoryRow[];
  activeBudgets: readonly BudgetRow[];
  currentBudgetId?: string;
  currentCategoryId?: string;
}): BudgetCategoryChipItem[] {
  const {
    mode,
    categories,
    activeBudgets,
    currentBudgetId,
    currentCategoryId,
  } = params;

  const takenCategoryIds = new Set(
    activeBudgets
      .filter((b) => b.deleted_at === null && b.id !== currentBudgetId)
      .map((b) => b.category_id)
  );

  const activeAvailable = categories
    .filter(
      (cat) =>
        cat.deleted_at === null &&
        cat.archived_at === null &&
        cat.type === 'expense' &&
        !takenCategoryIds.has(cat.id)
    )
    .sort(compareCategoriesByName)
    .map((category) => ({ category, isArchived: false }));

  if (mode === 'edit' && currentCategoryId) {
    const currentCat = categories.find(
      (cat) => cat.id === currentCategoryId && cat.deleted_at === null
    );
    if (
      currentCat &&
      currentCat.archived_at !== null &&
      !activeAvailable.some((item) => item.category.id === currentCat.id)
    ) {
      activeAvailable.unshift({ category: currentCat, isArchived: true });
    }
  }

  return activeAvailable;
}

export interface BudgetFormFields {
  categoryId?: string;
  monthlyLimitText: string;
  decimals: number;
}

export interface BudgetFormErrors {
  category?: string;
  monthlyLimit?: string;
}

export interface BudgetFormValidationResult {
  isValid: boolean;
  errors: BudgetFormErrors;
  monthlyLimitMinor: number | null;
}

/**
 * Validates Budget Form fields with inline messages.
 */
export function validateBudgetForm(
  fields: BudgetFormFields,
  selectableCategoryIds: ReadonlySet<string>
): BudgetFormValidationResult {
  const errors: BudgetFormErrors = {};

  if (!fields.categoryId || !selectableCategoryIds.has(fields.categoryId)) {
    errors.category = 'Pick an expense category';
  }

  let monthlyLimitMinor: number | null = null;
  const cleaned = cleanAmountInputForParse(fields.monthlyLimitText);
  if (!cleaned || cleaned === '0') {
    errors.monthlyLimit = 'Enter a monthly limit above 0';
  } else {
    const parsed = parseAmountToMinorUnits(cleaned, fields.decimals);
    if (!parsed.ok) {
      if (parsed.error === 'EXCEEDS_MAX_AMOUNT') {
        errors.monthlyLimit = 'Amount exceeds maximum allowed';
      } else if (parsed.error === 'ZERO_NOT_ALLOWED' || parsed.error === 'EMPTY_INPUT') {
        errors.monthlyLimit = 'Enter a monthly limit above 0';
      } else {
        errors.monthlyLimit = 'Enter a valid amount';
      }
    } else if (parsed.value <= 0) {
      errors.monthlyLimit = 'Enter a monthly limit above 0';
    } else {
      monthlyLimitMinor = parsed.value;
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    monthlyLimitMinor,
  };
}

export interface BudgetDisplayState {
  statusResult: BudgetStatusResult;
  health: BudgetHealth;
  progress: number;
  percentInt: number;
  chipText: string;
  spentFormatted: string;
  limitFormatted: string;
  exceededFormatted: string | null;
  progressAccessibilityLabel: string;
}

/**
 * Computes all display strings, progress ratio, and accessibility label for a budget item.
 * - Below 80%: "OK"
 * - 80% to 99%: "N% used"
 * - 100% exactly: "100% used"
 * - Above 100%: "Over by X"
 */
export function getBudgetDisplayState(
  spent: number,
  limit: number,
  categoryName: string,
  currencyCode: string,
  currencyDecimals: number
): BudgetDisplayState {
  const statusResult = budgetStatus(spent, limit);
  const progress = Math.min(1, Math.max(0, statusResult.percent / 100));
  const percentInt = Math.floor(statusResult.percent + 1e-9);

  const spentFormatted = formatMoneyDisplay(spent, currencyDecimals, currencyCode, {
    sign: 'never',
  });
  const limitFormatted = formatMoneyDisplay(limit, currencyDecimals, currencyCode, {
    sign: 'never',
  });

  let exceededFormatted: string | null = null;
  let chipText: string;

  if (statusResult.status === 'over') {
    if (statusResult.exceededAmount > 0) {
      exceededFormatted = formatMoneyDisplay(
        statusResult.exceededAmount,
        currencyDecimals,
        currencyCode,
        { sign: 'never' }
      );
      chipText = `Over by ${exceededFormatted}`;
    } else {
      chipText = '100% used';
    }
  } else if (statusResult.status === 'warning') {
    chipText = `${percentInt}% used`;
  } else {
    chipText = 'OK';
  }

  const baseLabel = `${categoryName} budget, ${percentInt} percent used, ${spentFormatted} of ${limitFormatted}`;
  const progressAccessibilityLabel = exceededFormatted
    ? `${baseLabel}, over by ${exceededFormatted}`
    : baseLabel;

  return {
    statusResult,
    health: statusResult.status,
    progress,
    percentInt,
    chipText,
    spentFormatted,
    limitFormatted,
    exceededFormatted,
    progressAccessibilityLabel,
  };
}

export interface BudgetListItemView {
  budget: BudgetRow;
  category: CategoryRow | null;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  isArchived: boolean;
  spent: number;
  exceedsMax: boolean;
  display: BudgetDisplayState;
}

/**
 * Builds and sorts budget list items by percentage used descending (deterministic tie-break).
 */
export function buildSortedBudgetList(params: {
  budgets: readonly BudgetRow[];
  categories: readonly CategoryRow[];
  spentByCategoryMap: Readonly<Record<string, number>>;
  currencyCode: string;
  currencyDecimals: number;
}): { items: BudgetListItemView[]; exceedsMax: boolean } {
  const {
    budgets,
    categories,
    spentByCategoryMap,
    currencyCode,
    currencyDecimals,
  } = params;

  const catMap = new Map<string, CategoryRow>();
  for (const cat of categories) {
    catMap.set(cat.id, cat);
  }

  let anyExceedsMax = false;
  const items: BudgetListItemView[] = [];

  for (const budget of budgets) {
    if (budget.deleted_at !== null) {
      continue;
    }
    const category = catMap.get(budget.category_id) ?? null;
    const categoryName = category?.name ?? 'Category';
    const categoryIcon = category?.icon ?? '';
    const categoryColor = category?.color ?? '#FFE600';
    const isArchived = category?.archived_at !== null && category?.archived_at !== undefined;
    const spent = spentByCategoryMap[budget.category_id] ?? 0;
    const itemExceedsMax = spent > MAX_AMOUNT || budget.monthly_limit > MAX_AMOUNT;
    if (itemExceedsMax) {
      anyExceedsMax = true;
    }

    const display = getBudgetDisplayState(
      spent,
      budget.monthly_limit,
      categoryName,
      currencyCode,
      currencyDecimals
    );

    items.push({
      budget,
      category,
      categoryName,
      categoryIcon,
      categoryColor,
      isArchived,
      spent,
      exceedsMax: itemExceedsMax,
      display,
    });
  }

  items.sort((a, b) => {
    const pctDiff = b.display.statusResult.percent - a.display.statusResult.percent;
    if (pctDiff !== 0) return pctDiff;
    const nameCmp = a.categoryName.localeCompare(b.categoryName, undefined, {
      sensitivity: 'base',
    });
    if (nameCmp !== 0) return nameCmp;
    return a.budget.id.localeCompare(b.budget.id);
  });

  return { items, exceedsMax: anyExceedsMax };
}
