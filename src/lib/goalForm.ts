/**
 * Pure form helpers, month-picker math, and validation for Goals screens.
 * Follows PRD v4.0 Sections 5.1, 5.4, 6.3 and Large text rules.
 */

import { GoalRow } from '../db/types';
import { amountKeypadReducer } from './amountKeypad';
import {
  addMonths,
  firstOfMonth,
  isValidDateString,
  todayLocal,
} from './dates';
import { parseAmountToMinorUnits } from './money';
import { cleanAmountInputForParse } from './transactionForm';

export const GOAL_MAX_NAME_LENGTH = 40;
export const GOAL_MONTH_MIN_OFFSET = -12;
export const GOAL_MONTH_MAX_OFFSET = 24;

export const FULL_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const SHORT_MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/**
 * Formats 'YYYY-MM-01' or 'YYYY-MM' into 'Month YYYY' (e.g. 'December 2026').
 */
export function formatMonthYearLabel(dateOrMonth: string): string {
  const [yStr, mStr] = dateOrMonth.split('-');
  const mIndex = parseInt(mStr, 10) - 1;
  const name = FULL_MONTH_NAMES[mIndex] ?? mStr;
  return `${name} ${yStr}`;
}

/**
 * Formats 'YYYY-MM-01' or 'YYYY-MM' into 'Mon YYYY' (e.g. 'Dec 2026').
 */
export function formatShortMonthYear(dateOrMonth: string): string {
  const [yStr, mStr] = dateOrMonth.split('-');
  const mIndex = parseInt(mStr, 10) - 1;
  const name = SHORT_MONTH_NAMES[mIndex] ?? mStr;
  return `${name} ${yStr}`;
}

export interface GoalMonthBounds {
  currentMonth: string;
  minMonth: string;
  maxMonth: string;
}

/**
 * Returns the inclusive month bounds for goal creation/editing:
 * 12 months back to 24 months ahead of the reference month (default: local today).
 */
export function getGoalMonthBounds(referenceDate: string = todayLocal()): GoalMonthBounds {
  const currentMonth = firstOfMonth(referenceDate);
  return {
    currentMonth,
    minMonth: firstOfMonth(addMonths(currentMonth, GOAL_MONTH_MIN_OFFSET)),
    maxMonth: firstOfMonth(addMonths(currentMonth, GOAL_MONTH_MAX_OFFSET)),
  };
}

/**
 * Returns true if `month` is a valid first-of-month calendar date (YYYY-MM-01)
 * within [12 months back, 24 months ahead] of referenceDate.
 */
export function isGoalMonthInRange(
  month: string,
  referenceDate: string = todayLocal()
): boolean {
  if (typeof month !== 'string' || !isValidDateString(month) || !month.endsWith('-01')) {
    return false;
  }
  const { minMonth, maxMonth } = getGoalMonthBounds(referenceDate);
  return month >= minMonth && month <= maxMonth;
}

/**
 * Computes the initial 12-month window start ('YYYY-MM-01') for the goal month picker.
 * Defaults to currentMonth (showing the next 12 months) when selectedMonth is within
 * [currentMonth, currentMonth + 11], otherwise shifts to include selectedMonth.
 */
export function getInitialGoalPickerStart(
  selectedGoalMonth: string,
  referenceDate: string = todayLocal()
): string {
  const { currentMonth, minMonth, maxMonth } = getGoalMonthBounds(referenceDate);
  const maxWindowStart = firstOfMonth(addMonths(maxMonth, -11));
  const next12End = firstOfMonth(addMonths(currentMonth, 11));

  if (selectedGoalMonth >= currentMonth && selectedGoalMonth <= next12End) {
    return currentMonth;
  }
  if (selectedGoalMonth < currentMonth) {
    return selectedGoalMonth >= minMonth ? minMonth : selectedGoalMonth;
  }
  const plus12Start = firstOfMonth(addMonths(currentMonth, 12));
  const plus12End = firstOfMonth(addMonths(plus12Start, 11));
  if (selectedGoalMonth <= plus12End) {
    return plus12Start;
  }
  return maxWindowStart;
}

/**
 * Returns 12 consecutive 'YYYY-MM-01' month strings starting from `windowStart`.
 */
export function getGoalPickerMonths(windowStart: string): string[] {
  const normalized = firstOfMonth(windowStart);
  const months: string[] = [];
  for (let i = 0; i < 12; i++) {
    months.push(firstOfMonth(addMonths(normalized, i)));
  }
  return months;
}

/**
 * Shifts the 12-month picker window by -12 or +12 months, clamped to [minMonth, maxWindowStart].
 */
export function shiftGoalPickerWindow(
  windowStart: string,
  direction: -1 | 1,
  referenceDate: string = todayLocal()
): string {
  const { minMonth, maxMonth } = getGoalMonthBounds(referenceDate);
  const maxWindowStart = firstOfMonth(addMonths(maxMonth, -11));
  const candidate = firstOfMonth(addMonths(firstOfMonth(windowStart), direction * 12));

  if (candidate < minMonth) {
    return minMonth;
  }
  if (candidate > maxWindowStart) {
    return maxWindowStart;
  }
  return candidate;
}

/**
 * Applies amountKeypadReducer rules to typed or pasted text from a TextInput.
 * Preserves all keypad invariants: no leading zeros, max 1 decimal, respects currency
 * decimal places, leading '.' -> '0.', and blocks edits exceeding MAX_AMOUNT.
 */
export function sanitizeAmountTextInput(
  prevText: string,
  nextText: string,
  decimals: number
): string {
  if (nextText === '') {
    return amountKeypadReducer(prevText, { type: 'clear' }, decimals);
  }
  if (nextText === prevText) {
    return prevText;
  }
  if (nextText.length === prevText.length - 1 && prevText.startsWith(nextText)) {
    return amountKeypadReducer(prevText, { type: 'backspace' }, decimals);
  }
  if (nextText.length === prevText.length + 1 && nextText.startsWith(prevText)) {
    const ch = nextText.charAt(nextText.length - 1);
    if (ch === '.') {
      return amountKeypadReducer(prevText, { type: 'decimal' }, decimals);
    }
    if (/^[0-9]$/.test(ch)) {
      return amountKeypadReducer(prevText, { type: 'digit', digit: ch }, decimals);
    }
    return prevText;
  }

  let acc = '';
  for (let i = 0; i < nextText.length; i++) {
    const ch = nextText.charAt(i);
    if (ch === '.') {
      acc = amountKeypadReducer(acc, { type: 'decimal' }, decimals);
    } else if (/^[0-9]$/.test(ch)) {
      acc = amountKeypadReducer(acc, { type: 'digit', digit: ch }, decimals);
    }
  }
  return acc;
}

export interface GoalFormFields {
  name: string;
  targetAmountText: string;
  month: string;
  decimals: number;
}

export interface GoalFormErrors {
  name?: string;
  targetAmount?: string;
  month?: string;
}

export interface GoalFormValidationResult {
  isValid: boolean;
  errors: GoalFormErrors;
  targetAmountMinor: number | null;
}

/**
 * Validates Goal Form fields with user-facing inline messages.
 */
export function validateGoalForm(
  fields: GoalFormFields,
  options?: { referenceDate?: string; allowedExistingMonth?: string }
): GoalFormValidationResult {
  const errors: GoalFormErrors = {};
  const trimmedName = fields.name.trim();

  if (trimmedName.length === 0) {
    errors.name = 'Name is required';
  } else if (trimmedName.length > GOAL_MAX_NAME_LENGTH) {
    errors.name = `Name must be ${GOAL_MAX_NAME_LENGTH} characters or less`;
  }

  let targetAmountMinor: number | null = null;
  const cleanedAmount = cleanAmountInputForParse(fields.targetAmountText);
  if (!cleanedAmount || cleanedAmount === '0') {
    errors.targetAmount = 'Enter a target amount above 0';
  } else {
    const parsed = parseAmountToMinorUnits(cleanedAmount, fields.decimals);
    if (!parsed.ok) {
      if (parsed.error === 'EXCEEDS_MAX_AMOUNT') {
        errors.targetAmount = 'Amount exceeds maximum allowed';
      } else if (parsed.error === 'ZERO_NOT_ALLOWED' || parsed.error === 'EMPTY_INPUT') {
        errors.targetAmount = 'Enter a target amount above 0';
      } else {
        errors.targetAmount = 'Enter a valid amount';
      }
    } else if (parsed.value <= 0) {
      errors.targetAmount = 'Enter a target amount above 0';
    } else {
      targetAmountMinor = parsed.value;
    }
  }

  const isValidMonthFormat =
    typeof fields.month === 'string' &&
    isValidDateString(fields.month) &&
    fields.month.endsWith('-01');

  const isAllowedMonth =
    isValidMonthFormat &&
    (isGoalMonthInRange(fields.month, options?.referenceDate) ||
      fields.month === options?.allowedExistingMonth);

  if (!isAllowedMonth) {
    errors.month = 'Pick a valid month within range';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    targetAmountMinor,
  };
}

export interface GoalMonthGroup {
  month: string;
  label: string;
  goals: GoalRow[];
}

/**
 * Groups goals outside the selected month by month (preserving month DESC order).
 */
export function groupOtherMonthGoals(
  allGoals: readonly GoalRow[],
  selectedMonth: string
): GoalMonthGroup[] {
  const byMonth = new Map<string, GoalRow[]>();

  for (const goal of allGoals) {
    if (goal.deleted_at !== null || goal.month === selectedMonth) {
      continue;
    }
    const existing = byMonth.get(goal.month);
    if (existing) {
      existing.push(goal);
    } else {
      byMonth.set(goal.month, [goal]);
    }
  }

  const sortedMonths = Array.from(byMonth.keys()).sort((a, b) => b.localeCompare(a));
  return sortedMonths.map((month) => ({
    month,
    label: formatMonthYearLabel(month),
    goals: byMonth.get(month) ?? [],
  }));
}
