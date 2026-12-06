/**
 * Pure builders for chart captions, accessibility labels, month labels,
 * and plain "Show numbers" data table rows.
 * Ensures every chart has a textual equivalent (PRD v4.0 Section 10).
 */

import { safeSumMoney } from '@/lib/insights';
import { formatMoneyDisplay } from '@/lib/money';
import { FULL_MONTH_NAMES, SHORT_MONTH_NAMES } from '@/lib/goalForm';

export interface MonthlyChartPoint {
  month: string; // 'YYYY-MM-01' or 'YYYY-MM'
  income: number;
  spent: number;
  saved: number;
  isMonthToDate?: boolean;
}

export interface MonthlyChartTableRow {
  key: string;
  monthLabel: string;
  income: string;
  spent: string;
  saved: string;
  isMonthToDate: boolean;
}

export interface CategoryChartItem {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  amount: number;
  percent: number;
  isOther?: boolean;
}

export interface CategoryChartTableRow {
  key: string;
  name: string;
  amount: string;
  percent: string;
}

const MONTH_INITIALS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'] as const;

function parseMonthIndex(month: string): { year: string; monthIndex: number } {
  const parts = month.split('-');
  const year = parts[0] ?? '';
  const m = parseInt(parts[1] ?? '1', 10);
  return { year, monthIndex: Number.isFinite(m) ? m - 1 : 0 };
}

/**
 * Returns single-letter month initial ('J', 'F', ..., 'D') for axis labels.
 */
export function getMonthInitial(month: string): string {
  const { monthIndex } = parseMonthIndex(month);
  return MONTH_INITIALS[monthIndex] ?? '?';
}

/**
 * Returns 3-letter short month name ('Jan', 'Feb', ...) for compact captions.
 */
export function getShortMonthName(month: string): string {
  const { monthIndex } = parseMonthIndex(month);
  return SHORT_MONTH_NAMES[monthIndex] ?? '';
}

/**
 * Returns full month name ('January', 'February', ...) for accessibility text.
 */
export function getFullMonthName(month: string): string {
  const { monthIndex } = parseMonthIndex(month);
  return FULL_MONTH_NAMES[monthIndex] ?? '';
}

/**
 * Returns 'Mon YYYY' (e.g. 'Dec 2026') for table rows.
 */
export function getShortMonthYearLabel(month: string): string {
  const { year, monthIndex } = parseMonthIndex(month);
  const shortName = SHORT_MONTH_NAMES[monthIndex] ?? '';
  return `${shortName} ${year}`.trim();
}

/**
 * Builds the visible one-line caption for the Savings Trend LineChart:
 * - "Saved each month" for past ranges
 * - "Saved each month (<Mon> is month to date)" when an ongoing month is included
 */
export function buildSavingsTrendCaption(
  items: readonly MonthlyChartPoint[]
): string {
  const mtdItem = items.find((item) => item.isMonthToDate);
  if (mtdItem) {
    const shortName = getShortMonthName(mtdItem.month);
    return `Saved each month (${shortName} is month to date)`;
  }
  return 'Saved each month';
}

/**
 * Builds the screen-reader accessibilityLabel for Savings Trend LineChart
 * listing every month and its formatted saved amount.
 */
export function buildSavingsTrendAccessibilityLabel(
  items: readonly MonthlyChartPoint[],
  currencyCode: string,
  decimals: number
): string {
  if (items.length === 0) {
    return 'Savings trend: no monthly data';
  }

  const parts = items.map((item) => {
    const monthLabel = getFullMonthName(item.month) || item.month;
    const { year } = parseMonthIndex(item.month);
    const savedStr = formatMoneyDisplay(item.saved, decimals, currencyCode, {
      sign: item.saved === 0 ? 'never' : 'always',
    });
    const mtdSuffix = item.isMonthToDate ? ' month to date' : '';
    return `${monthLabel} ${year}${mtdSuffix} ${savedStr}`;
  });

  return `Savings trend: ${parts.join(', ')}`;
}

/**
 * Builds the visible one-line caption for the Income vs Spent GroupedBarChart.
 */
export function buildIncomeSpentCaption(
  items: readonly MonthlyChartPoint[],
  currencyCode: string,
  decimals: number
): string {
  if (items.length === 0) {
    return 'No transactions in this range';
  }

  const incomeSum = safeSumMoney(items.map((i) => i.income));
  const spentSum = safeSumMoney(items.map((i) => i.spent));

  if (!incomeSum.ok || !spentSum.ok) {
    return 'Totals exceed supported range';
  }

  if (incomeSum.total === 0 && spentSum.total === 0) {
    return 'No transactions in this range';
  }

  const incStr = formatMoneyDisplay(incomeSum.total, decimals, currencyCode, {
    sign: 'never',
  });
  const spStr = formatMoneyDisplay(spentSum.total, decimals, currencyCode, {
    sign: 'never',
  });

  return `Total income ${incStr}, spent ${spStr}`;
}

/**
 * Builds the screen-reader accessibilityLabel for Income vs Spent GroupedBarChart
 * listing every month's income, spent, and saved figures.
 */
export function buildIncomeSpentAccessibilityLabel(
  items: readonly MonthlyChartPoint[],
  currencyCode: string,
  decimals: number
): string {
  if (items.length === 0) {
    return 'Income vs spent: no monthly data';
  }

  const parts = items.map((item) => {
    const monthLabel = getFullMonthName(item.month) || item.month;
    const { year } = parseMonthIndex(item.month);
    const incStr = formatMoneyDisplay(item.income, decimals, currencyCode, {
      sign: 'never',
    });
    const spStr = formatMoneyDisplay(item.spent, decimals, currencyCode, {
      sign: 'never',
    });
    const mtdSuffix = item.isMonthToDate ? ' month to date' : '';
    return `${monthLabel} ${year}${mtdSuffix}: income ${incStr}, spent ${spStr}`;
  });

  return `Income vs spent: ${parts.join('; ')}`;
}

/**
 * Builds the visible one-line caption for Category Breakdown HorizontalBarList.
 */
export function buildCategoryBreakdownCaption(
  items: readonly CategoryChartItem[],
  currencyCode: string,
  decimals: number,
  monthName: string
): string {
  if (items.length === 0) {
    return `No spending in ${monthName}.`;
  }
  const top = items[0];
  const topAmt = formatMoneyDisplay(top.amount, decimals, currencyCode, {
    sign: 'never',
  });
  return `Top category: ${top.name} ${top.percent}% (${topAmt})`;
}

/**
 * Builds the screen-reader accessibilityLabel for Category Breakdown HorizontalBarList
 * listing all categories, formatted amounts, and percentages.
 */
export function buildCategoryBreakdownAccessibilityLabel(
  items: readonly CategoryChartItem[],
  currencyCode: string,
  decimals: number,
  monthName: string
): string {
  if (items.length === 0) {
    return `Category breakdown for ${monthName}: no spending`;
  }
  const parts = items.map((item) => {
    const amt = formatMoneyDisplay(item.amount, decimals, currencyCode, {
      sign: 'never',
    });
    return `${item.name} ${amt} (${item.percent}%)`;
  });
  return `Spending breakdown in ${monthName}: ${parts.join(', ')}`;
}

/**
 * Builds plain data table rows for the "Show numbers" toggle on LineChart
 * and GroupedBarChart (month, income, spent, saved, formatted with account currency).
 */
export function buildMonthlyChartTableRows(
  items: readonly MonthlyChartPoint[],
  currencyCode: string,
  decimals: number
): MonthlyChartTableRow[] {
  return items.map((item) => {
    const monthLabel = getShortMonthYearLabel(item.month);
    return {
      key: item.month,
      monthLabel: item.isMonthToDate ? `${monthLabel} (MTD)` : monthLabel,
      income: formatMoneyDisplay(item.income, decimals, currencyCode, {
        sign: 'never',
      }),
      spent: formatMoneyDisplay(item.spent, decimals, currencyCode, {
        sign: 'never',
      }),
      saved: formatMoneyDisplay(item.saved, decimals, currencyCode, {
        sign: item.saved === 0 ? 'never' : 'always',
      }),
      isMonthToDate: Boolean(item.isMonthToDate),
    };
  });
}

/**
 * Builds plain data table rows for the "Show numbers" toggle on HorizontalBarList.
 */
export function buildCategoryTableRows(
  items: readonly CategoryChartItem[],
  currencyCode: string,
  decimals: number
): CategoryChartTableRow[] {
  return items.map((item) => ({
    key: item.categoryId,
    name: item.name,
    amount: formatMoneyDisplay(item.amount, decimals, currencyCode, {
      sign: 'never',
    }),
    percent: `${item.percent}%`,
  }));
}
