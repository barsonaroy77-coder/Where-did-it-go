import {
  parseEntry,
  isValidThousandsGrouping,
  NlpCategoryInput,
  NlpRecentNoteInput,
  getFlagMessage,
  canConfirmWithLooksRight,
} from '../index';
import { MAX_AMOUNT } from '@/lib/money';
import { MAX_NOTE_LENGTH } from '@/lib/validation';

const DEFAULT_CATEGORIES: NlpCategoryInput[] = [
  { id: 'cat-food', name: 'Food', type: 'expense' },
  { id: 'cat-transport', name: 'Transport', type: 'expense' },
  { id: 'cat-rent', name: 'Rent', type: 'expense' },
  { id: 'cat-bills', name: 'Bills', type: 'expense' },
  { id: 'cat-shopping', name: 'Shopping', type: 'expense' },
  { id: 'cat-health', name: 'Health', type: 'expense' },
  { id: 'cat-ent', name: 'Entertainment', type: 'expense' },
  { id: 'cat-other-exp', name: 'Other', type: 'expense' },
  { id: 'cat-salary', name: 'Salary', type: 'income' },
  { id: 'cat-freelance', name: 'Freelance', type: 'income' },
  { id: 'cat-gift', name: 'Gift', type: 'income' },
  { id: 'cat-other-inc', name: 'Other income', type: 'income' },
];

const TODAY = '2026-12-06'; // Sunday

describe('parseEntry (offline natural-language parser)', () => {
  describe('core examples (table-driven)', () => {
    interface ExampleCase {
      name: string;
      text: string;
      today: string;
      decimals: number;
      currencyCode: string;
      expectedAmountMinor: number | null;
      expectedType: 'income' | 'expense';
      expectedCategoryId: string | null;
      expectedDate: string;
      expectedNote: string;
      expectedStatuses?: Partial<Record<'amount' | 'type' | 'category' | 'date' | 'note', 'ok' | 'check' | 'missing'>>;
    }

    const cases: ExampleCase[] = [
      {
        name: 'coffee 4.50 yesterday (USD, 2 decimals)',
        text: 'coffee 4.50 yesterday',
        today: '2026-12-06',
        decimals: 2,
        currencyCode: 'USD',
        expectedAmountMinor: 450,
        expectedType: 'expense',
        expectedCategoryId: 'cat-food',
        expectedDate: '2026-12-05',
        expectedNote: 'coffee',
        expectedStatuses: { amount: 'ok', type: 'ok', category: 'ok', date: 'ok', note: 'ok' },
      },
      {
        name: 'salary 50000 on 1 nov',
        text: 'salary 50000 on 1 nov',
        today: '2026-12-06',
        decimals: 2,
        currencyCode: 'USD',
        expectedAmountMinor: 5000000,
        expectedType: 'income',
        expectedCategoryId: 'cat-salary',
        expectedDate: '2026-11-01',
        expectedNote: 'salary',
        expectedStatuses: { amount: 'ok', type: 'ok', category: 'ok', date: 'ok', note: 'ok' },
      },
      {
        name: 'salary 50,000 on 1 nov',
        text: 'salary 50,000 on 1 nov',
        today: '2026-12-06',
        decimals: 2,
        currencyCode: 'USD',
        expectedAmountMinor: 5000000,
        expectedType: 'income',
        expectedCategoryId: 'cat-salary',
        expectedDate: '2026-11-01',
        expectedNote: 'salary',
        expectedStatuses: { amount: 'ok', type: 'ok', category: 'ok', date: 'ok', note: 'ok' },
      },
      {
        name: 'uber 250 last friday',
        text: 'uber 250 last friday',
        today: '2026-12-06',
        decimals: 2,
        currencyCode: 'INR',
        expectedAmountMinor: 25000,
        expectedType: 'expense',
        expectedCategoryId: 'cat-transport',
        expectedDate: '2026-12-04',
        expectedNote: 'uber',
        expectedStatuses: { amount: 'ok', type: 'ok', category: 'ok', date: 'ok', note: 'ok' },
      },
      {
        name: 'rent 12,000',
        text: 'rent 12,000',
        today: '2026-12-06',
        decimals: 2,
        currencyCode: 'USD',
        expectedAmountMinor: 1200000,
        expectedType: 'expense',
        expectedCategoryId: 'cat-rent',
        expectedDate: '2026-12-06',
        expectedNote: 'rent',
        expectedStatuses: { amount: 'ok', type: 'ok', category: 'ok', date: 'ok', note: 'ok' },
      },
      {
        name: 'got 500 gift',
        text: 'got 500 gift',
        today: '2026-12-06',
        decimals: 2,
        currencyCode: 'USD',
        expectedAmountMinor: 50000,
        expectedType: 'income',
        expectedCategoryId: 'cat-gift',
        expectedDate: '2026-12-06',
        expectedNote: 'got gift',
        expectedStatuses: { amount: 'ok', type: 'ok', category: 'ok', date: 'ok', note: 'ok' },
      },
      {
        name: 'lunch Rs 180 2 days ago (INR)',
        text: 'lunch Rs 180 2 days ago',
        today: '2026-12-06',
        decimals: 2,
        currencyCode: 'INR',
        expectedAmountMinor: 18000,
        expectedType: 'expense',
        expectedCategoryId: 'cat-food',
        expectedDate: '2026-12-04',
        expectedNote: 'lunch',
        expectedStatuses: { amount: 'ok', type: 'ok', category: 'ok', date: 'ok', note: 'ok' },
      },
      {
        name: 'JPY with 0 decimals (lunch 500)',
        text: 'lunch 500',
        today: '2026-12-06',
        decimals: 0,
        currencyCode: 'JPY',
        expectedAmountMinor: 500,
        expectedType: 'expense',
        expectedCategoryId: 'cat-food',
        expectedDate: '2026-12-06',
        expectedNote: 'lunch',
        expectedStatuses: { amount: 'ok', type: 'ok', category: 'ok', date: 'ok', note: 'ok' },
      },
      {
        name: 'Indian grouping 1,25,000',
        text: 'rent 1,25,000',
        today: '2026-12-06',
        decimals: 2,
        currencyCode: 'INR',
        expectedAmountMinor: 12500000,
        expectedType: 'expense',
        expectedCategoryId: 'cat-rent',
        expectedDate: '2026-12-06',
        expectedNote: 'rent',
        expectedStatuses: { amount: 'ok' },
      },
      {
        name: 'nov 5 and 5 nov formats',
        text: 'wifi bill 60 nov 5',
        today: '2026-12-06',
        decimals: 2,
        currencyCode: 'USD',
        expectedAmountMinor: 6000,
        expectedType: 'expense',
        expectedCategoryId: 'cat-bills',
        expectedDate: '2026-11-05',
        expectedNote: 'wifi bill',
        expectedStatuses: { amount: 'ok', date: 'ok', category: 'ok' },
      },
    ];

    it.each(cases)('$name', (tc) => {
      const res = parseEntry({
        text: tc.text,
        today: tc.today,
        decimals: tc.decimals,
        currencyCode: tc.currencyCode,
        categories: DEFAULT_CATEGORIES,
      });

      expect(res.amountMinor).toBe(tc.expectedAmountMinor);
      expect(res.type).toBe(tc.expectedType);
      expect(res.categoryId).toBe(tc.expectedCategoryId);
      expect(res.date).toBe(tc.expectedDate);
      expect(res.note).toBe(tc.expectedNote);
      if (tc.expectedStatuses) {
        for (const [k, status] of Object.entries(tc.expectedStatuses)) {
          expect(res.flags[k as keyof typeof res.flags].status).toBe(status);
        }
      }
    });
  });

  describe('number grouping, decimal limits, and MAX_AMOUNT', () => {
    it('validates Western and Indian thousands grouping', () => {
      expect(isValidThousandsGrouping('1250')).toBe(true);
      expect(isValidThousandsGrouping('1,250')).toBe(true);
      expect(isValidThousandsGrouping('1,234,567')).toBe(true);
      expect(isValidThousandsGrouping('1,25,000')).toBe(true);
      expect(isValidThousandsGrouping('12,34,567')).toBe(true);

      expect(isValidThousandsGrouping('1,2,3')).toBe(false);
      expect(isValidThousandsGrouping('1,23,45')).toBe(false);
      expect(isValidThousandsGrouping('123,45,678')).toBe(false);
      expect(isValidThousandsGrouping('1,2345')).toBe(false);
      expect(isValidThousandsGrouping('1,,000')).toBe(false);
    });

    it('rejects malformed grouping "1,2,3" with check flag', () => {
      const res = parseEntry({
        text: 'rent 1,2,3',
        today: TODAY,
        decimals: 2,
        currencyCode: 'INR',
        categories: DEFAULT_CATEGORIES,
      });
      expect(res.amountMinor).toBeNull();
      expect(res.flags.amount.status).toBe('check');
      expect(res.flags.amount.reason).toBe('malformed_number');
    });

    it('flags 4.505 with 2 decimals as too_many_decimals without rounding', () => {
      const res = parseEntry({
        text: 'coffee 4.505',
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(res.amountMinor).toBeNull();
      expect(res.flags.amount.status).toBe('check');
      expect(res.flags.amount.reason).toBe('too_many_decimals');
    });

    it('flags amount above MAX_AMOUNT with above_max_amount', () => {
      const tooBig = `${MAX_AMOUNT}0`;
      const res = parseEntry({
        text: `salary ${tooBig}`,
        today: TODAY,
        decimals: 0,
        currencyCode: 'JPY',
        categories: DEFAULT_CATEGORIES,
      });
      expect(res.amountMinor).toBeNull();
      expect(res.flags.amount.status).toBe('check');
      expect(res.flags.amount.reason).toBe('above_max_amount');
    });

    it('flags unsupported formats ("5k", "five hundred") with unsupported_format', () => {
      for (const text of ['rent 5k', 'rent five hundred', 'lunch 1.5k']) {
        const res = parseEntry({
          text,
          today: TODAY,
          decimals: 2,
          currencyCode: 'USD',
          categories: DEFAULT_CATEGORIES,
        });
        expect(res.amountMinor).toBeNull();
        expect(res.flags.amount.status).toBe('check');
        expect(res.flags.amount.reason).toBe('unsupported_format');
      }
    });

    it('flags "2 coffees 9.00" as several_numbers with both candidates', () => {
      const res = parseEntry({
        text: '2 coffees 9.00',
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(res.amountMinor).toBeNull();
      expect(res.flags.amount.status).toBe('check');
      expect(res.flags.amount.reason).toBe('several_numbers');
      expect(res.amountCandidates).toHaveLength(2);
      expect(res.amountCandidates.map((c) => c.amountMinor)).toEqual([200, 900]);
    });

    it('keeps number and flags other_currency for "$5" on an INR account', () => {
      const res = parseEntry({
        text: 'coffee $5',
        today: TODAY,
        decimals: 2,
        currencyCode: 'INR',
        categories: DEFAULT_CATEGORIES,
      });
      expect(res.amountMinor).toBe(500);
      expect(res.amountText).toBe('5');
      expect(res.flags.amount.status).toBe('check');
      expect(res.flags.amount.reason).toBe('other_currency');
    });

    it('flags missing amount when no number is present', () => {
      const res = parseEntry({
        text: 'coffee yesterday',
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(res.amountMinor).toBeNull();
      expect(res.flags.amount.status).toBe('missing');
      expect(res.flags.amount.reason).toBe('no_amount');
      expect(res.date).toBe('2026-12-05');
    });
  });

  describe('date rules: numeric ambiguity, bounds, leap years, weekdays, boundaries', () => {
    it('handles "rent 12000 5/11" ambiguity with INR day-first vs USD month-first', () => {
      const inrRes = parseEntry({
        text: 'rent 12000 5/11',
        today: '2026-12-06',
        decimals: 2,
        currencyCode: 'INR',
        categories: DEFAULT_CATEGORIES,
      });
      expect(inrRes.amountMinor).toBe(1200000);
      expect(inrRes.date).toBe('2026-11-05');
      expect(inrRes.flags.date.status).toBe('check');
      expect(inrRes.flags.date.reason).toBe('ambiguous_day_month');

      const usdRes = parseEntry({
        text: 'rent 12000 5/11',
        today: '2026-12-06',
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(usdRes.amountMinor).toBe(1200000);
      expect(usdRes.date).toBe('2026-05-11');
      expect(usdRes.flags.date.status).toBe('check');
      expect(usdRes.flags.date.reason).toBe('ambiguous_day_month');
    });

    it('rejects future dates and dates before 2000-01-01 by setting today and flagging check', () => {
      const future1 = parseEntry({
        text: 'coffee 5 tomorrow',
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(future1.date).toBe(TODAY);
      expect(future1.flags.date.status).toBe('check');
      expect(future1.flags.date.reason).toBe('future_date');

      const future2 = parseEntry({
        text: 'coffee 5 2028-01-15',
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(future2.date).toBe(TODAY);
      expect(future2.flags.date.status).toBe('check');
      expect(future2.flags.date.reason).toBe('future_date');

      const tooOld = parseEntry({
        text: 'coffee 5 1999-12-31',
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(tooOld.date).toBe(TODAY);
      expect(tooOld.flags.date.status).toBe('check');
      expect(tooOld.flags.date.reason).toBe('date_too_old');
    });

    it('accepts Feb 29 in a leap year and rejects 2025-02-29', () => {
      const leapIso = parseEntry({
        text: 'coffee 5 2024-02-29',
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(leapIso.date).toBe('2024-02-29');
      expect(leapIso.flags.date.status).toBe('ok');
      expect(leapIso.amountMinor).toBe(500);

      const leapText = parseEntry({
        text: 'coffee 5 feb 29',
        today: '2024-03-05',
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(leapText.date).toBe('2024-02-29');
      expect(leapText.flags.date.status).toBe('ok');

      const invalidLeap = parseEntry({
        text: 'coffee 5 2025-02-29',
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(invalidLeap.date).toBe(TODAY);
      expect(invalidLeap.flags.date.status).toBe('check');
      expect(invalidLeap.flags.date.reason).toBe('invalid_date');
      expect(invalidLeap.amountMinor).toBe(500);
    });

    it('resolves weekday words on Monday vs Friday (most recent on or before today, flag check)', () => {
      const monday = '2026-12-07';
      const friday = '2026-12-04';

      const monOnMon = parseEntry({
        text: 'coffee 5 monday',
        today: monday,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(monOnMon.date).toBe(monday);
      expect(monOnMon.flags.date.status).toBe('check');

      const friOnMon = parseEntry({
        text: 'coffee 5 friday',
        today: monday,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(friOnMon.date).toBe(friday);
      expect(friOnMon.flags.date.status).toBe('check');

      const friOnFri = parseEntry({
        text: 'coffee 5 friday',
        today: friday,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(friOnFri.date).toBe(friday);
      expect(friOnFri.flags.date.status).toBe('check');

      const monOnFri = parseEntry({
        text: 'coffee 5 monday',
        today: friday,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(monOnFri.date).toBe('2026-11-30');
      expect(monOnFri.flags.date.status).toBe('check');

      const lastFriOnFri = parseEntry({
        text: 'coffee 5 last friday',
        today: friday,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(lastFriOnFri.date).toBe('2026-11-27');
      expect(lastFriOnFri.flags.date.status).toBe('ok');
    });

    it('handles "2 days ago" across month boundary and year boundary', () => {
      const acrossMonth = parseEntry({
        text: 'lunch 10 2 days ago',
        today: '2026-03-01',
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(acrossMonth.date).toBe('2026-02-27');

      const acrossLeapMonth = parseEntry({
        text: 'lunch 10 2 days ago',
        today: '2024-03-01',
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(acrossLeapMonth.date).toBe('2024-02-28');

      const acrossYear = parseEntry({
        text: 'lunch 10 2 days ago',
        today: '2026-01-01',
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(acrossYear.date).toBe('2025-12-30');
    });
  });

  describe('type, category, note, recentNotes, archived/deleted isolation', () => {
    it('flags conflicting income and expense keywords together', () => {
      const res = parseEntry({
        text: 'salary lunch 500',
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(res.type).toBe('expense');
      expect(res.flags.type.status).toBe('check');
      expect(res.flags.type.reason).toBe('conflicting_type_keywords');
    });

    it('matches category names as whole words only ("rental" does not match "Rent")', () => {
      const res = parseEntry({
        text: 'rental 12000',
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(res.categoryId).toBeNull();
      expect(res.flags.category.status).toBe('missing');
    });

    it('flags several_categories when multiple categories match', () => {
      const res = parseEntry({
        text: 'food and transport 50',
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(res.categoryId).toBeNull();
      expect(res.flags.category.status).toBe('check');
      expect(res.flags.category.reason).toBe('several_categories');
      expect(res.categoryCandidates.map((c) => c.id)).toEqual(['cat-food', 'cat-transport']);
    });

    it('matches normalized note from recentNotes when no name or keyword matches', () => {
      const recentNotes: NlpRecentNoteInput[] = [
        { note: '  Blue   Bottle ', categoryId: 'cat-food', type: 'expense' },
      ];
      const res = parseEntry({
        text: 'blue bottle 6.50',
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
        recentNotes,
      });
      expect(res.categoryId).toBe('cat-food');
      expect(res.flags.category.status).toBe('ok');
      expect(res.flags.category.reason).toBe('recent_note_match');
    });

    it('never returns archived or deleted categories even if matched directly or via recentNotes', () => {
      const categoriesWithArchivedAndDeleted: NlpCategoryInput[] = [
        ...DEFAULT_CATEGORIES.filter((c) => c.id !== 'cat-food' && c.id !== 'cat-rent'),
        { id: 'cat-food', name: 'Food', type: 'expense', archived_at: '2026-11-01T00:00:00Z' },
        { id: 'cat-rent', name: 'Rent', type: 'expense', deleted_at: '2026-11-01T00:00:00Z' },
      ];

      const archivedKeyword = parseEntry({
        text: 'coffee 4.50',
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: categoriesWithArchivedAndDeleted,
        recentNotes: [{ note: 'coffee', categoryId: 'cat-food', type: 'expense' }],
      });
      expect(archivedKeyword.categoryId).toBeNull();
      expect(archivedKeyword.flags.category.status).toBe('missing');

      const deletedName = parseEntry({
        text: 'rent 12000',
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: categoriesWithArchivedAndDeleted,
      });
      expect(deletedName.categoryId).toBeNull();
      expect(deletedName.flags.category.status).toBe('missing');
    });

    it('handles empty input and truncates very long notes with check flag', () => {
      const emptyRes = parseEntry({
        text: '   ',
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(emptyRes.amountMinor).toBeNull();
      expect(emptyRes.categoryId).toBeNull();
      expect(emptyRes.note).toBe('');
      expect(emptyRes.date).toBe(TODAY);
      expect(emptyRes.flags.amount.status).toBe('missing');
      expect(emptyRes.flags.category.status).toBe('missing');

      const longWord = 'a'.repeat(550);
      const longRes = parseEntry({
        text: `coffee 4.50 ${longWord}`,
        today: TODAY,
        decimals: 2,
        currencyCode: 'USD',
        categories: DEFAULT_CATEGORIES,
      });
      expect(longRes.amountMinor).toBe(450);
      expect(longRes.note.length).toBe(MAX_NOTE_LENGTH);
      expect(longRes.flags.note.status).toBe('check');
      expect(longRes.flags.note.reason).toBe('note_truncated');
    });
  });

  describe('timezone safety and determinism', () => {
    const originalTz = process.env.TZ;

    afterEach(() => {
      if (originalTz === undefined) {
        delete process.env.TZ;
      } else {
        process.env.TZ = originalTz;
      }
    });

    it.each(['Pacific/Kiritimati', 'America/Los_Angeles', 'Pacific/Honolulu', 'Asia/Kolkata'])(
      'does not shift calendar dates in timezone %s',
      (tz) => {
        process.env.TZ = tz;
        const yesterday = parseEntry({
          text: 'coffee 4.50 yesterday',
          today: '2026-03-01',
          decimals: 2,
          currencyCode: 'USD',
          categories: DEFAULT_CATEGORIES,
        });
        expect(yesterday.date).toBe('2026-02-28');

        const twoDaysAgo = parseEntry({
          text: 'lunch 180 2 days ago',
          today: '2026-01-01',
          decimals: 2,
          currencyCode: 'INR',
          categories: DEFAULT_CATEGORIES,
        });
        expect(twoDaysAgo.date).toBe('2025-12-30');
      }
    );

    it('is purely deterministic: identical input always returns identical output', () => {
      const input = {
        text: 'lunch Rs 180 2 days ago',
        today: TODAY,
        decimals: 2,
        currencyCode: 'INR',
        categories: DEFAULT_CATEGORIES,
        recentNotes: [{ note: 'lunch', categoryId: 'cat-food', type: 'expense' as const }],
      };
      const first = parseEntry(input);
      const second = parseEntry(input);
      expect(first).toEqual(second);
    });
  });

  describe('UI flag messages', () => {
    it('maps required reasons to plain-language user messages', () => {
      expect(getFlagMessage('date', { status: 'check', reason: 'ambiguous_day_month' })).toBe(
        'Which date did you mean?'
      );
      expect(getFlagMessage('category', { status: 'missing', reason: 'no_category' })).toBe(
        'Pick a category'
      );
      expect(getFlagMessage('amount', { status: 'check', reason: 'several_numbers' })).toBe(
        'Several numbers found: tap the amount'
      );
      expect(getFlagMessage('amount', { status: 'check', reason: 'other_currency' })).toBe(
        'Different currency, no conversion'
      );
      expect(getFlagMessage('amount', { status: 'missing', reason: 'no_amount' })).toBe(
        "Couldn't find an amount"
      );

      expect(canConfirmWithLooksRight('date', { status: 'check', reason: 'ambiguous_day_month' })).toBe(true);
      expect(canConfirmWithLooksRight('amount', { status: 'check', reason: 'other_currency' })).toBe(true);
      expect(canConfirmWithLooksRight('amount', { status: 'check', reason: 'several_numbers' })).toBe(false);
      expect(canConfirmWithLooksRight('category', { status: 'missing', reason: 'no_category' })).toBe(false);
    });
  });
});
