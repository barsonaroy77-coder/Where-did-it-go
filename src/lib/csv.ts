/**
 * CSV serialization and formula-injection neutralization for Where Did It Go?
 * Follows PRD v4.0 Sections 6.8 & AGENTS.md rules.
 */

import { formatMinorUnits } from './money';

export const CSV_UTF8_BOM = '\uFEFF';

/**
 * Escapes a single CSV field following RFC 4180 rules and neutralizes spreadsheet formula injection:
 * 1. If the text starts with =, +, -, @, a tab (\t), or a carriage return (\r),
 *    prefix it with a single quote (') to prevent spreadsheet execution.
 * 2. If the field contains a comma (,), double-quote ("), carriage return (\r), or line feed (\n),
 *    double any inner quotes (" -> "") and wrap the entire field in double quotes.
 * 3. Plain fields without special characters are returned unchanged.
 */
export function escapeCsvField(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }

  let s = String(value);

  // Neutralize spreadsheet formula prefixes (=, +, -, @, \t, \r)
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }

  // Check if quoting is needed (comma, quote, CR, LF)
  const needsQuoting = /[,"\r\n]/.test(s);

  if (needsQuoting) {
    const escapedQuotes = s.replace(/"/g, '""');
    return `"${escapedQuotes}"`;
  }

  return s;
}

export interface CsvTransactionRow {
  date: string;
  type: string;
  category: string;
  amount: number; // In minor units (e.g. 450 for $4.50)
  currency?: string;
  note?: string | null;
}

export interface BuildCsvOptions {
  decimals?: number;
  currency?: string;
  includeHeader?: boolean;
  includeBom?: boolean;
}

/**
 * Builds an RFC 4180 compliant CSV string from transaction records.
 * Uses formatMinorUnits to format amounts based on the account's decimal precision.
 * Neutralizes formula injection on all fields.
 *
 * When `currency` option (or row.currency) is provided, outputs the 6 PRD 6.8 columns:
 * Date, Type, Category, Amount, Currency, Note.
 * Otherwise preserves the 5-column signature `buildCsv(rows, decimals)`.
 */
export function buildCsv(
  rows: readonly CsvTransactionRow[],
  decimalsOrOptions: number | BuildCsvOptions = 2
): string {
  const options: BuildCsvOptions =
    typeof decimalsOrOptions === 'number'
      ? { decimals: decimalsOrOptions }
      : decimalsOrOptions;

  const decimals = options.decimals ?? 2;
  const includeHeader = options.includeHeader ?? true;
  const includeBom = options.includeBom ?? false;
  const hasCurrencyColumn =
    options.currency !== undefined || rows.some((row) => row.currency !== undefined);

  const headers = hasCurrencyColumn
    ? ['Date', 'Type', 'Category', 'Amount', 'Currency', 'Note']
    : ['Date', 'Type', 'Category', 'Amount', 'Note'];

  const lines: string[] = [];
  if (includeHeader) {
    lines.push(headers.map(escapeCsvField).join(','));
  }

  for (const row of rows) {
    const formattedAmount = formatMinorUnits(row.amount, decimals);
    const fields = hasCurrencyColumn
      ? [
          escapeCsvField(row.date),
          escapeCsvField(row.type),
          escapeCsvField(row.category),
          escapeCsvField(formattedAmount),
          escapeCsvField(row.currency ?? options.currency ?? ''),
          escapeCsvField(row.note ?? ''),
        ]
      : [
          escapeCsvField(row.date),
          escapeCsvField(row.type),
          escapeCsvField(row.category),
          escapeCsvField(formattedAmount),
          escapeCsvField(row.note ?? ''),
        ];
    lines.push(fields.join(','));
  }

  const csvBody = lines.join('\r\n');
  return includeBom ? `${CSV_UTF8_BOM}${csvBody}` : csvBody;
}

/**
 * Generic CSV builder for arbitrary headers and rows with formula neutralization.
 */
export function buildGenericCsv(
  headers: readonly string[],
  rows: readonly (readonly unknown[])[]
): string {
  const lines: string[] = [headers.map(escapeCsvField).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvField).join(','));
  }
  return lines.join('\r\n');
}
