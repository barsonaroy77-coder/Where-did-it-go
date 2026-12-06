/**
 * Pure monetary math and string parsing utilities for Where Did It Go?
 * Follows PRD v4.0 Section 5.1 and AGENTS.md rules.
 *
 * All money is represented internally as positive integer minor units (cents/paise).
 * NO floating-point arithmetic is used for money conversion or calculations.
 */

import { getCurrency } from './currencies';

export const MAX_AMOUNT = 9007199254740991; // Number.MAX_SAFE_INTEGER

export type MoneyParseErrorCode =
  | 'EMPTY_INPUT'
  | 'INVALID_FORMAT'
  | 'ZERO_NOT_ALLOWED'
  | 'NEGATIVE_NOT_ALLOWED'
  | 'UNSUPPORTED_DECIMALS'
  | 'TOO_MANY_DECIMAL_PLACES'
  | 'EXCEEDS_MAX_AMOUNT';

export type MoneyParseResult =
  | { ok: true; value: number }
  | { ok: false; error: MoneyParseErrorCode };

/**
 * Parses user string input into minor units (integer cents/paise).
 * STRING-BASED conversion only (split on decimal point, never parseFloat or multiplication).
 *
 * Rules:
 * - Decimals must be an integer between 0 and 4 (JPY = 0, INR/USD = 2).
 * - Accept only digits with at most one "." as decimal separator, trimmed.
 * - Reject: empty, zero, negative, "+" or "-" signs, exponent notation, letters,
 *   commas, more than one ".", more decimal places than allowed, "." with no digits,
 *   and values above MAX_AMOUNT.
 *
 * Decision on ".5" and "1.":
 * - ".5" is REJECTED. In financial applications, requiring an explicit whole-unit
 *   digit (e.g. "0.5") prevents input accidents and ambiguity.
 * - "1." is REJECTED. A decimal point without trailing fractional digits is malformed.
 */
export function parseAmountToMinorUnits(
  input: string,
  decimals: number
): MoneyParseResult {
  if (typeof input !== 'string') {
    return { ok: false, error: 'INVALID_FORMAT' };
  }

  if (
    typeof decimals !== 'number' ||
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > 4
  ) {
    return { ok: false, error: 'UNSUPPORTED_DECIMALS' };
  }

  const trimmed = input.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: 'EMPTY_INPUT' };
  }

  if (trimmed.startsWith('-')) {
    return { ok: false, error: 'NEGATIVE_NOT_ALLOWED' };
  }

  if (trimmed.startsWith('+')) {
    return { ok: false, error: 'INVALID_FORMAT' };
  }

  // Strictly require at least one leading digit, and if a dot is present, at least one trailing digit.
  // This cleanly rejects ".", "1.", ".5", letters, commas, multiple dots, and exponents.
  if (!/^[0-9]+(\.[0-9]+)?$/.test(trimmed)) {
    return { ok: false, error: 'INVALID_FORMAT' };
  }

  const dotIndex = trimmed.indexOf('.');
  let intPart = trimmed;
  let fracPart = '';

  if (dotIndex !== -1) {
    if (decimals === 0) {
      return { ok: false, error: 'TOO_MANY_DECIMAL_PLACES' };
    }
    intPart = trimmed.slice(0, dotIndex);
    fracPart = trimmed.slice(dotIndex + 1);

    if (fracPart.length > decimals) {
      return { ok: false, error: 'TOO_MANY_DECIMAL_PLACES' };
    }
    fracPart = fracPart.padEnd(decimals, '0');
  } else if (decimals > 0) {
    fracPart = ''.padEnd(decimals, '0');
  }

  const combined = intPart + fracPart;
  const stripped = combined.replace(/^0+/, '');

  if (stripped.length === 0) {
    return { ok: false, error: 'ZERO_NOT_ALLOWED' };
  }

  const MAX_STR = MAX_AMOUNT.toString(); // 16 digits: 9007199254740991
  if (
    stripped.length > MAX_STR.length ||
    (stripped.length === MAX_STR.length && stripped > MAX_STR)
  ) {
    return { ok: false, error: 'EXCEEDS_MAX_AMOUNT' };
  }

  const value = Number(stripped);
  if (!Number.isSafeInteger(value)) {
    return { ok: false, error: 'EXCEEDS_MAX_AMOUNT' };
  }

  return { ok: true, value };
}

/**
 * Formats minor units (integer cents/paise) to a decimal string.
 * String-based conversion, absolutely NO floating-point division.
 * e.g. 450 with 2 decimals becomes "4.50".
 */
export function formatMinorUnits(amount: number, decimals: number): string {
  if (
    typeof amount !== 'number' ||
    !Number.isFinite(amount) ||
    !Number.isInteger(amount)
  ) {
    throw new TypeError('Amount must be a finite integer in minor units');
  }
  if (
    typeof decimals !== 'number' ||
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > 4
  ) {
    throw new RangeError('Decimals must be an integer between 0 and 4');
  }

  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);
  const s = absAmount.toString();

  if (decimals === 0) {
    return (isNegative ? '-' : '') + s;
  }

  const padded = s.padStart(decimals + 1, '0');
  const intPart = padded.slice(0, padded.length - decimals);
  const fracPart = padded.slice(padded.length - decimals);

  return `${isNegative ? '-' : ''}${intPart}.${fracPart}`;
}

/**
 * Adds two monetary values in minor units.
 * Throws a RangeError if the sum exceeds MAX_AMOUNT.
 */
export function addMoney(a: number, b: number): number {
  if (!Number.isSafeInteger(a) || !Number.isSafeInteger(b)) {
    throw new TypeError('Inputs to addMoney must be safe integers');
  }
  const sum = a + b;
  if (sum > MAX_AMOUNT || sum < -MAX_AMOUNT || !Number.isSafeInteger(sum)) {
    throw new RangeError(`Sum exceeds MAX_AMOUNT (${MAX_AMOUNT})`);
  }
  return sum;
}

/**
 * Sums an array of monetary values in minor units.
 * Throws a RangeError if the cumulative sum exceeds MAX_AMOUNT.
 */
export function sumMoney(list: readonly number[]): number {
  let total = 0;
  for (const item of list) {
    total = addMoney(total, item);
  }
  return total;
}

export type MoneySignOption = 'always' | 'negative-only' | 'never';

export interface MoneyDisplayOptions {
  sign?: MoneySignOption;
  showSymbol?: boolean;
}

export type FormatMoneyDisplayOptions = MoneySignOption | MoneyDisplayOptions;

/**
 * Pure monetary formatting helper that:
 * - Formats minor units (integer cents/paise) to string with currency symbol/code.
 * - Groups thousands (3-3 grouping; for INR uses Indian 3-2-2 lakh grouping).
 * - Uses the currency symbol if currencies.ts has one and otherwise the code.
 * - Supports sign option: "always" (+ for positive, - for negative, no sign for 0),
 *   "negative-only" (- for negative, no sign for positive/zero).
 * - NEVER uses floating point or parseFloat.
 */
export function formatMoneyDisplay(
  amount: number,
  decimals: number,
  currencyCode: string,
  options?: FormatMoneyDisplayOptions
): string {
  if (
    typeof amount !== 'number' ||
    !Number.isFinite(amount) ||
    !Number.isInteger(amount)
  ) {
    throw new TypeError('Amount must be a finite integer in minor units');
  }
  if (
    typeof decimals !== 'number' ||
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > 4
  ) {
    throw new RangeError('Decimals must be an integer between 0 and 4');
  }

  const signOpt: MoneySignOption =
    typeof options === 'string'
      ? options
      : options?.sign ?? 'negative-only';
  const showSymbol: boolean =
    typeof options === 'object' && options?.showSymbol !== undefined
      ? options.showSymbol
      : true;

  const isNegative = amount < 0;
  const isZero = amount === 0;
  const absAmount = Math.abs(amount);

  let signStr = '';
  if (signOpt === 'always') {
    if (isNegative) {
      signStr = '-';
    } else if (!isZero) {
      signStr = '+';
    }
  } else if (signOpt === 'negative-only') {
    if (isNegative) {
      signStr = '-';
    }
  }

  const s = absAmount.toString();
  let intPart: string;
  let fracPart = '';

  if (decimals === 0) {
    intPart = s;
  } else {
    const padded = s.padStart(decimals + 1, '0');
    intPart = padded.slice(0, padded.length - decimals);
    fracPart = padded.slice(padded.length - decimals);
  }

  // Formatting / grouping
  let groupedInt: string;
  const upperCode = (currencyCode || '').trim().toUpperCase();

  if (upperCode === 'INR') {
    if (intPart.length <= 3) {
      groupedInt = intPart;
    } else {
      const last3 = intPart.slice(-3);
      const rest = intPart.slice(0, -3);
      const groupedRest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
      groupedInt = `${groupedRest},${last3}`;
    }
  } else {
    groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  const numStr = decimals > 0 ? `${groupedInt}.${fracPart}` : groupedInt;

  if (!showSymbol || !currencyCode) {
    return `${signStr}${numStr}`;
  }

  const currency = getCurrency(upperCode);
  const symbol = currency?.symbol;

  if (symbol) {
    return `${signStr}${symbol}${numStr}`;
  } else {
    return `${signStr}${upperCode} ${numStr}`;
  }
}

