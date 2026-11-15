import { SqlJsAdapter } from '@/db/testAdapter';
import { createCategory } from '@/db/repositories/categories';
import {
  createTransaction,
  softDeleteTransaction,
  getTransactionTotals,
  getTransactionDayAggregates,
  listTransactionsWithCategory,
} from '@/db/repositories/transactions';
import {
  buildTransactionFilterSql,
  formatDateGroupHeader,
  buildActiveFilterChips,
  resolveTransactionTitles,
  shouldShowDeficitMessage,
  ActiveFilters,
} from '../transactionsFilters';

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => crypto.randomUUID()),
}));

describe('Transactions Tab & Filters (Phase 5, Part 4)', () => {
  let db: SqlJsAdapter;
  const userId = 'user-transactions-test';
  let foodCatId: string;
  let salaryCatId: string;

  beforeEach(async () => {
    db = await SqlJsAdapter.createWithMigrations();
    await db.runAsync(
      `INSERT INTO profiles (id, currency, currency_decimals, version, change_seq, created_at, updated_at)
       VALUES (?, 'USD', 2, 1, 0, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z');`,
      [userId]
    );

    const foodRes = await createCategory(db, {
      userId,
      name: 'Food',
      icon: 'utensils',
      color: '#FFE600',
      type: 'expense',
    });
    foodCatId = foodRes.ok ? foodRes.value.id : '';

    const salaryRes = await createCategory(db, {
      userId,
      name: 'Salary',
      icon: 'briefcase',
      color: '#16A34A',
      type: 'income',
    });
    salaryCatId = salaryRes.ok ? salaryRes.value.id : '';
  });

  // 1. the filter-to-SQL builder (type, category, date range, amount range, and a search containing % and _)
  describe('Filter-to-SQL builder', () => {
    it('builds parameterized SQL for type, category, date range, amount range, and search with % and _', async () => {
      const filters = {
        type: 'expense' as const,
        categoryIds: [foodCatId],
        customDateRange: { from: '2026-11-01', to: '2026-11-15' },
        minAmount: 100,
        maxAmount: 5000,
        search: '100%_organic\\coffee',
      };

      const result = buildTransactionFilterSql(filters, 'transactions');
      expect(result.whereClause).toContain('transactions.deleted_at IS NULL');
      expect(result.whereClause).toContain('transactions.date >= ?');
      expect(result.whereClause).toContain('transactions.date <= ?');
      expect(result.whereClause).toContain('transactions.type = ?');
      expect(result.whereClause).toContain('transactions.category_id IN (?)');
      expect(result.whereClause).toContain('transactions.amount >= ?');
      expect(result.whereClause).toContain('transactions.amount <= ?');
      expect(result.whereClause).toContain("LOWER(transactions.note) LIKE ? ESCAPE '\\'");

      // Verify parameters
      expect(result.params).toContain('2026-11-01');
      expect(result.params).toContain('2026-11-15');
      expect(result.params).toContain('expense');
      expect(result.params).toContain(foodCatId);
      expect(result.params).toContain(100);
      expect(result.params).toContain(5000);
      // Search parameter: \ escaped to \\, % to \%, _ to \_
      expect(result.params).toContain('%100\\%\\_organic\\\\coffee%');
    });

    it('correctly matches special search characters (% and _) in real SQLite', async () => {
      // Create transactions with special note characters
      await createTransaction(db, {
        type: 'expense',
        amount: 500,
        category_id: foodCatId,
        date: '2026-11-10',
        note: 'Coffee 100% Arabica',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 600,
        category_id: foodCatId,
        date: '2026-11-10',
        note: 'Coffee 1000 Arabica',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 700,
        category_id: foodCatId,
        date: '2026-11-10',
        note: 'Item_A special',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 800,
        category_id: foodCatId,
        date: '2026-11-10',
        note: 'ItemXA special',
      });

      // Search for "100%" (should match only "Coffee 100% Arabica", not "Coffee 1000 Arabica")
      const searchPercent = await listTransactionsWithCategory(db, {
        month: '2026-11-01',
        type: 'all',
        categoryIds: [],
        search: '100%',
      });
      expect(searchPercent).toHaveLength(1);
      expect(searchPercent[0].note).toBe('Coffee 100% Arabica');

      // Search for "Item_A" (should match only "Item_A special", not "ItemXA special")
      const searchUnderscore = await listTransactionsWithCategory(db, {
        month: '2026-11-01',
        type: 'all',
        categoryIds: [],
        search: 'Item_A',
      });
      expect(searchUnderscore).toHaveLength(1);
      expect(searchUnderscore[0].note).toBe('Item_A special');
    });
  });

  // 2. the totals aggregate equals the sum of the listed rows (including across pages and excluding deleted rows)
  describe('Totals aggregate', () => {
    it('totals aggregate equals the sum of listed rows across pages, strictly excluding deleted rows', async () => {
      // Insert 6 income rows (total = 6000)
      for (let i = 1; i <= 6; i++) {
        await createTransaction(db, {
          type: 'income',
          amount: 1000,
          category_id: salaryCatId,
          date: '2026-11-10',
          note: `Income ${i}`,
        });
      }

      // Insert 4 expense rows (total = 2000)
      for (let i = 1; i <= 4; i++) {
        await createTransaction(db, {
          type: 'expense',
          amount: 500,
          category_id: foodCatId,
          date: '2026-11-10',
          note: `Expense ${i}`,
        });
      }

      // Insert 2 deleted rows (1 income of 5000, 1 expense of 3000)
      const delIncome = await createTransaction(db, {
        type: 'income',
        amount: 5000,
        category_id: salaryCatId,
        date: '2026-11-10',
        note: 'Deleted income',
      });
      const delExpense = await createTransaction(db, {
        type: 'expense',
        amount: 3000,
        category_id: foodCatId,
        date: '2026-11-10',
        note: 'Deleted expense',
      });
      if (delIncome.ok) await softDeleteTransaction(db, delIncome.value.id);
      if (delExpense.ok) await softDeleteTransaction(db, delExpense.value.id);

      const filterOptions = {
        month: '2026-11-01',
        type: 'all' as const,
        categoryIds: [],
      };

      // Query totals via SQL aggregate
      const totals = await getTransactionTotals(db, filterOptions);
      expect(totals.income).toBe(6000);
      expect(totals.spent).toBe(2000);
      expect(totals.net).toBe(4000);
      expect(totals.count).toBe(10);
      expect(totals.exceedsMax).toBe(false);

      // Verify sum of listed rows across 3 pages (page size = 4)
      const page1 = await listTransactionsWithCategory(db, filterOptions, { limit: 4, offset: 0 });
      const page2 = await listTransactionsWithCategory(db, filterOptions, { limit: 4, offset: 4 });
      const page3 = await listTransactionsWithCategory(db, filterOptions, { limit: 4, offset: 8 });

      expect(page1).toHaveLength(4);
      expect(page2).toHaveLength(4);
      expect(page3).toHaveLength(2);

      const allPagedRows = [...page1, ...page2, ...page3];
      expect(allPagedRows).toHaveLength(10);

      const pagedIncome = allPagedRows
        .filter((r) => r.type === 'income')
        .reduce((sum, r) => sum + r.amount, 0);
      const pagedSpent = allPagedRows
        .filter((r) => r.type === 'expense')
        .reduce((sum, r) => sum + r.amount, 0);

      expect(totals.income).toBe(pagedIncome);
      expect(totals.spent).toBe(pagedSpent);
      expect(totals.net).toBe(pagedIncome - pagedSpent);
    });
  });

  // 3. the per-day group aggregate for a day that spans two pages
  describe('Per-day group aggregate spanning two pages', () => {
    it('computes correct count and net for a date split across pages', async () => {
      // Date 2026-11-20 has 5 transactions:
      // 2 incomes: 1000, 500 (+1500)
      // 3 expenses: 200, 300, 100 (-600)
      // Net should be 1500 - 600 = +900, count = 5.
      await createTransaction(db, {
        type: 'income',
        amount: 1000,
        category_id: salaryCatId,
        date: '2026-11-20',
      });
      await createTransaction(db, {
        type: 'income',
        amount: 500,
        category_id: salaryCatId,
        date: '2026-11-20',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 200,
        category_id: foodCatId,
        date: '2026-11-20',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 300,
        category_id: foodCatId,
        date: '2026-11-20',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 100,
        category_id: foodCatId,
        date: '2026-11-20',
      });

      // Date 2026-11-21 has 2 transactions
      await createTransaction(db, {
        type: 'income',
        amount: 2000,
        category_id: salaryCatId,
        date: '2026-11-21',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 400,
        category_id: foodCatId,
        date: '2026-11-21',
      });

      const filterOptions = {
        month: '2026-11-01',
        type: 'all' as const,
        categoryIds: [],
      };

      // Page size = 4
      // Page 1 gets 2 items from Nov 21 and first 2 items from Nov 20.
      // Page 2 gets remaining 3 items from Nov 20.
      const page1 = await listTransactionsWithCategory(db, filterOptions, { limit: 4, offset: 0 });
      const page2 = await listTransactionsWithCategory(db, filterOptions, { limit: 4, offset: 4 });

      expect(page1.filter((r) => r.date === '2026-11-20')).toHaveLength(2);
      expect(page2.filter((r) => r.date === '2026-11-20')).toHaveLength(3);

      // Verify the day aggregate query gives the TRUE total over the whole filter result
      const dayAggregates = await getTransactionDayAggregates(db, filterOptions);
      expect(dayAggregates['2026-11-20']).toBeDefined();
      expect(dayAggregates['2026-11-20'].count).toBe(5);
      expect(dayAggregates['2026-11-20'].net).toBe(900);
    });
  });

  // 4. the date-group header helper (Today, Yesterday, a date, year change)
  describe('Date-group header helper', () => {
    const today = '2026-11-25';

    it('returns "TODAY" for the current date with isToday: true', () => {
      const header = formatDateGroupHeader('2026-11-25', today);
      expect(header).toEqual({ label: 'TODAY', isToday: true });
    });

    it('returns "YESTERDAY" for yesterday with isToday: false', () => {
      const header = formatDateGroupHeader('2026-11-24', today);
      expect(header).toEqual({ label: 'YESTERDAY', isToday: false });
    });

    it('returns formatted date like "NOV 20" for an earlier date in the same year', () => {
      const header = formatDateGroupHeader('2026-11-20', today);
      expect(header).toEqual({ label: 'NOV 20', isToday: false });
    });

    it('returns formatted date with year like "NOV 24, 2025" when year changes', () => {
      const header = formatDateGroupHeader('2025-11-24', today);
      expect(header).toEqual({ label: 'NOV 24, 2025', isToday: false });
    });
  });

  // 5. the active-filter chip builder
  describe('Active-filter chip builder', () => {
    it('builds chips for type, categories, amount range, and date range; excludes month and search', () => {
      const filters: ActiveFilters = {
        type: 'expense',
        categoryIds: ['cat-food', 'cat-transit'],
        minAmount: 1000,
        maxAmount: 5000,
        customDateRange: { from: '2026-11-01', to: '2026-11-15' },
      };

      const categoriesById = {
        'cat-food': { name: 'Food & Dining' },
        'cat-transit': { name: 'Transit' },
      };

      const chips = buildActiveFilterChips({
        filters,
        categoriesById,
        currencySymbol: '$',
        decimals: 2,
      });

      expect(chips).toHaveLength(5);
      expect(chips.find((c) => c.id === 'type')?.label).toBe('Expenses');
      expect(chips.find((c) => c.id === 'category_cat-food')?.label).toBe('Food & Dining');
      expect(chips.find((c) => c.id === 'category_cat-transit')?.label).toBe('Transit');
      expect(chips.find((c) => c.id === 'amount')?.label).toBe('$10.00 - $50.00');
      expect(chips.find((c) => c.id === 'customDateRange')?.label).toBe('2026-11-01 - 2026-11-15');

      // Ensure month and search are NEVER chips
      expect(chips.some((c) => c.id === 'month')).toBe(false);
      expect(chips.some((c) => c.id === 'search')).toBe(false);
    });

    it('handles min-only and max-only amount filters', () => {
      const minOnly = buildActiveFilterChips({
        filters: { type: 'all', categoryIds: [], minAmount: 1500, customDateRange: null },
        categoriesById: {},
        currencySymbol: '$',
        decimals: 2,
      });
      expect(minOnly[0].label).toBe('>= $15.00');

      const maxOnly = buildActiveFilterChips({
        filters: { type: 'all', categoryIds: [], maxAmount: 2500, customDateRange: null },
        categoriesById: {},
        currencySymbol: '$',
        decimals: 2,
      });
      expect(maxOnly[0].label).toBe('<= $25.00');
    });
  });

  // 6. pagination with 2 pages and a deleted row in the middle
  describe('Pagination with deleted row', () => {
    it('correctly paginates across 2 pages when a row in the middle is deleted', async () => {
      // Insert 4 transactions with descending dates
      await createTransaction(db, {
        type: 'expense',
        amount: 100,
        category_id: foodCatId,
        date: '2026-11-11',
        note: 'Tx 1',
      });
      const res2 = await createTransaction(db, {
        type: 'expense',
        amount: 200,
        category_id: foodCatId,
        date: '2026-11-12',
        note: 'Tx 2',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 300,
        category_id: foodCatId,
        date: '2026-11-13',
        note: 'Tx 3',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 400,
        category_id: foodCatId,
        date: '2026-11-14',
        note: 'Tx 4',
      });

      // Soft delete Tx 2 (in the middle)
      if (res2.ok) {
        await softDeleteTransaction(db, res2.value.id);
      }

      const filterOptions = {
        month: '2026-11-01',
        type: 'all' as const,
        categoryIds: [],
      };

      // Page size 2:
      // Page 1 should return Tx 4, Tx 3 (2 items)
      // Page 2 should return Tx 1 (1 item)
      // Tx 2 must NOT appear
      const page1 = await listTransactionsWithCategory(db, filterOptions, { limit: 2, offset: 0 });
      expect(page1).toHaveLength(2);
      expect(page1.map((r) => r.note)).toEqual(['Tx 4', 'Tx 3']);

      const page2 = await listTransactionsWithCategory(db, filterOptions, { limit: 2, offset: 2 });
      expect(page2).toHaveLength(1);
      expect(page2[0].note).toBe('Tx 1');

      // Combined across pages: only non-deleted transactions
      const combinedNotes = [...page1, ...page2].map((r) => r.note);
      expect(combinedNotes).toEqual(['Tx 4', 'Tx 3', 'Tx 1']);
    });
  });

  // 7. the empty-note fallback
  describe('Empty-note fallback', () => {
    it('uses note as title and category as subtitle when note is present', () => {
      const titles = resolveTransactionTitles('Coffee with friends', 'Food');
      expect(titles.title).toBe('Coffee with friends');
      expect(titles.subtitle).toBe('Food');
    });

    it('falls back to category name as title and omits subtitle when note is empty or null', () => {
      const nullNote = resolveTransactionTitles(null, 'Food');
      expect(nullNote.title).toBe('Food');
      expect(nullNote.subtitle).toBeNull();

      const emptyNote = resolveTransactionTitles('', 'Groceries');
      expect(emptyNote.title).toBe('Groceries');
      expect(emptyNote.subtitle).toBeNull();

      const whitespaceNote = resolveTransactionTitles('   ', 'Transport');
      expect(whitespaceNote.title).toBe('Transport');
      expect(whitespaceNote.subtitle).toBeNull();
    });
  });

  // 8. the "Spent X more than earned." rule (shown only with no filters and a negative net)
  describe('"Spent X more than earned." rule', () => {
    const emptyFilters: ActiveFilters = {
      type: 'all',
      categoryIds: [],
      minAmount: undefined,
      maxAmount: undefined,
      customDateRange: null,
    };

    it('shows message only when net < 0 and NO filters or search are active', () => {
      // Net is negative and no filters -> true
      expect(shouldShowDeficitMessage(-500, emptyFilters)).toBe(true);

      // Net is positive or zero -> false
      expect(shouldShowDeficitMessage(500, emptyFilters)).toBe(false);
      expect(shouldShowDeficitMessage(0, emptyFilters)).toBe(false);

      // Net is negative but type filter is active -> false
      expect(
        shouldShowDeficitMessage(-500, { ...emptyFilters, type: 'expense' })
      ).toBe(false);

      // Net is negative but category filter is active -> false
      expect(
        shouldShowDeficitMessage(-500, { ...emptyFilters, categoryIds: ['cat-1'] })
      ).toBe(false);

      // Net is negative but amount filter is active -> false
      expect(
        shouldShowDeficitMessage(-500, { ...emptyFilters, minAmount: 100 })
      ).toBe(false);

      // Net is negative but custom date range is active -> false
      expect(
        shouldShowDeficitMessage(-500, {
          ...emptyFilters,
          customDateRange: { from: '2026-11-01' },
        })
      ).toBe(false);

      // Net is negative but search is active -> false
      expect(shouldShowDeficitMessage(-500, emptyFilters, 'lunch')).toBe(false);
    });
  });
});
