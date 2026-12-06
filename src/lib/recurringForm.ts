/**
 * Pure helpers, scheduling math, and validation for Recurring Rules screens.
 * Aligned strictly with supabase/migrations/0001_schema.sql,
 * 0007_apply_mutation.sql, and 0009_fix_generate_recurring_transactions.sql.
 */

import { CategoryRow, RecurringFrequency, RecurringRow, TransactionType } from '../db/types';
import {
  addDays,
  addMonths,
  getDayOfWeek,
  getDaysInMonth,
  isValidDateString,
  todayLocal,
} from './dates';
import { FULL_MONTH_NAMES } from './goalForm';
import { parseAmountToMinorUnits } from './money';
import { cleanAmountInputForParse } from './transactionForm';
import { MAX_NOTE_LENGTH } from './validation';

/**
 * Exact frequency values accepted by generate_recurring_transactions() and SQLite CHECK constraint.
 */
export const SERVER_RECURRING_FREQUENCIES: readonly RecurringFrequency[] = [
  'daily',
  'weekly',
  'biweekly',
  'bi-weekly',
  'monthly',
  'yearly',
  'annually',
] as const;

export const MAX_RECURRING_OCCURRENCES_PER_RUN = 400;

export interface RecurringFrequencyOption {
  value: RecurringFrequency;
  label: string;
}

/**
 * Distinct frequency options shown as chips in the UI (each is in SERVER_RECURRING_FREQUENCIES).
 */
export const RECURRING_FREQUENCY_OPTIONS: readonly RecurringFrequencyOption[] = [
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
] as const;

/**
 * Normalizes a frequency string and validates it against SERVER_RECURRING_FREQUENCIES.
 */
export function normalizeRecurringFrequency(freq: unknown): RecurringFrequency | null {
  if (typeof freq !== 'string') {
    return null;
  }
  const normalized = freq.trim().toLowerCase() as RecurringFrequency;
  return SERVER_RECURRING_FREQUENCIES.includes(normalized) ? normalized : null;
}

/**
 * Maps server alias frequencies ('bi-weekly', 'annually') to their canonical UI chip value.
 */
export function toCanonicalFrequencyChip(freq: RecurringFrequency): RecurringFrequency {
  if (freq === 'bi-weekly') return 'biweekly';
  if (freq === 'annually') return 'yearly';
  return freq;
}

/**
 * Returns the device's IANA time zone, falling back to "UTC" if unavailable.
 */
export function getDeviceTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (typeof tz === 'string' && tz.trim().length > 0) {
      return tz.trim();
    }
  } catch {
    // Fallback to UTC
  }
  return 'UTC';
}

export interface RecurringStartDateBounds {
  minDate: string;
  maxDate: string;
}

/**
 * Returns the allowed start date range for recurring rules:
 * today minus 1 year to today plus 5 years.
 */
export function getRecurringStartDateBounds(
  today: string = todayLocal()
): RecurringStartDateBounds {
  return {
    minDate: addMonths(today, -12),
    maxDate: addMonths(today, 60),
  };
}

/**
 * Checks whether a YYYY-MM-DD date string is within [today - 1 year, today + 5 years].
 */
export function isRecurringStartDateInRange(
  dateStr: string,
  today: string = todayLocal()
): boolean {
  if (typeof dateStr !== 'string' || !isValidDateString(dateStr)) {
    return false;
  }
  const { minDate, maxDate } = getRecurringStartDateBounds(today);
  return dateStr >= minDate && dateStr <= maxDate;
}

/**
 * Computes anchor_day for a given frequency and startDate.
 * Per 0001_schema.sql, 0007_apply_mutation.sql, and 0002_schema.ts,
 * anchor_day is NOT NULL and must be an integer between 1 and 31 for every frequency.
 * For monthly/yearly it controls day-of-month clamping; for other frequencies it is set to
 * startDate's day of month to satisfy the NOT NULL 1..31 constraint.
 */
export function computeAnchorDay(frequency: RecurringFrequency, startDate: string): number {
  const normalized = normalizeRecurringFrequency(frequency);
  if (!normalized) {
    throw new RangeError(`Unsupported recurring frequency: ${String(frequency)}`);
  }
  if (!isValidDateString(startDate)) {
    throw new RangeError(`Invalid start_date: ${startDate}`);
  }
  const day = parseInt(startDate.split('-')[2], 10);
  if (!Number.isInteger(day) || day < 1 || day > 31) {
    throw new RangeError(`Invalid day of month in start_date: ${startDate}`);
  }
  return day;
}

/**
 * Formats an integer day as an English ordinal (e.g. 1 -> "1st", 2 -> "2nd", 31 -> "31st").
 */
export function formatOrdinal(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return `${n}th`;
  }
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/**
 * Builds a plain-English schedule sentence from a recurring rule.
 * Examples:
 * - daily -> "Every day"
 * - weekly -> "Every week on Friday"
 * - biweekly -> "Every 2 weeks on Friday"
 * - monthly (anchor 31) -> "Every month on the 31st"
 * - yearly (Jan 15) -> "Every year on January 15th"
 */
export function formatRecurringScheduleSentence(rule: {
  frequency: string;
  start_date: string;
  anchor_day: number;
}): string {
  const freq = normalizeRecurringFrequency(rule.frequency);
  if (!freq) {
    return 'Custom schedule';
  }

  switch (freq) {
    case 'daily':
      return 'Every day';

    case 'weekly': {
      const weekday = isValidDateString(rule.start_date)
        ? getDayOfWeek(rule.start_date).dayName
        : 'day';
      return `Every week on ${weekday}`;
    }

    case 'biweekly':
    case 'bi-weekly': {
      const weekday = isValidDateString(rule.start_date)
        ? getDayOfWeek(rule.start_date).dayName
        : 'day';
      return `Every 2 weeks on ${weekday}`;
    }

    case 'monthly':
      return `Every month on the ${formatOrdinal(rule.anchor_day)}`;

    case 'yearly':
    case 'annually': {
      let monthName = 'year';
      if (isValidDateString(rule.start_date)) {
        const monthIdx = parseInt(rule.start_date.split('-')[1], 10) - 1;
        monthName = FULL_MONTH_NAMES[monthIdx] ?? 'month';
      }
      return `Every year on ${monthName} ${formatOrdinal(rule.anchor_day)}`;
    }
  }
}

function advanceOccurrenceDate(
  curDate: string,
  frequency: RecurringFrequency,
  anchorDay: number,
  startMonth: number
): string {
  switch (frequency) {
    case 'daily':
      return addDays(curDate, 1);

    case 'weekly':
      return addDays(curDate, 7);

    case 'biweekly':
    case 'bi-weekly':
      return addDays(curDate, 14);

    case 'monthly': {
      const [yStr, mStr] = curDate.split('-');
      const curY = parseInt(yStr, 10);
      const curM = parseInt(mStr, 10);
      const nextY = curM === 12 ? curY + 1 : curY;
      const nextM = curM === 12 ? 1 : curM + 1;
      const lastDay = getDaysInMonth(nextY, nextM);
      const targetDay = Math.min(anchorDay, lastDay);
      return `${String(nextY).padStart(4, '0')}-${String(nextM).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
    }

    case 'yearly':
    case 'annually': {
      const curY = parseInt(curDate.split('-')[0], 10);
      const nextY = curY + 1;
      const lastDay = getDaysInMonth(nextY, startMonth);
      const targetDay = Math.min(anchorDay, lastDay);
      return `${String(nextY).padStart(4, '0')}-${String(startMonth).padStart(2, '0')}-${String(targetDay).padStart(2, '0')}`;
    }
  }
}

export interface PastOccurrencesResult {
  count: number;
  capped: boolean;
}

/**
 * Counts how many occurrences will be generated by the server when a rule
 * with a past startDate (startDate < today) first syncs, matching
 * generate_recurring_transactions() in 0009_fix_generate_recurring_transactions.sql
 * up to the 400-per-run cap.
 *
 * Returns { count: 0, capped: false } if startDate >= today or inputs are invalid.
 */
export function countPastStartOccurrences(
  startDate: string,
  frequency: RecurringFrequency,
  anchorDay: number,
  today: string = todayLocal(),
  maxPerRun: number = MAX_RECURRING_OCCURRENCES_PER_RUN
): PastOccurrencesResult {
  const normFreq = normalizeRecurringFrequency(frequency);
  if (
    !normFreq ||
    !isValidDateString(startDate) ||
    !isValidDateString(today) ||
    startDate >= today ||
    maxPerRun <= 0
  ) {
    return { count: 0, capped: false };
  }

  const startMonth = parseInt(startDate.split('-')[1], 10);
  const clampedAnchor = Math.min(31, Math.max(1, Math.trunc(anchorDay)));

  let curDate = startDate;
  let count = 0;

  while (curDate <= today && count < maxPerRun) {
    count += 1;
    const nextCandidate = advanceOccurrenceDate(curDate, normFreq, clampedAnchor, startMonth);
    if (nextCandidate <= curDate) {
      break;
    }
    curDate = nextCandidate;
  }

  return {
    count,
    capped: curDate <= today,
  };
}

export interface RecurringCategoryChipItem {
  category: CategoryRow;
  isArchived: boolean;
}

function compareCategoriesByName(a: CategoryRow, b: CategoryRow): number {
  const cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  if (cmp !== 0) return cmp;
  return a.id.localeCompare(b.id);
}

/**
 * Builds selectable category chips for the Recurring form.
 * - Create mode: non-deleted, non-archived categories matching `type`.
 * - Edit mode: non-deleted, non-archived categories matching `type`, plus the
 *   rule's current category (marked isArchived) if it has since been archived.
 */
export function buildRecurringCategoryChips(params: {
  mode: 'create' | 'edit';
  type: TransactionType;
  categories: readonly CategoryRow[];
  currentCategoryId?: string;
}): RecurringCategoryChipItem[] {
  const { mode, type, categories, currentCategoryId } = params;

  const items: RecurringCategoryChipItem[] = categories
    .filter(
      (cat) =>
        cat.deleted_at === null &&
        cat.archived_at === null &&
        cat.type === type
    )
    .sort(compareCategoriesByName)
    .map((category) => ({ category, isArchived: false }));

  if (mode === 'edit' && currentCategoryId) {
    const existingCat = categories.find(
      (cat) => cat.id === currentCategoryId && cat.deleted_at === null && cat.type === type
    );
    if (
      existingCat &&
      existingCat.archived_at !== null &&
      !items.some((item) => item.category.id === existingCat.id)
    ) {
      items.unshift({ category: existingCat, isArchived: true });
    }
  }

  return items;
}

export interface RecurringFormFields {
  type: TransactionType;
  amountText: string;
  categoryId?: string | null;
  note?: string | null;
  frequency: string;
  startDate: string;
  decimals: number;
}

export interface RecurringFormErrors {
  type?: string;
  amount?: string;
  category?: string;
  note?: string;
  frequency?: string;
  startDate?: string;
}

export interface RecurringFormValidationResult {
  isValid: boolean;
  errors: RecurringFormErrors;
  amountMinor: number | null;
  normalizedFrequency: RecurringFrequency | null;
  anchorDay: number | null;
}

export interface ValidateRecurringFormOptions {
  mode?: 'create' | 'edit';
  today?: string;
  allowedExistingCategoryId?: string;
  allowedExistingStartDate?: string;
}

/**
 * Pure validation for Recurring create/edit form.
 * Validates type, amount (> 0 and <= MAX_AMOUNT), category (active, non-deleted, matching type),
 * note length (<= MAX_NOTE_LENGTH), frequency (only SERVER_RECURRING_FREQUENCIES),
 * and startDate (today - 1y to today + 5y).
 */
export function validateRecurringForm(
  fields: RecurringFormFields,
  categories: readonly CategoryRow[],
  options?: ValidateRecurringFormOptions
): RecurringFormValidationResult {
  const errors: RecurringFormErrors = {};
  const mode = options?.mode ?? 'create';
  const today = options?.today ?? todayLocal();

  if (fields.type !== 'income' && fields.type !== 'expense') {
    errors.type = 'Select Expense or Income';
  }

  // Validate amount
  let amountMinor: number | null = null;
  const cleanedAmount = cleanAmountInputForParse(fields.amountText);
  if (!cleanedAmount || cleanedAmount === '0') {
    errors.amount = 'Enter an amount above 0';
  } else {
    const parsed = parseAmountToMinorUnits(cleanedAmount, fields.decimals);
    if (!parsed.ok) {
      if (parsed.error === 'EXCEEDS_MAX_AMOUNT') {
        errors.amount = 'Amount exceeds maximum allowed';
      } else if (parsed.error === 'ZERO_NOT_ALLOWED' || parsed.error === 'EMPTY_INPUT') {
        errors.amount = 'Enter an amount above 0';
      } else {
        errors.amount = 'Enter a valid amount';
      }
    } else if (parsed.value <= 0) {
      errors.amount = 'Enter an amount above 0';
    } else {
      amountMinor = parsed.value;
    }
  }

  // Validate category: exists, non-deleted, matching type, and non-archived (unless existing in edit)
  const selectedCategory = fields.categoryId
    ? categories.find((c) => c.id === fields.categoryId)
    : undefined;
  if (!selectedCategory || selectedCategory.deleted_at !== null) {
    errors.category = 'Pick a category';
  } else if (selectedCategory.type !== fields.type) {
    errors.category = 'Category does not match the selected type';
  } else if (
    selectedCategory.archived_at !== null &&
    !(mode === 'edit' && selectedCategory.id === options?.allowedExistingCategoryId)
  ) {
    errors.category = 'Archived categories cannot be selected';
  }

  // Validate note length
  if (fields.note && fields.note.length > MAX_NOTE_LENGTH) {
    errors.note = `Note must be ${MAX_NOTE_LENGTH} characters or less`;
  }

  // Validate frequency strictly against server allowlist
  const normalizedFrequency = normalizeRecurringFrequency(fields.frequency);
  if (!normalizedFrequency) {
    errors.frequency = 'Pick a valid frequency';
  }

  // Validate startDate
  const isExistingLockedStartDate =
    mode === 'edit' &&
    options?.allowedExistingStartDate !== undefined &&
    fields.startDate === options.allowedExistingStartDate &&
    isValidDateString(fields.startDate);

  if (!isExistingLockedStartDate && !isRecurringStartDateInRange(fields.startDate, today)) {
    errors.startDate = 'Pick a start date between 1 year ago and 5 years ahead';
  }

  const anchorDay =
    normalizedFrequency && isValidDateString(fields.startDate)
      ? computeAnchorDay(normalizedFrequency, fields.startDate)
      : null;

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    amountMinor,
    normalizedFrequency,
    anchorDay,
  };
}

/**
 * Sorts recurring rules with active rules first, then paused rules,
 * ordered by created_at ASC, id ASC within each group.
 */
export function sortRecurringRules(rules: readonly RecurringRow[]): RecurringRow[] {
  return [...rules]
    .filter((r) => r.deleted_at === null)
    .sort((a, b) => {
      if (a.is_active !== b.is_active) {
        return b.is_active - a.is_active;
      }
      const createdCmp = a.created_at.localeCompare(b.created_at);
      if (createdCmp !== 0) return createdCmp;
      return a.id.localeCompare(b.id);
    });
}
