/**
 * Pure offline natural-language transaction entry parser.
 * Follows PRD v4.0 Sections 5, 6.5 and Phase 5 Part 8 specification.
 *
 * - Zero network calls, zero AI services, zero randomness, zero logging.
 * - Deterministic: identical inputs always produce identical outputs.
 * - Uses only the English parser entry of chrono-node (`chrono-node/en`).
 * - Uses string-based parseAmountToMinorUnits (never parseFloat or * 100).
 */

import * as chronoEn from 'chrono-node/en';
import { TransactionType } from '@/db/types';
import { getCurrency } from '@/lib/currencies';
import { addDays, isValidDateString, todayLocal } from '@/lib/dates';
import { parseAmountToMinorUnits } from '@/lib/money';
import { MIN_TRANSACTION_DATE } from '@/lib/transactionForm';
import { MAX_NOTE_LENGTH } from '@/lib/validation';

export type FieldFlagStatus = 'ok' | 'check' | 'missing';

export interface FieldFlag {
  status: FieldFlagStatus;
  reason: string;
}

export interface NlpCategoryInput {
  id: string;
  name: string;
  type: TransactionType;
  archived_at?: string | null;
  deleted_at?: string | null;
}

export interface NlpRecentNoteInput {
  note: string | null;
  categoryId: string;
  type: TransactionType;
}

export interface ParseEntryInput {
  text: string;
  today: string; // YYYY-MM-DD, device local date
  decimals: number;
  currencyCode: string;
  categories: readonly NlpCategoryInput[];
  recentNotes?: readonly NlpRecentNoteInput[];
}

export interface AmountCandidate {
  amountStr: string;
  amountMinor: number;
  raw: string;
}

export interface CategoryCandidate {
  id: string;
  name: string;
}

export interface ParseEntryResult {
  amountMinor: number | null;
  amountText: string | null;
  type: TransactionType;
  categoryId: string | null;
  date: string; // YYYY-MM-DD
  note: string;
  flags: {
    amount: FieldFlag;
    type: FieldFlag;
    category: FieldFlag;
    date: FieldFlag;
    note: FieldFlag;
  };
  amountCandidates: AmountCandidate[];
  categoryCandidates: CategoryCandidate[];
}

// -----------------------------------------------------------------------------
// Chrono English Parser Configuration (no clock-time parsers/refiners)
// -----------------------------------------------------------------------------

function createDateOnlyChrono(base: chronoEn.Chrono): chronoEn.Chrono {
  const instance = base.clone();
  instance.parsers = instance.parsers.filter(
    (p) =>
      p.constructor.name !== 'ENTimeExpressionParser' &&
      p.constructor.name !== 'ENCasualTimeParser'
  );
  instance.refiners = instance.refiners.filter(
    (r) => r.constructor.name !== 'ENMergeDateTimeRefiner'
  );
  return instance;
}

const englishCasualDateChrono = createDateOnlyChrono(chronoEn.casual);
const englishGbDateChrono = createDateOnlyChrono(chronoEn.GB);

// -----------------------------------------------------------------------------
// Date Extraction (Rule 2.a)
// -----------------------------------------------------------------------------

interface DateExtractionResult {
  date: string;
  flag: FieldFlag;
  remainingText: string;
}

function formatLocalDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatYmd(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function removeSpan(text: string, start: number, end: number): string {
  const before = text.slice(0, start);
  const after = text.slice(end);
  return `${before} ${after}`.replace(/\s+/g, ' ').trim();
}

const INVALID_ISO_DATE_RE = /\b(\d{4})-(\d{2})-(\d{2})\b/;
const SLASH_DATE_PARTS_RE = /^(\d{1,2})[/.\-](\d{1,2})(?:[/.\-](\d{2,4}))?$/;
const INVALID_SLASH_DATE_RE = /\b(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})\b/;
const WEEKDAY_MODIFIER_RE = /\b(last|past|this|next)\b/i;

function extractDateFirst(
  text: string,
  today: string,
  currencyCode: string
): DateExtractionResult {
  const [todayY, todayM, todayD] = today.split('-').map((n) => parseInt(n, 10));
  // Reference date at local NOON to prevent midnight / DST timezone shifts
  const refNoon = new Date(todayY, todayM - 1, todayD, 12, 0, 0, 0);
  const isDayFirst = currencyCode.trim().toUpperCase() === 'INR';

  const results = englishCasualDateChrono.parse(text, refNoon);

  if (results.length > 0) {
    let matched = results[0];
    const isSlashDate = matched.tags().has('parser/SlashDateFormatParser');

    // If INR account and chrono matched a numeric slash/dash date, re-parse with GB (day-first)
    if (isDayFirst && isSlashDate) {
      const gbResults = englishGbDateChrono.parse(matched.text, refNoon);
      if (gbResults.length > 0) {
        matched = gbResults[0];
      }
    }

    let matchStart = results[0].index;
    let matchEnd = matchStart + results[0].text.length;
    let remainingText = removeSpan(text, matchStart, matchEnd);

    // Disambiguate "<amount> <Month> <2-digit-day>" (e.g. "5 feb 29") when chrono
    // greedily treats the leading amount as day and trailing day as a future 2-digit year.
    if (
      matched.start.isCertain('year') &&
      /^(?:on\s+)?\d{1,2}\s+[a-z.]+\s+\d{1,2}$/i.test(matched.text.trim())
    ) {
      const prelimDate = formatLocalDate(matched.start.date());
      if (prelimDate > today) {
        const leadingAmountMatch = matched.text.match(/^(?:on\s+)?(\d{1,2})\s+(.+)$/i);
        if (leadingAmountMatch) {
          const tailText = leadingAmountMatch[2];
          const tailResults = englishCasualDateChrono.parse(tailText, refNoon);
          if (tailResults.length > 0) {
            matched = tailResults[0];
            const offsetInMatched = results[0].text.length - tailText.length;
            matchStart = results[0].index + offsetInMatched + tailResults[0].index;
            matchEnd = matchStart + tailResults[0].text.length;
            remainingText = removeSpan(text, matchStart, matchEnd);
          }
        }
      }
    }

    // 1) Bare weekday name (without last/past/this/next): most recent on or before today, flag 'check'
    const isBareWeekday =
      matched.start.isCertain('weekday') &&
      !matched.start.isCertain('day') &&
      !WEEKDAY_MODIFIER_RE.test(matched.text);

    if (isBareWeekday) {
      const targetWeekday = matched.start.get('weekday');
      if (targetWeekday !== null) {
        const todayWeekday = refNoon.getDay();
        const daysBack = (todayWeekday - targetWeekday + 7) % 7;
        const resolved = addDays(today, -daysBack);
        return {
          date: resolved,
          flag: { status: 'check', reason: 'ambiguous_weekday' },
          remainingText,
        };
      }
    }

    // 2) Determine YYYY-MM-DD from local date components (never toISOString)
    let candidateDate: string;
    if (!matched.start.isCertain('year')) {
      const parsedMonth = matched.start.get('month');
      const parsedDay = matched.start.get('day');
      if (parsedMonth !== null && parsedDay !== null) {
        const sameYearCandidate = formatYmd(todayY, parsedMonth, parsedDay);
        if (isValidDateString(sameYearCandidate) && sameYearCandidate <= today) {
          candidateDate = sameYearCandidate;
        } else {
          candidateDate = formatLocalDate(matched.start.date());
        }
      } else {
        candidateDate = formatLocalDate(matched.start.date());
      }
    } else {
      candidateDate = formatLocalDate(matched.start.date());
    }

    // 3) Validate calendar validity, future, and minimum date
    if (!isValidDateString(candidateDate)) {
      return {
        date: today,
        flag: { status: 'check', reason: 'invalid_date' },
        remainingText,
      };
    }

    if (candidateDate > today) {
      return {
        date: today,
        flag: { status: 'check', reason: 'future_date' },
        remainingText,
      };
    }

    if (candidateDate < MIN_TRANSACTION_DATE) {
      return {
        date: today,
        flag: { status: 'check', reason: 'date_too_old' },
        remainingText,
      };
    }

    // 4) Ambiguous numeric date check (e.g. 5/11 where both parts <= 12 and differ)
    if (isSlashDate) {
      const slashMatch = results[0].text.trim().match(SLASH_DATE_PARTS_RE);
      if (slashMatch) {
        const firstNum = parseInt(slashMatch[1], 10);
        const secondNum = parseInt(slashMatch[2], 10);
        if (
          firstNum >= 1 &&
          firstNum <= 12 &&
          secondNum >= 1 &&
          secondNum <= 12 &&
          firstNum !== secondNum
        ) {
          return {
            date: candidateDate,
            flag: { status: 'check', reason: 'ambiguous_day_month' },
            remainingText,
          };
        }
      }
    }

    return {
      date: candidateDate,
      flag: { status: 'ok', reason: 'parsed_date' },
      remainingText,
    };
  }

  // Fallback check for explicit invalid calendar dates that chrono skipped (e.g. 2025-02-29)
  const isoMatch = INVALID_ISO_DATE_RE.exec(text);
  if (isoMatch) {
    const candidate = isoMatch[0];
    if (!isValidDateString(candidate)) {
      return {
        date: today,
        flag: { status: 'check', reason: 'invalid_date' },
        remainingText: removeSpan(text, isoMatch.index, isoMatch.index + candidate.length),
      };
    }
  }

  const slashInvalidMatch = INVALID_SLASH_DATE_RE.exec(text);
  if (slashInvalidMatch) {
    const raw = slashInvalidMatch[0];
    return {
      date: today,
      flag: { status: 'check', reason: 'invalid_date' },
      remainingText: removeSpan(text, slashInvalidMatch.index, slashInvalidMatch.index + raw.length),
    };
  }

  // No date found -> default today, ok
  return {
    date: today,
    flag: { status: 'ok', reason: 'default_today' },
    remainingText: text.trim(),
  };
}

// -----------------------------------------------------------------------------
// Amount Extraction (Rule 2.b)
// -----------------------------------------------------------------------------

interface CurrencyMarkerInfo {
  marker: string;
  currencyCode: string;
}

const KNOWN_CURRENCY_MARKERS: readonly CurrencyMarkerInfo[] = [
  // Multi-character symbols & codes first
  { marker: 'CA$', currencyCode: 'CAD' },
  { marker: 'US$', currencyCode: 'USD' },
  { marker: 'A$', currencyCode: 'AUD' },
  { marker: 'RS.', currencyCode: 'INR' },
  { marker: 'RS', currencyCode: 'INR' },
  { marker: 'INR', currencyCode: 'INR' },
  { marker: 'USD', currencyCode: 'USD' },
  { marker: 'EUR', currencyCode: 'EUR' },
  { marker: 'GBP', currencyCode: 'GBP' },
  { marker: 'JPY', currencyCode: 'JPY' },
  { marker: 'AED', currencyCode: 'AED' },
  { marker: 'CAD', currencyCode: 'CAD' },
  { marker: 'AUD', currencyCode: 'AUD' },
  { marker: 'د.إ', currencyCode: 'AED' },
  { marker: '₹', currencyCode: 'INR' },
  { marker: '$', currencyCode: 'USD' },
  { marker: '€', currencyCode: 'EUR' },
  { marker: '£', currencyCode: 'GBP' },
  { marker: '¥', currencyCode: 'JPY' },
];

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function buildCurrencyMarkerMap(accountCurrencyCode: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const item of KNOWN_CURRENCY_MARKERS) {
    map.set(item.marker.toUpperCase(), item.currencyCode);
  }
  const upperCode = accountCurrencyCode.trim().toUpperCase();
  if (upperCode) {
    map.set(upperCode, upperCode);
    const info = getCurrency(upperCode);
    if (info?.symbol) {
      map.set(info.symbol.toUpperCase(), upperCode);
    }
  }
  return map;
}

/**
 * Validates standard Western (3-3) and Indian (3-2-2) comma grouping.
 * Accepts: "1,250", "12,000", "1,234,567", "1,25,000", "12,34,567".
 * Rejects: "1,2,3", "1,2345", "1,23,45", "123,45,678", "1,23,456,789".
 */
export function isValidThousandsGrouping(intPart: string): boolean {
  if (!intPart.includes(',')) {
    return /^\d+$/.test(intPart);
  }
  const groups = intPart.split(',');
  if (groups.length < 2) {
    return false;
  }
  if (groups.some((g) => !/^\d+$/.test(g))) {
    return false;
  }
  const lastGroup = groups[groups.length - 1];
  if (lastGroup.length !== 3) {
    return false;
  }
  const firstGroup = groups[0];
  if (firstGroup.length < 1 || firstGroup.length > 3) {
    return false;
  }

  const middleGroups = groups.slice(1, -1);
  if (middleGroups.length === 0) {
    return true;
  }

  const allMiddleThree = middleGroups.every((g) => g.length === 3);
  if (allMiddleThree) {
    return true;
  }

  const allMiddleTwo = middleGroups.every((g) => g.length === 2);
  if (allMiddleTwo && firstGroup.length <= 2) {
    return true;
  }

  return false;
}

const SUFFIX_MULTIPLIER_RE =
  /(?:^|\s)(?:[₹$€£¥]|Rs\.?|INR|USD|EUR|GBP|JPY)?\s*\d+(?:,\d+)*(?:\.\d+)?\s*(?:k|m|b|bn|lakh|lakhs|lac|crore|cr)\b/i;

const NUMBER_WORDS_SINGLE_RE =
  /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|million|billion|lakh|lakhs|crore)\b/i;

const NUMBER_WORDS_COMPOUND_RE =
  /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|a)\s+(?:hundred|thousand|million|billion|lakh|lakhs|crore)\b|\b(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[-\s]+(?:one|two|three|four|five|six|seven|eight|nine)\b/i;

interface AmountExtractionResult {
  amountMinor: number | null;
  amountText: string | null;
  flag: FieldFlag;
  amountCandidates: AmountCandidate[];
  remainingText: string;
}

function extractAmount(
  text: string,
  decimals: number,
  currencyCode: string
): AmountExtractionResult {
  const upperAccountCurrency = currencyCode.trim().toUpperCase();
  const markerMap = buildCurrencyMarkerMap(upperAccountCurrency);

  // Order markers longest-first so "CA$" matches before "$", "Rs." before "Rs"
  const sortedMarkers = Array.from(markerMap.keys()).sort((a, b) => b.length - a.length);
  const symbolMarkers = sortedMarkers.filter((m) => /[^A-Z0-9.]/.test(m));
  const wordMarkers = sortedMarkers.filter((m) => /^[A-Z0-9.]+$/.test(m));

  const prefixAlt = [
    ...symbolMarkers.map(escapeRegex),
    ...wordMarkers.map((m) => `${escapeRegex(m)}(?=\\s|\\d)`),
  ].join('|');

  const suffixAlt = [
    ...symbolMarkers.map(escapeRegex),
    ...wordMarkers.map((m) => `${escapeRegex(m)}(?![A-Za-z0-9])`),
  ].join('|');

  // Match optional prefix currency, signed/unsigned number (with commas & optional decimal), optional suffix currency
  const tokenPattern = new RegExp(
    `(^|\\s)(?:(${prefixAlt})\\s*)?(-?\\d+(?:,\\d+)*(?:\\.\\d+)?|-?\\d+(?:,\\d+)*\\.(?=\\s|$)|-?\\.\\d+)(?:\\s*(${suffixAlt}))?(?=\\s|$|[,!?;:)]|\\.(?:\\s|$))`,
    'gi'
  );

  // First detect unsupported abbreviations like "5k", "1.5m", "2 lakh"
  if (SUFFIX_MULTIPLIER_RE.test(text)) {
    return {
      amountMinor: null,
      amountText: null,
      flag: { status: 'check', reason: 'unsupported_format' },
      amountCandidates: [],
      remainingText: text,
    };
  }

  // Detect compound number words (e.g. "five hundred", "twenty-five")
  if (NUMBER_WORDS_COMPOUND_RE.test(text)) {
    return {
      amountMinor: null,
      amountText: null,
      flag: { status: 'check', reason: 'unsupported_format' },
      amountCandidates: [],
      remainingText: text,
    };
  }

  interface MatchedToken {
    spanStart: number;
    spanEnd: number;
    rawNumber: string;
    markerCurrency: string | null;
    rawDisplay: string;
  }

  const tokens: MatchedToken[] = [];
  let m: RegExpExecArray | null;
  while ((m = tokenPattern.exec(text)) !== null) {
    const leadingWs = m[1] ?? '';
    const spanStart = m.index + leadingWs.length;
    const spanEnd = m.index + m[0].length;
    const prefixMarker = m[2]?.trim().toUpperCase() ?? null;
    const rawNumber = m[3];
    const suffixMarker = m[4]?.trim().toUpperCase() ?? null;

    const markerKey = prefixMarker ?? suffixMarker;
    const markerCurrency = markerKey ? markerMap.get(markerKey) ?? null : null;

    tokens.push({
      spanStart,
      spanEnd,
      rawNumber,
      markerCurrency,
      rawDisplay: text.slice(spanStart, spanEnd).trim(),
    });
  }

  // Zero numeric tokens found
  if (tokens.length === 0) {
    if (NUMBER_WORDS_SINGLE_RE.test(text)) {
      return {
        amountMinor: null,
        amountText: null,
        flag: { status: 'check', reason: 'unsupported_format' },
        amountCandidates: [],
        remainingText: text,
      };
    }
    return {
      amountMinor: null,
      amountText: null,
      flag: { status: 'missing', reason: 'no_amount' },
      amountCandidates: [],
      remainingText: text,
    };
  }

  // More than one numeric candidate -> pick none, flag 'check', reason 'several_numbers'
  if (tokens.length > 1) {
    const candidates: AmountCandidate[] = [];
    for (const tok of tokens) {
      const cleanRaw = tok.rawNumber.replace(/,/g, '');
      const intPart = tok.rawNumber.split('.')[0];
      if (!tok.rawNumber.startsWith('-') && isValidThousandsGrouping(intPart)) {
        const parsed = parseAmountToMinorUnits(cleanRaw, decimals);
        if (parsed.ok) {
          candidates.push({
            amountStr: cleanRaw,
            amountMinor: parsed.value,
            raw: tok.rawDisplay,
          });
        }
      }
    }

    return {
      amountMinor: null,
      amountText: null,
      flag: { status: 'check', reason: 'several_numbers' },
      amountCandidates: candidates,
      remainingText: text,
    };
  }

  // Exactly ONE numeric token
  const tok = tokens[0];
  const remainingText = removeSpan(text, tok.spanStart, tok.spanEnd);

  if (tok.rawNumber.startsWith('-')) {
    return {
      amountMinor: null,
      amountText: null,
      flag: { status: 'check', reason: 'negative_amount' },
      amountCandidates: [],
      remainingText,
    };
  }

  const dotIdx = tok.rawNumber.indexOf('.');
  const rawIntPart = dotIdx === -1 ? tok.rawNumber : tok.rawNumber.slice(0, dotIdx);

  if (tok.rawNumber.startsWith('.') || tok.rawNumber.endsWith('.') || !isValidThousandsGrouping(rawIntPart)) {
    return {
      amountMinor: null,
      amountText: null,
      flag: { status: 'check', reason: 'malformed_number' },
      amountCandidates: [],
      remainingText,
    };
  }

  const cleanNumber = tok.rawNumber.replace(/,/g, '');
  const parsed = parseAmountToMinorUnits(cleanNumber, decimals);

  if (!parsed.ok) {
    switch (parsed.error) {
      case 'TOO_MANY_DECIMAL_PLACES':
        return {
          amountMinor: null,
          amountText: cleanNumber,
          flag: { status: 'check', reason: 'too_many_decimals' },
          amountCandidates: [],
          remainingText,
        };
      case 'EXCEEDS_MAX_AMOUNT':
        return {
          amountMinor: null,
          amountText: null,
          flag: { status: 'check', reason: 'above_max_amount' },
          amountCandidates: [],
          remainingText,
        };
      case 'ZERO_NOT_ALLOWED':
        return {
          amountMinor: null,
          amountText: null,
          flag: { status: 'check', reason: 'zero_amount' },
          amountCandidates: [],
          remainingText,
        };
      case 'NEGATIVE_NOT_ALLOWED':
        return {
          amountMinor: null,
          amountText: null,
          flag: { status: 'check', reason: 'negative_amount' },
          amountCandidates: [],
          remainingText,
        };
      default:
        return {
          amountMinor: null,
          amountText: null,
          flag: { status: 'check', reason: 'malformed_number' },
          amountCandidates: [],
          remainingText,
        };
    }
  }

  // Check if currency marker differs from account currency
  if (tok.markerCurrency && tok.markerCurrency !== upperAccountCurrency) {
    return {
      amountMinor: parsed.value,
      amountText: cleanNumber,
      flag: { status: 'check', reason: 'other_currency' },
      amountCandidates: [],
      remainingText,
    };
  }

  return {
    amountMinor: parsed.value,
    amountText: cleanNumber,
    flag: { status: 'ok', reason: 'parsed_amount' },
    amountCandidates: [],
    remainingText,
  };
}

// -----------------------------------------------------------------------------
// Type Detection (Rule 2.c)
// -----------------------------------------------------------------------------

const INCOME_PHRASE_RE = /\bpaid\s+me\b|\bother\s+income\b|\bside\s+gig\b|\bcash\s+back\b/i;

const INCOME_WORD_RE =
  /\b(?:salary|got|received|bonus|refund|gift|freelance|income|cashback|interest|earned|dividend|reimbursement|stipend|allowance|wage|wages|paycheck)\b/i;

const EXPENSE_WORD_RE =
  /\b(?:paid|bought|spent|bill|bills|rent|lunch|dinner|breakfast|coffee|tea|snack|snacks|groceries|grocery|food|meal|taxi|uber|lyft|ola|cab|bus|metro|train|flight|fuel|gas|petrol|diesel|parking|toll|shopping|clothes|medicine|doctor|pharmacy|hospital|movie|cinema|netflix|spotify|electricity|water|wifi|internet|phone|mobile|recharge|expense|fee|fine|tip)\b/i;

interface TypeDetectionResult {
  type: TransactionType;
  flag: FieldFlag;
}

function detectType(text: string): TypeDetectionResult {
  const hasIncomePhrase = INCOME_PHRASE_RE.test(text);
  const hasIncomeWord = INCOME_WORD_RE.test(text);
  const hasIncome = hasIncomePhrase || hasIncomeWord;

  // Mask out income phrases like "paid me" so "paid" does not trigger expense
  const textWithoutIncomePhrases = text.replace(new RegExp(INCOME_PHRASE_RE.source, 'gi'), ' ');
  const hasExpense = EXPENSE_WORD_RE.test(textWithoutIncomePhrases);

  if (hasIncome && hasExpense) {
    return {
      type: 'expense',
      flag: { status: 'check', reason: 'conflicting_type_keywords' },
    };
  }

  if (hasIncome) {
    return {
      type: 'income',
      flag: { status: 'ok', reason: 'income_keyword' },
    };
  }

  if (hasExpense) {
    return {
      type: 'expense',
      flag: { status: 'ok', reason: 'expense_keyword' },
    };
  }

  return {
    type: 'expense',
    flag: { status: 'ok', reason: 'default_expense' },
  };
}

// -----------------------------------------------------------------------------
// Category Matching (Rule 2.d)
// -----------------------------------------------------------------------------

const DEFAULT_KEYWORD_TO_CATEGORY: Readonly<Record<string, string>> = {
  // Food
  coffee: 'Food',
  cafe: 'Food',
  tea: 'Food',
  lunch: 'Food',
  dinner: 'Food',
  breakfast: 'Food',
  brunch: 'Food',
  snack: 'Food',
  snacks: 'Food',
  groceries: 'Food',
  grocery: 'Food',
  meal: 'Food',
  restaurant: 'Food',
  pizza: 'Food',
  burger: 'Food',
  bakery: 'Food',
  drinks: 'Food',
  beer: 'Food',
  // Transport
  uber: 'Transport',
  lyft: 'Transport',
  ola: 'Transport',
  taxi: 'Transport',
  cab: 'Transport',
  bus: 'Transport',
  metro: 'Transport',
  subway: 'Transport',
  train: 'Transport',
  flight: 'Transport',
  fuel: 'Transport',
  gas: 'Transport',
  petrol: 'Transport',
  diesel: 'Transport',
  parking: 'Transport',
  toll: 'Transport',
  auto: 'Transport',
  // Rent
  rent: 'Rent',
  lease: 'Rent',
  landlord: 'Rent',
  // Bills
  electricity: 'Bills',
  power: 'Bills',
  water: 'Bills',
  wifi: 'Bills',
  internet: 'Bills',
  broadband: 'Bills',
  phone: 'Bills',
  mobile: 'Bills',
  recharge: 'Bills',
  bill: 'Bills',
  bills: 'Bills',
  utilities: 'Bills',
  utility: 'Bills',
  insurance: 'Bills',
  // Shopping
  shopping: 'Shopping',
  amazon: 'Shopping',
  clothes: 'Shopping',
  shoes: 'Shopping',
  mall: 'Shopping',
  // Health
  health: 'Health',
  doctor: 'Health',
  clinic: 'Health',
  hospital: 'Health',
  medicine: 'Health',
  pharmacy: 'Health',
  dentist: 'Health',
  gym: 'Health',
  medical: 'Health',
  // Entertainment
  entertainment: 'Entertainment',
  movie: 'Entertainment',
  movies: 'Entertainment',
  cinema: 'Entertainment',
  netflix: 'Entertainment',
  spotify: 'Entertainment',
  concert: 'Entertainment',
  gaming: 'Entertainment',
  // Income defaults
  salary: 'Salary',
  paycheck: 'Salary',
  payroll: 'Salary',
  wage: 'Salary',
  wages: 'Salary',
  stipend: 'Salary',
  freelance: 'Freelance',
  client: 'Freelance',
  consulting: 'Freelance',
  gift: 'Gift',
  present: 'Gift',
};

function hasWholeWord(text: string, phrase: string): boolean {
  const trimmed = phrase.trim();
  if (!trimmed) return false;
  const escaped = escapeRegex(trimmed);
  const re = new RegExp(`(?:^|[^a-z0-9])${escaped}(?=$|[^a-z0-9])`, 'i');
  return re.test(text);
}

function normalizeNoteKey(note: string): string {
  return note.trim().toLowerCase().replace(/\s+/g, ' ');
}

interface CategoryMatchResult {
  categoryId: string | null;
  flag: FieldFlag;
  categoryCandidates: CategoryCandidate[];
}

function matchCategory(
  searchText: string,
  cleanedNote: string,
  detectedType: TransactionType,
  categories: readonly NlpCategoryInput[],
  recentNotes: readonly NlpRecentNoteInput[]
): CategoryMatchResult {
  // Never consider archived or deleted categories, and only match the detected type
  const activeTypedCategories = categories.filter(
    (c) =>
      c.deleted_at == null &&
      c.archived_at == null &&
      c.type === detectedType
  );

  // 1) Whole-word category name match (case-insensitive)
  const nameMatches: CategoryCandidate[] = [];
  for (const cat of activeTypedCategories) {
    if (hasWholeWord(searchText, cat.name)) {
      nameMatches.push({ id: cat.id, name: cat.name });
    }
  }

  if (nameMatches.length === 1) {
    return {
      categoryId: nameMatches[0].id,
      flag: { status: 'ok', reason: 'category_name_match' },
      categoryCandidates: [],
    };
  }
  if (nameMatches.length > 1) {
    return {
      categoryId: null,
      flag: { status: 'check', reason: 'several_categories' },
      categoryCandidates: nameMatches,
    };
  }

  // 2) Built-in keyword map -> default category names (only if exact name exists)
  const keywordMatchMap = new Map<string, CategoryCandidate>();
  for (const [keyword, defaultName] of Object.entries(DEFAULT_KEYWORD_TO_CATEGORY)) {
    if (hasWholeWord(searchText, keyword)) {
      const targetCat = activeTypedCategories.find(
        (c) => c.name.trim().toLowerCase() === defaultName.toLowerCase()
      );
      if (targetCat && !keywordMatchMap.has(targetCat.id)) {
        keywordMatchMap.set(targetCat.id, { id: targetCat.id, name: targetCat.name });
      }
    }
  }

  const keywordMatches = Array.from(keywordMatchMap.values());
  if (keywordMatches.length === 1) {
    return {
      categoryId: keywordMatches[0].id,
      flag: { status: 'ok', reason: 'keyword_match' },
      categoryCandidates: [],
    };
  }
  if (keywordMatches.length > 1) {
    return {
      categoryId: null,
      flag: { status: 'check', reason: 'several_categories' },
      categoryCandidates: keywordMatches,
    };
  }

  // 3) Same normalized note used before in recentNotes
  const normalizedTarget = normalizeNoteKey(cleanedNote);
  if (normalizedTarget.length > 0 && recentNotes.length > 0) {
    const recentMatchMap = new Map<string, CategoryCandidate>();
    for (const item of recentNotes) {
      if (item.type !== detectedType || !item.note) continue;
      if (normalizeNoteKey(item.note) === normalizedTarget) {
        const validCat = activeTypedCategories.find((c) => c.id === item.categoryId);
        if (validCat && !recentMatchMap.has(validCat.id)) {
          recentMatchMap.set(validCat.id, { id: validCat.id, name: validCat.name });
        }
      }
    }

    const recentMatches = Array.from(recentMatchMap.values());
    if (recentMatches.length === 1) {
      return {
        categoryId: recentMatches[0].id,
        flag: { status: 'ok', reason: 'recent_note_match' },
        categoryCandidates: [],
      };
    }
    if (recentMatches.length > 1) {
      return {
        categoryId: null,
        flag: { status: 'check', reason: 'several_categories' },
        categoryCandidates: recentMatches,
      };
    }
  }

  // No match
  return {
    categoryId: null,
    flag: { status: 'missing', reason: 'no_category' },
    categoryCandidates: [],
  };
}

// -----------------------------------------------------------------------------
// Note Cleanup (Rule 2.e)
// -----------------------------------------------------------------------------

const STANDALONE_CURRENCY_FILLER_RE = /\b(?:rs\.?)\b/gi;
const EDGE_FILLER_START_RE = /^(?:on|for|at|of)\b\s*/i;
const EDGE_FILLER_END_RE = /\s*\b(?:on|for|at|of)$/i;

function buildNote(rawRemaining: string): { note: string; flag: FieldFlag } {
  let cleaned = rawRemaining
    .replace(STANDALONE_CURRENCY_FILLER_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip dangling prepositions at start or end left over from removing date/amount
  let prev = '';
  while (cleaned !== prev) {
    prev = cleaned;
    cleaned = cleaned
      .replace(EDGE_FILLER_START_RE, '')
      .replace(EDGE_FILLER_END_RE, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  if (cleaned.length > MAX_NOTE_LENGTH) {
    return {
      note: cleaned.slice(0, MAX_NOTE_LENGTH).trimEnd(),
      flag: { status: 'check', reason: 'note_truncated' },
    };
  }

  return {
    note: cleaned,
    flag: { status: 'ok', reason: 'ok' },
  };
}

// -----------------------------------------------------------------------------
// Public Entry Point
// -----------------------------------------------------------------------------

export function parseEntry(input: ParseEntryInput): ParseEntryResult {
  const safeToday = isValidDateString(input.today) ? input.today : todayLocal();
  const rawText = (input.text ?? '').replace(/\s+/g, ' ').trim();

  if (!rawText) {
    return {
      amountMinor: null,
      amountText: null,
      type: 'expense',
      categoryId: null,
      date: safeToday,
      note: '',
      flags: {
        amount: { status: 'missing', reason: 'no_amount' },
        type: { status: 'ok', reason: 'default_expense' },
        category: { status: 'missing', reason: 'no_category' },
        date: { status: 'ok', reason: 'default_today' },
        note: { status: 'ok', reason: 'ok' },
      },
      amountCandidates: [],
      categoryCandidates: [],
    };
  }

  // a. DATE FIRST
  const dateResult = extractDateFirst(rawText, safeToday, input.currencyCode);

  // b. AMOUNT (on text with matched date removed)
  const amountResult = extractAmount(
    dateResult.remainingText,
    input.decimals,
    input.currencyCode
  );

  // c. TYPE (from text without date/amount, or full remaining text)
  const typeResult = detectType(dateResult.remainingText);

  // e. NOTE (computed before category recentNotes lookup so normalized note can be matched)
  const noteResult = buildNote(amountResult.remainingText);

  // d. CATEGORY
  const categoryResult = matchCategory(
    dateResult.remainingText,
    noteResult.note,
    typeResult.type,
    input.categories,
    input.recentNotes ?? []
  );

  return {
    amountMinor: amountResult.amountMinor,
    amountText: amountResult.amountText,
    type: typeResult.type,
    categoryId: categoryResult.categoryId,
    date: dateResult.date,
    note: noteResult.note,
    flags: {
      amount: amountResult.flag,
      type: typeResult.flag,
      category: categoryResult.flag,
      date: dateResult.flag,
      note: noteResult.flag,
    },
    amountCandidates: amountResult.amountCandidates,
    categoryCandidates: categoryResult.categoryCandidates,
  };
}
