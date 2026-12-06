import { SqlJsAdapter } from '../testAdapter';
import { archiveCategory, createCategory } from '../repositories/categories';
import {
  categoryBreakdown,
  createTransaction,
  monthlyTotalsRange,
  softDeleteTransaction,
} from '../repositories/transactions';
import { MAX_AMOUNT } from '../../lib/money';

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => globalThis.crypto.randomUUID()),
}));

describe('Insights Repository Functions (SQL Aggregates)', () => {
  let db: SqlJsAdapter;

  beforeEach(async () => {
    db = await SqlJsAdapter.createWithMigrations();
  });

  describe('monthlyTotalsRange', () => {
    it('returns one row per month including empty ones, across a year boundary and Feb 29, excluding deleted and including pending', async () => {
      const incCat = await createCategory(db, {
        name: 'Salary',
        icon: 'briefcase',
        color: '#4ADE80',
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

      // Range: 2023-11 to 2024-03 (5 months, crosses year boundary and leap Feb 2024)
      // 2023-11: first and last day of month
      await createTransaction(db, {
        type: 'income',
        amount: 10000,
        category_id: incCat.value.id,
        date: '2023-11-01',
        note: 'First day income',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 2500,
        category_id: expCat.value.id,
        date: '2023-11-30',
        note: 'Last day expense',
      });

      // 2023-12: pending local row (createTransaction inserts sync_state='pending')
      await createTransaction(db, {
        type: 'expense',
        amount: 4000,
        category_id: expCat.value.id,
        date: '2023-12-15',
        note: 'Pending December expense',
      });

      // Soft-deleted row in 2023-12 (must be excluded)
      const deletedDec = await createTransaction(db, {
        type: 'income',
        amount: 99999,
        category_id: incCat.value.id,
        date: '2023-12-20',
      });
      if (deletedDec.ok) {
        await softDeleteTransaction(db, deletedDec.value.id);
      }

      // 2024-01: completely empty (zeros)

      // 2024-02: leap day Feb 29 + first day Feb 1
      await createTransaction(db, {
        type: 'income',
        amount: 8000,
        category_id: incCat.value.id,
        date: '2024-02-01',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 3200,
        category_id: expCat.value.id,
        date: '2024-02-29',
        note: 'Leap day spend',
      });

      // 2024-03: completely empty (zeros)

      // Out-of-range transactions (must be excluded)
      await createTransaction(db, {
        type: 'expense',
        amount: 7777,
        category_id: expCat.value.id,
        date: '2023-10-31',
      });
      await createTransaction(db, {
        type: 'income',
        amount: 8888,
        category_id: incCat.value.id,
        date: '2024-04-01',
      });

      const rows = await monthlyTotalsRange(db, '2023-11-01', '2024-03-01');

      expect(rows).toHaveLength(5);
      expect(rows).toEqual([
        {
          month: '2023-11-01',
          income: 10000,
          spent: 2500,
          saved: 7500,
          exceedsMax: false,
        },
        {
          month: '2023-12-01',
          income: 0,
          spent: 4000,
          saved: -4000,
          exceedsMax: false,
        },
        {
          month: '2024-01-01',
          income: 0,
          spent: 0,
          saved: 0,
          exceedsMax: false,
        },
        {
          month: '2024-02-01',
          income: 8000,
          spent: 3200,
          saved: 4800,
          exceedsMax: false,
        },
        {
          month: '2024-03-01',
          income: 0,
          spent: 0,
          saved: 0,
          exceedsMax: false,
        },
      ]);
    });

    it('flags exceedsMax when monthly sum exceeds MAX_AMOUNT', async () => {
      const incCat = await createCategory(db, {
        name: 'Big Income',
        icon: 'briefcase',
        color: '#4ADE80',
        type: 'income',
      });
      expect(incCat.ok).toBe(true);
      if (!incCat.ok) return;

      await createTransaction(db, {
        type: 'income',
        amount: MAX_AMOUNT,
        category_id: incCat.value.id,
        date: '2026-06-01',
      });
      await createTransaction(db, {
        type: 'income',
        amount: 100,
        category_id: incCat.value.id,
        date: '2026-06-02',
      });

      const rows = await monthlyTotalsRange(db, '2026-06', '2026-06');
      expect(rows).toHaveLength(1);
      expect(rows[0].exceedsMax).toBe(true);
    });
  });

  describe('categoryBreakdown', () => {
    it('sorts by amount desc then name asc, includes archived categories, and excludes deleted transactions', async () => {
      const catFood = await createCategory(db, {
        name: 'Food',
        icon: 'utensils',
        color: '#FFE600',
        type: 'expense',
      });
      const catTransport = await createCategory(db, {
        name: 'Transport',
        icon: 'car',
        color: '#38BDF8',
        type: 'expense',
      });
      const catBills = await createCategory(db, {
        name: 'Bills',
        icon: 'receipt',
        color: '#FB923C',
        type: 'expense',
      });
      const catArchived = await createCategory(db, {
        name: 'Legacy Travel',
        icon: 'plane',
        color: '#C084FC',
        type: 'expense',
      });
      const catIncome = await createCategory(db, {
        name: 'Salary',
        icon: 'briefcase',
        color: '#4ADE80',
        type: 'income',
      });

      expect(
        catFood.ok &&
          catTransport.ok &&
          catBills.ok &&
          catArchived.ok &&
          catIncome.ok
      ).toBe(true);
      if (
        !catFood.ok ||
        !catTransport.ok ||
        !catBills.ok ||
        !catArchived.ok ||
        !catIncome.ok
      ) {
        return;
      }

      const month = '2026-04';

      await createTransaction(db, {
        type: 'expense',
        amount: 5000,
        category_id: catFood.value.id,
        date: '2026-04-01',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 3000,
        category_id: catTransport.value.id,
        date: '2026-04-10',
      });
      // Tie on 3000 with Transport -> 'Bills' comes before 'Transport' alphabetically
      await createTransaction(db, {
        type: 'expense',
        amount: 3000,
        category_id: catBills.value.id,
        date: '2026-04-12',
      });
      // Archived category transaction
      await createTransaction(db, {
        type: 'expense',
        amount: 1500,
        category_id: catArchived.value.id,
        date: '2026-04-30',
      });
      await archiveCategory(db, catArchived.value.id);

      // Income must not appear in expense breakdown
      await createTransaction(db, {
        type: 'income',
        amount: 20000,
        category_id: catIncome.value.id,
        date: '2026-04-05',
      });

      // Soft-deleted expense must be excluded
      const deletedTx = await createTransaction(db, {
        type: 'expense',
        amount: 9000,
        category_id: catFood.value.id,
        date: '2026-04-20',
      });
      if (deletedTx.ok) {
        await softDeleteTransaction(db, deletedTx.value.id);
      }

      const rows = await categoryBreakdown(db, month);

      expect(rows.map((r) => ({ name: r.name, amount: r.amount }))).toEqual([
        { name: 'Food', amount: 5000 },
        { name: 'Bills', amount: 3000 },
        { name: 'Transport', amount: 3000 },
        { name: 'Legacy Travel', amount: 1500 },
      ]);
      expect(rows.every((r) => !r.exceedsMax)).toBe(true);
    });
  });
});
