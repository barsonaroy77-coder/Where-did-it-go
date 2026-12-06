jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => require('crypto').randomUUID()),
}));

import { SqlJsAdapter } from '../testAdapter';
import { createCategory } from '../repositories/categories';
import {
  createTransaction,
  softDeleteTransaction,
  monthTotals,
  spendingByDay,
  topExpenseCategories,
} from '../repositories/transactions';
import { monthlySummary } from '../../lib/calculations';
import { TransactionRow } from '../types';

describe('Dashboard Repository Functions (SQL Aggregates)', () => {
  let db: SqlJsAdapter;

  beforeEach(async () => {
    db = await SqlJsAdapter.createWithMigrations();
  });

  describe('monthTotals', () => {
    it('equals monthlySummary on the same data (including first and last day, Feb 29, deleted excluded, pending included)', async () => {
      // 1. Create categories
      const incCat = await createCategory(db, {
        name: 'Salary',
        icon: 'briefcase',
        color: '#16A34A',
        type: 'income',
      });
      const expCat = await createCategory(db, {
        name: 'Groceries',
        icon: 'shopping-bag',
        color: '#FFE600',
        type: 'expense',
      });
      expect(incCat.ok && expCat.ok).toBe(true);
      if (!incCat.ok || !expCat.ok) return;

      const incId = incCat.value.id;
      const expId = expCat.value.id;

      // 2. Insert transactions for leap February 2024
      // First day of month (2024-02-01) - Income
      await createTransaction(db, {
        type: 'income',
        amount: 5000,
        category_id: incId,
        date: '2024-02-01',
        note: 'Month start paycheck',
      });

      // Mid month (2024-02-15) - Expense
      await createTransaction(db, {
        type: 'expense',
        amount: 1200,
        category_id: expId,
        date: '2024-02-15',
        note: 'Mid month food',
      });

      // Leap day / Last day of Feb 2024 (2024-02-29) - Expense
      await createTransaction(db, {
        type: 'expense',
        amount: 800,
        category_id: expId,
        date: '2024-02-29',
        note: 'Leap day dinner',
      });

      // Pending local transaction (sync_state = 'pending')
      await createTransaction(db, {
        type: 'expense',
        amount: 400,
        category_id: expId,
        date: '2024-02-20',
        note: 'Pending local coffee',
      });

      // Soft-deleted transaction in Feb 2024 (must be strictly excluded)
      const toDelete = await createTransaction(db, {
        type: 'expense',
        amount: 1500,
        category_id: expId,
        date: '2024-02-10',
        note: 'Mistake transaction',
      });
      if (toDelete.ok) {
        await softDeleteTransaction(db, toDelete.value.id);
      }

      // Transactions outside February 2024 (must be excluded)
      await createTransaction(db, {
        type: 'income',
        amount: 2000,
        category_id: incId,
        date: '2024-01-31',
        note: 'January income',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 3000,
        category_id: expId,
        date: '2024-03-01',
        note: 'March expense',
      });

      // 3. Query all non-deleted rows for Feb 2024 to compare with monthlySummary
      const allRows = await db.getAllAsync<TransactionRow>(
        'SELECT * FROM transactions WHERE date >= ? AND date <= ? AND deleted_at IS NULL;',
        ['2024-02-01', '2024-02-29']
      );

      const pureSummary = monthlySummary(allRows, '2024-02');
      const sqlTotals = await monthTotals(db, '2024-02');

      // Verify exact parity
      expect(sqlTotals.income).toBe(pureSummary.income);
      expect(sqlTotals.spent).toBe(pureSummary.spent);
      expect(sqlTotals.saved).toBe(pureSummary.saved);
      expect(sqlTotals.transactionCount).toBe(pureSummary.transactionCount);

      // Verify exact values
      expect(sqlTotals.income).toBe(5000);
      expect(sqlTotals.spent).toBe(1200 + 800 + 400); // 2400 (deleted 1500 excluded)
      expect(sqlTotals.saved).toBe(2600);
      expect(sqlTotals.transactionCount).toBe(4);
      expect(sqlTotals.incomeCount).toBe(1);
      expect(sqlTotals.spentCount).toBe(3);
      expect(sqlTotals.exceedsMax).toBe(false);
    });
  });

  describe('spendingByDay', () => {
    it('returns exactly 7 entries with zeros for empty days and handles a window that crosses a month boundary', async () => {
      const expCat = await createCategory(db, {
        name: 'Transport',
        icon: 'car',
        color: '#FFE600',
        type: 'expense',
      });
      if (!expCat.ok) return;

      // Window: 2026-10-26 to 2026-11-01 (7 days crossing month boundary)
      const from = '2026-10-26';
      const to = '2026-11-01';

      // Insert expense on 2026-10-28 and 2026-11-01
      await createTransaction(db, {
        type: 'expense',
        amount: 350,
        category_id: expCat.value.id,
        date: '2026-10-28',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 450,
        category_id: expCat.value.id,
        date: '2026-11-01',
      });

      const days = await spendingByDay(db, from, to);

      expect(days).toHaveLength(7);
      expect(days.map((d) => d.date)).toEqual([
        '2026-10-26',
        '2026-10-27',
        '2026-10-28',
        '2026-10-29',
        '2026-10-30',
        '2026-10-31',
        '2026-11-01',
      ]);

      // Check empty days have amount 0
      expect(days[0].amount).toBe(0);
      expect(days[1].amount).toBe(0);
      expect(days[2].amount).toBe(350);
      expect(days[3].amount).toBe(0);
      expect(days[4].amount).toBe(0);
      expect(days[5].amount).toBe(0);
      expect(days[6].amount).toBe(450);

      // Check day initials
      expect(days.map((d) => d.dayInitial)).toEqual(['M', 'T', 'W', 'T', 'F', 'S', 'S']);
    });
  });

  describe('topExpenseCategories', () => {
    it('orders by amount desc, breaks ties deterministically with name asc, and computes integer percentages', async () => {
      const catFood = await createCategory(db, { name: 'Food', icon: 'utensils', color: '#FFE600', type: 'expense' });
      const catTrans = await createCategory(db, { name: 'Transport', icon: 'car', color: '#FFE600', type: 'expense' });
      const catUtil = await createCategory(db, { name: 'Utilities', icon: 'home', color: '#FFE600', type: 'expense' });
      const catEnt = await createCategory(db, { name: 'Entertainment', icon: 'film', color: '#FFE600', type: 'expense' });

      if (!catFood.ok || !catTrans.ok || !catUtil.ok || !catEnt.ok) return;

      const month = '2026-03';
      // Total = 5000 + 3000 + 3000 + 1000 = 12000
      await createTransaction(db, { type: 'expense', amount: 5000, category_id: catFood.value.id, date: '2026-03-05' });
      await createTransaction(db, { type: 'expense', amount: 3000, category_id: catTrans.value.id, date: '2026-03-10' });
      await createTransaction(db, { type: 'expense', amount: 3000, category_id: catUtil.value.id, date: '2026-03-15' }); // Tie with Transport!
      await createTransaction(db, { type: 'expense', amount: 1000, category_id: catEnt.value.id, date: '2026-03-20' });

      // Limit = 3
      const top3 = await topExpenseCategories(db, month, 3);

      expect(top3).toHaveLength(3);

      // 1st: Food (5000 / 12000 = 41.67% -> 42%)
      expect(top3[0].name).toBe('Food');
      expect(top3[0].amount).toBe(5000);
      expect(top3[0].percent).toBe(42);

      // 2nd and 3rd: Tie on 3000. 'Transport' comes before 'Utilities' alphabetically (name ASC)
      expect(top3[1].name).toBe('Transport');
      expect(top3[1].amount).toBe(3000);
      expect(top3[1].percent).toBe(25);

      expect(top3[2].name).toBe('Utilities');
      expect(top3[2].amount).toBe(3000);
      expect(top3[2].percent).toBe(25);
    });

    it('returns empty array when total spent in month is 0', async () => {
      const top = await topExpenseCategories(db, '2026-05', 3);
      expect(top).toEqual([]);
    });
  });
});
