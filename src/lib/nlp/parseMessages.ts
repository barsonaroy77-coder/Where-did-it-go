/**
 * Plain-language UI messages for NLP parser field flags.
 * Never mentions AI, percentages, or confidence scores.
 */

import { FieldFlag, ParseEntryResult } from './parseEntry';

export type ParseFieldKey = keyof ParseEntryResult['flags'];

export function getFlagMessage(field: ParseFieldKey, flag: FieldFlag): string {
  switch (flag.reason) {
    case 'ambiguous_day_month':
    case 'ambiguous_weekday':
      return 'Which date did you mean?';
    case 'future_date':
      return 'Future date not allowed — set to today';
    case 'date_too_old':
      return 'Date before 2000 not allowed — set to today';
    case 'invalid_date':
      return 'Invalid date — set to today';
    case 'no_category':
      return 'Pick a category';
    case 'several_categories':
      return 'Several categories matched: pick one';
    case 'several_numbers':
      return 'Several numbers found: tap the amount';
    case 'other_currency':
      return 'Different currency, no conversion';
    case 'no_amount':
      return "Couldn't find an amount";
    case 'too_many_decimals':
      return 'Too many decimal places';
    case 'above_max_amount':
      return 'Amount is too large';
    case 'unsupported_format':
      return 'Use digits instead of words or k';
    case 'malformed_number':
      return 'Check this amount format';
    case 'zero_amount':
    case 'negative_amount':
      return 'Enter an amount above 0';
    case 'conflicting_type_keywords':
      return 'Expense or income? Please confirm';
    case 'note_truncated':
      return 'Note shortened to 500 characters';
    default:
      if (field === 'date') return 'Which date did you mean?';
      if (field === 'category') return 'Pick a category';
      if (field === 'amount') return "Couldn't find an amount";
      return 'Please check this field';
  }
}

/**
 * Returns true when a flagged field already has a usable value in the form
 * that the user can explicitly confirm with "Looks right".
 */
export function canConfirmWithLooksRight(field: ParseFieldKey, flag: FieldFlag): boolean {
  if (flag.status !== 'check') {
    return false;
  }
  switch (flag.reason) {
    case 'several_numbers':
    case 'several_categories':
    case 'too_many_decimals':
    case 'above_max_amount':
    case 'unsupported_format':
    case 'malformed_number':
    case 'zero_amount':
    case 'negative_amount':
      return false;
    default:
      return true;
  }
}
