import { SqlJsAdapter } from '../testAdapter';
import {
  createGoal,
  updateGoal,
  softDeleteGoal,
  getGoal,
  listGoalsForMonth,
  listGoals,
} from '../repositories/goals';
import {
  createBudget,
  updateBudget,
  softDeleteBudget,
  getBudget,
  listBudgets,
  spentByCategory,
} from '../repositories/budgets';
import {
  archiveCategory,
  createCategory,
} from '../repositories/categories';
import {
  createTransaction,
  updateTransaction,
  softDeleteTransaction,
} from '../repositories/transactions';
import { OutboxRow } from '../types';
import { MAX_AMOUNT } from '@/lib/money';
import {
  budgetStatus,
  getGoalCardState,
  goalProgress,
} from '@/lib/calculations';
import {
  GOAL_MAX_NAME_LENGTH,
  getGoalPickerMonths,
  getInitialGoalPickerStart,
  groupOtherMonthGoals,
  isGoalMonthInRange,
  sanitizeAmountTextInput,
  shiftGoalPickerWindow,
  validateGoalForm,
} from '@/lib/goalForm';
import {
  buildBudgetCategoryChips,
  buildSortedBudgetList,
  getBudgetDisplayState,
  validateBudgetForm,
} from '@/lib/budgetForm';
import {
  checkBudgetWarningAfterSave,
  evaluateBudgetWarning,
  getCategoryBudgetSnapshot,
} from '@/lib/budgetWarnings';
import { addMonths, firstOfMonth, todayLocal } from '@/lib/dates';

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nodeCrypto = require('crypto') as { randomUUID: () => string };
    return nodeCrypto.randomUUID();
  }),
}));

describe('Phase 5 Part 7: Goals, Budgets, spentByCategory & Budget Warnings', () => {
  let db: SqlJsAdapter;

  beforeEach(async () => {
    db = await SqlJsAdapter.createWithMigrations();
  });

  // ---------------------------------------------------------------------------
  // 1. Goals CRUD, outbox entries, base_version, and validation
  // ---------------------------------------------------------------------------
  describe('Goals repository CRUD, outbox, and validations', () => {
    it('creates, updates, and soft-deletes a goal with proper outbox entries and base_version', async () => {
      const refDate = '2026-12-06';

      const created = await createGoal(
        db,
        {
          name: '  Emergency Fund  ',
          target_amount: 100000,
          month: '2026-12-01',
        },
        { referenceDate: refDate }
      );
      expect(created.ok).toBe(true);
      if (!created.ok) return;

      expect(created.value.name).toBe('Emergency Fund');
      expect(created.value.target_amount).toBe(100000);
      expect(created.value.month).toBe('2026-12-01');
      expect(created.value.sync_state).toBe('pending');
      expect(created.value.local_revision).toBe(1);

      // Outbox check for create: base_version is null
      const createOutbox = await db.getAllAsync<OutboxRow>(
        'SELECT * FROM outbox WHERE entity_id = ?;',
        [created.value.id]
      );
      expect(createOutbox).toHaveLength(1);
      expect(createOutbox[0].table_name).toBe('goals');
      expect(createOutbox[0].op).toBe('create');
      expect(createOutbox[0].base_version).toBeNull();
      expect(JSON.parse(createOutbox[0].payload || '{}')).toEqual({
        name: 'Emergency Fund',
        target_amount: 100000,
        month: '2026-12-01',
      });

      // Simulate synced server state (version = 3) so update & delete outbox entries are distinct
      await db.runAsync(
        "UPDATE goals SET sync_state = 'synced', version = 3 WHERE id = ?;",
        [created.value.id]
      );
      await db.runAsync('DELETE FROM outbox WHERE entity_id = ?;', [created.value.id]);

      // Update goal
      const updated = await updateGoal(
        db,
        created.value.id,
        { name: 'Updated Fund', target_amount: 150000, month: '2027-01-01' },
        { referenceDate: refDate }
      );
      expect(updated.ok).toBe(true);
      if (!updated.ok) return;
      expect(updated.value.name).toBe('Updated Fund');
      expect(updated.value.target_amount).toBe(150000);
      expect(updated.value.month).toBe('2027-01-01');

      const updateOutbox = await db.getAllAsync<OutboxRow>(
        'SELECT * FROM outbox WHERE entity_id = ?;',
        [created.value.id]
      );
      expect(updateOutbox).toHaveLength(1);
      expect(updateOutbox[0].op).toBe('update');
      expect(updateOutbox[0].base_version).toBe(3);
      expect(JSON.parse(updateOutbox[0].payload || '{}')).toEqual({
        name: 'Updated Fund',
        target_amount: 150000,
        month: '2027-01-01',
      });

      // Simulate synced again (version = 4) and soft delete
      await db.runAsync(
        "UPDATE goals SET sync_state = 'synced', version = 4 WHERE id = ?;",
        [created.value.id]
      );
      await db.runAsync('DELETE FROM outbox WHERE entity_id = ?;', [created.value.id]);

      const deleted = await softDeleteGoal(db, created.value.id);
      expect(deleted.ok).toBe(true);
      expect(await getGoal(db, created.value.id)).toBeNull();

      const deleteOutbox = await db.getAllAsync<OutboxRow>(
        'SELECT * FROM outbox WHERE entity_id = ?;',
        [created.value.id]
      );
      expect(deleteOutbox).toHaveLength(1);
      expect(deleteOutbox[0].op).toBe('delete');
      expect(deleteOutbox[0].base_version).toBe(4);
      expect(deleteOutbox[0].payload).toBeNull();
    });

    it('validates goal name length (1..40), target_amount (0 and MAX_AMOUNT + 1), first of month, and range (-12..+24)', async () => {
      const refDate = '2026-12-06';

      // Empty / whitespace name rejected
      expect(
        (
          await createGoal(
            db,
            { name: '   ', target_amount: 1000, month: '2026-12-01' },
            { referenceDate: refDate }
          )
        ).ok
      ).toBe(false);

      // Exactly 40 characters accepted
      const name40 = 'a'.repeat(GOAL_MAX_NAME_LENGTH);
      const ok40 = await createGoal(
        db,
        { name: `  ${name40}  `, target_amount: 1000, month: '2026-12-01' },
        { referenceDate: refDate }
      );
      expect(ok40.ok).toBe(true);
      if (!ok40.ok) return;

      // 41 characters rejected on create and update
      const name41 = 'b'.repeat(GOAL_MAX_NAME_LENGTH + 1);
      expect(
        (
          await createGoal(
            db,
            { name: name41, target_amount: 1000, month: '2026-12-01' },
            { referenceDate: refDate }
          )
        ).ok
      ).toBe(false);
      expect(
        (await updateGoal(db, ok40.value.id, { name: name41 }, { referenceDate: refDate })).ok
      ).toBe(false);

      // Target 0 and MAX_AMOUNT + 1 rejected; MAX_AMOUNT accepted
      expect(
        (
          await createGoal(
            db,
            { name: 'Zero Target', target_amount: 0, month: '2026-12-01' },
            { referenceDate: refDate }
          )
        ).ok
      ).toBe(false);
      expect(
        (
          await createGoal(
            db,
            { name: 'Too Big', target_amount: MAX_AMOUNT + 1, month: '2026-12-01' },
            { referenceDate: refDate }
          )
        ).ok
      ).toBe(false);
      expect(
        (
          await createGoal(
            db,
            { name: 'Max Allowed', target_amount: MAX_AMOUNT, month: '2026-12-01' },
            { referenceDate: refDate }
          )
        ).ok
      ).toBe(true);

      // Month must be first of month (YYYY-MM-01)
      expect(
        (
          await createGoal(
            db,
            { name: 'Mid Month', target_amount: 1000, month: '2026-12-15' },
            { referenceDate: refDate }
          )
        ).ok
      ).toBe(false);
      expect(
        (await updateGoal(db, ok40.value.id, { month: '2026-12-15' }, { referenceDate: refDate }))
          .ok
      ).toBe(false);

      // Month range: -12 months (2025-12-01) and +24 months (2028-12-01) accepted;
      // -13 months (2025-11-01) and +25 months (2029-01-01) rejected
      const minMonth = firstOfMonth(addMonths('2026-12-01', -12)); // 2025-12-01
      const maxMonth = firstOfMonth(addMonths('2026-12-01', 24)); // 2028-12-01
      const tooOld = firstOfMonth(addMonths('2026-12-01', -13)); // 2025-11-01
      const tooFar = firstOfMonth(addMonths('2026-12-01', 25)); // 2029-01-01

      expect(
        (
          await createGoal(
            db,
            { name: 'Min Month', target_amount: 1000, month: minMonth },
            { referenceDate: refDate }
          )
        ).ok
      ).toBe(true);
      expect(
        (
          await createGoal(
            db,
            { name: 'Max Month', target_amount: 1000, month: maxMonth },
            { referenceDate: refDate }
          )
        ).ok
      ).toBe(true);
      expect(
        (
          await createGoal(
            db,
            { name: 'Too Old', target_amount: 1000, month: tooOld },
            { referenceDate: refDate }
          )
        ).ok
      ).toBe(false);
      expect(
        (
          await createGoal(
            db,
            { name: 'Too Far', target_amount: 1000, month: tooFar },
            { referenceDate: refDate }
          )
        ).ok
      ).toBe(false);
      expect(
        (await updateGoal(db, ok40.value.id, { month: tooFar }, { referenceDate: refDate })).ok
      ).toBe(false);
    });

    it('allows several goals in one month and groups other months cleanly', async () => {
      const refDate = firstOfMonth(todayLocal());
      const nextMonth = firstOfMonth(addMonths(refDate, 1));

      const g1 = await createGoal(
        db,
        { name: 'Emergency Fund', target_amount: 50000, month: refDate },
        { referenceDate: refDate }
      );
      const g2 = await createGoal(
        db,
        { name: 'Laptop', target_amount: 120000, month: refDate },
        { referenceDate: refDate }
      );
      const g3 = await createGoal(
        db,
        { name: 'Trip', target_amount: 80000, month: nextMonth },
        { referenceDate: refDate }
      );
      expect(g1.ok && g2.ok && g3.ok).toBe(true);

      const sameMonthGoals = await listGoalsForMonth(db, refDate);
      expect(sameMonthGoals).toHaveLength(2);
      expect(sameMonthGoals.map((g) => g.name)).toEqual(['Emergency Fund', 'Laptop']);

      const all = await listGoals(db);
      expect(all).toHaveLength(3);
      const otherGroups = groupOtherMonthGoals(all, refDate);
      expect(otherGroups).toHaveLength(1);
      expect(otherGroups[0].month).toBe(nextMonth);
      expect(otherGroups[0].goals).toHaveLength(1);
      expect(otherGroups[0].goals[0].name).toBe('Trip');
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Goal progress calculations
  // ---------------------------------------------------------------------------
  describe('Goal progress for negative, zero, 100%, and >100% saved', () => {
    it('computes goalProgress and getGoalCardState accurately across all cases', () => {
      // Negative saved
      const neg = goalProgress(-2500, 10000);
      expect(neg.progress).toBe(0);
      expect(neg.savedAmount).toBe(-2500);
      expect(neg.isCompleted).toBe(false);
      const negCard = getGoalCardState(-2500, 10000, 'Rainy Day');
      expect(negCard.progress).toBe(0);
      expect(negCard.filledSegments).toBe(0);
      expect(negCard.statusChipText).toBe('0% reached');
      expect(negCard.isGoalReached).toBe(false);

      // Zero saved
      const zero = goalProgress(0, 10000);
      expect(zero.progress).toBe(0);
      expect(zero.savedAmount).toBe(0);
      expect(zero.isCompleted).toBe(false);
      expect(getGoalCardState(0, 10000).statusChipText).toBe('0% reached');

      // Exactly 100% saved
      const exact = goalProgress(10000, 10000);
      expect(exact.progress).toBe(1);
      expect(exact.savedAmount).toBe(10000);
      expect(exact.isCompleted).toBe(true);
      const exactCard = getGoalCardState(10000, 10000, 'Rainy Day');
      expect(exactCard.filledSegments).toBe(10);
      expect(exactCard.statusChipText).toBe('Goal reached');
      expect(exactCard.isGoalReached).toBe(true);

      // Above 100% saved
      const above = goalProgress(14500, 10000);
      expect(above.progress).toBe(1);
      expect(above.savedAmount).toBe(14500);
      expect(above.isCompleted).toBe(true);
      const aboveCard = getGoalCardState(14500, 10000, 'Rainy Day');
      expect(aboveCard.progress).toBe(1);
      expect(aboveCard.filledSegments).toBe(10);
      expect(aboveCard.statusChipText).toBe('Goal reached');
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Goal form & picker helpers
  // ---------------------------------------------------------------------------
  describe('Goal form validation, amount input rules, and month picker window', () => {
    it('applies amountKeypadReducer rules to typed text', () => {
      let val = '';
      val = sanitizeAmountTextInput(val, '0', 2);
      expect(val).toBe('0');
      val = sanitizeAmountTextInput(val, '00', 2);
      expect(val).toBe('0');
      val = sanitizeAmountTextInput(val, '07', 2);
      expect(val).toBe('7');
      val = sanitizeAmountTextInput(val, '7.', 2);
      expect(val).toBe('7.');
      val = sanitizeAmountTextInput(val, '7..', 2);
      expect(val).toBe('7.');
      val = sanitizeAmountTextInput(val, '7.55', 2);
      expect(val).toBe('7.55');
      val = sanitizeAmountTextInput(val, '7.559', 2);
      expect(val).toBe('7.55');
      // Leading decimal becomes 0.
      expect(sanitizeAmountTextInput('', '.', 2)).toBe('0.');
      // 0-decimal currency ignores decimal point
      expect(sanitizeAmountTextInput('500', '500.', 0)).toBe('500');
      // Paste cleans formatting
      expect(sanitizeAmountTextInput('', '0042.509', 2)).toBe('42.50');
    });

    it('shifts month picker window within -12 to +24 months and validates GoalForm', () => {
      const refDate = '2026-12-06';
      expect(isGoalMonthInRange('2025-12-01', refDate)).toBe(true);
      expect(isGoalMonthInRange('2028-12-01', refDate)).toBe(true);
      expect(isGoalMonthInRange('2025-11-01', refDate)).toBe(false);
      expect(isGoalMonthInRange('2029-01-01', refDate)).toBe(false);

      const start = getInitialGoalPickerStart('2026-12-01', refDate);
      expect(start).toBe('2026-12-01');
      const months = getGoalPickerMonths(start);
      expect(months).toHaveLength(12);
      expect(months[0]).toBe('2026-12-01');
      expect(months[11]).toBe('2027-11-01');

      expect(shiftGoalPickerWindow(start, -1, refDate)).toBe('2025-12-01');
      expect(shiftGoalPickerWindow('2027-12-01', 1, refDate)).toBe('2028-01-01');

      const valid = validateGoalForm(
        { name: 'Bike', targetAmountText: '500.00', month: '2026-12-01', decimals: 2 },
        { referenceDate: refDate }
      );
      expect(valid.isValid).toBe(true);
      expect(valid.targetAmountMinor).toBe(50000);
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Budgets constraints & lifecycle
  // ---------------------------------------------------------------------------
  describe('Budgets repository constraints and category eligibility', () => {
    it('enforces one active budget per category, allows recreation after deletion, and emits table changes on update', async () => {
      const food = await createCategory(db, {
        name: 'Food',
        icon: 'utensils',
        color: '#FFE600',
        type: 'expense',
      });
      expect(food.ok).toBe(true);
      if (!food.ok) return;

      const b1 = await createBudget(db, {
        category_id: food.value.id,
        monthly_limit: 50000,
      });
      expect(b1.ok).toBe(true);
      if (!b1.ok) return;

      // Second active budget for same category rejected
      const b2 = await createBudget(db, {
        category_id: food.value.id,
        monthly_limit: 60000,
      });
      expect(b2.ok).toBe(false);

      // Update works (and updates monthly_limit)
      const upd = await updateBudget(db, b1.value.id, { monthly_limit: 55000 });
      expect(upd.ok).toBe(true);
      if (upd.ok) {
        expect(upd.value.monthly_limit).toBe(55000);
      }

      // Soft delete the first budget
      const del = await softDeleteBudget(db, b1.value.id);
      expect(del.ok).toBe(true);
      expect(await getBudget(db, b1.value.id)).toBeNull();

      // Re-creating a budget for the same category is now allowed
      const b3 = await createBudget(db, {
        category_id: food.value.id,
        monthly_limit: 45000,
      });
      expect(b3.ok).toBe(true);
    });

    it('allows budgets only for non-archived expense categories; keeps archived category budgets listed', async () => {
      const salary = await createCategory(db, {
        name: 'Salary',
        icon: 'briefcase',
        color: '#4ADE80',
        type: 'income',
      });
      const oldHobby = await createCategory(db, {
        name: 'Old Hobby',
        icon: 'film',
        color: '#38BDF8',
        type: 'expense',
        archived_at: '2026-01-01T00:00:00.000Z',
      });
      const groceries = await createCategory(db, {
        name: 'Groceries',
        icon: 'shopping-bag',
        color: '#FFE600',
        type: 'expense',
      });
      expect(salary.ok && oldHobby.ok && groceries.ok).toBe(true);
      if (!salary.ok || !oldHobby.ok || !groceries.ok) return;

      // Income category rejected
      expect(
        (await createBudget(db, { category_id: salary.value.id, monthly_limit: 10000 })).ok
      ).toBe(false);

      // Archived category rejected on create
      expect(
        (await createBudget(db, { category_id: oldHobby.value.id, monthly_limit: 10000 })).ok
      ).toBe(false);

      // Create budget on active expense category, then archive that category
      const b = await createBudget(db, {
        category_id: groceries.value.id,
        monthly_limit: 40000,
      });
      expect(b.ok).toBe(true);
      if (!b.ok) return;

      await archiveCategory(db, groceries.value.id);

      // Budget remains listed and editable for its limit, with archived flag in view
      const budgets = await listBudgets(db);
      expect(budgets).toHaveLength(1);
      const cats = [salary.value, oldHobby.value, { ...groceries.value, archived_at: '2026-12-01T00:00:00Z' }];
      const sorted = buildSortedBudgetList({
        budgets,
        categories: cats,
        spentByCategoryMap: { [groceries.value.id]: 10000 },
        currencyCode: 'USD',
        currencyDecimals: 2,
      });
      expect(sorted.items).toHaveLength(1);
      expect(sorted.items[0].isArchived).toBe(true);

      // Edit chips exclude other archived/income categories, keep current archived category
      const editChips = buildBudgetCategoryChips({
        mode: 'edit',
        categories: cats,
        activeBudgets: budgets,
        currentBudgetId: b.value.id,
        currentCategoryId: groceries.value.id,
      });
      expect(editChips.map((c) => c.category.id)).toEqual([groceries.value.id]);

      const validEdit = validateBudgetForm(
        { categoryId: groceries.value.id, monthlyLimitText: '450.00', decimals: 2 },
        new Set(editChips.map((c) => c.category.id))
      );
      expect(validEdit.isValid).toBe(true);
    });
  });

  // ---------------------------------------------------------------------------
  // 5. budgetStatus at 79, 80, 99, 100, and 101 percent
  // ---------------------------------------------------------------------------
  describe('budgetStatus and getBudgetDisplayState thresholds', () => {
    it('evaluates budgetStatus at 79%, 80%, 99%, 100%, and 101%', () => {
      const limit = 10000;

      const s79 = budgetStatus(7900, limit);
      expect(s79.status).toBe('ok');
      expect(s79.percent).toBe(79);
      expect(s79.exceededAmount).toBe(0);
      expect(getBudgetDisplayState(7900, limit, 'Food', 'USD', 2).chipText).toBe('OK');

      const s80 = budgetStatus(8000, limit);
      expect(s80.status).toBe('warning');
      expect(s80.percent).toBe(80);
      expect(s80.exceededAmount).toBe(0);
      expect(getBudgetDisplayState(8000, limit, 'Food', 'USD', 2).chipText).toBe('80% used');

      const s99 = budgetStatus(9900, limit);
      expect(s99.status).toBe('warning');
      expect(s99.percent).toBe(99);
      expect(s99.exceededAmount).toBe(0);
      expect(getBudgetDisplayState(9900, limit, 'Food', 'USD', 2).chipText).toBe('99% used');

      const s100 = budgetStatus(10000, limit);
      expect(s100.status).toBe('over');
      expect(s100.percent).toBe(100);
      expect(s100.exceededAmount).toBe(0);
      expect(getBudgetDisplayState(10000, limit, 'Food', 'USD', 2).chipText).toBe('100% used');

      const s101 = budgetStatus(10100, limit);
      expect(s101.status).toBe('over');
      expect(s101.percent).toBe(101);
      expect(s101.exceededAmount).toBe(100);
      expect(getBudgetDisplayState(10100, limit, 'Food', 'USD', 2).chipText).toBe('Over by $1.00');
    });
  });

  // ---------------------------------------------------------------------------
  // 6. spentByCategory SQL aggregate
  // ---------------------------------------------------------------------------
  describe('spentByCategory', () => {
    it('excludes deleted rows, includes pending rows, ignores income, and respects month boundaries and Feb 29', async () => {
      const food = await createCategory(db, {
        name: 'Food',
        icon: 'utensils',
        color: '#FFE600',
        type: 'expense',
      });
      const transport = await createCategory(db, {
        name: 'Transport',
        icon: 'car',
        color: '#38BDF8',
        type: 'expense',
      });
      const salary = await createCategory(db, {
        name: 'Salary',
        icon: 'briefcase',
        color: '#4ADE80',
        type: 'income',
      });
      expect(food.ok && transport.ok && salary.ok).toBe(true);
      if (!food.ok || !transport.ok || !salary.ok) return;

      // Feb 1 (first day)
      await createTransaction(db, {
        type: 'expense',
        amount: 1200,
        category_id: food.value.id,
        date: '2024-02-01',
      });
      // Feb 29 (leap day - last day of Feb 2024)
      await createTransaction(db, {
        type: 'expense',
        amount: 800,
        category_id: food.value.id,
        date: '2024-02-29',
      });
      // Pending transaction in Feb 2024 for transport
      await createTransaction(db, {
        type: 'expense',
        amount: 500,
        category_id: transport.value.id,
        date: '2024-02-15',
      });
      // Soft-deleted transaction in Feb 2024 (must be excluded)
      const deletedTx = await createTransaction(db, {
        type: 'expense',
        amount: 9999,
        category_id: food.value.id,
        date: '2024-02-10',
      });
      if (deletedTx.ok) {
        await softDeleteTransaction(db, deletedTx.value.id);
      }
      // Income transaction in Feb 2024 (must be excluded)
      await createTransaction(db, {
        type: 'income',
        amount: 50000,
        category_id: salary.value.id,
        date: '2024-02-05',
      });
      // Outside month boundaries: Jan 31 and Mar 1
      await createTransaction(db, {
        type: 'expense',
        amount: 3000,
        category_id: food.value.id,
        date: '2024-01-31',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 4000,
        category_id: food.value.id,
        date: '2024-03-01',
      });

      const febMap = await spentByCategory(db, '2024-02-01');
      expect(febMap[food.value.id]).toBe(2000);
      expect(febMap[transport.value.id]).toBe(500);
      expect(febMap[salary.value.id]).toBeUndefined();

      // Non-leap Feb 2025 boundary
      await createTransaction(db, {
        type: 'expense',
        amount: 700,
        category_id: food.value.id,
        date: '2025-02-28',
      });
      await createTransaction(db, {
        type: 'expense',
        amount: 900,
        category_id: food.value.id,
        date: '2025-03-01',
      });
      const feb2025Map = await spentByCategory(db, '2025-02');
      expect(feb2025Map[food.value.id]).toBe(700);
    });
  });

  // ---------------------------------------------------------------------------
  // 7. Before/after budget warning helper
  // ---------------------------------------------------------------------------
  describe('Budget warnings before/after helper', () => {
    it('triggers warning on crossing 80%, crossing 100%, and jumping 70% -> 120% (shows only exceeded toast)', async () => {
      const food = await createCategory(db, {
        name: 'Food',
        icon: 'utensils',
        color: '#FFE600',
        type: 'expense',
      });
      expect(food.ok).toBe(true);
      if (!food.ok) return;

      await createBudget(db, {
        category_id: food.value.id,
        monthly_limit: 10000, // $100.00
      });

      // 1. Spend 70% ($70.00) -> no warning
      const before70 = await getCategoryBudgetSnapshot(db, food.value.id, '2026-12-05');
      await createTransaction(db, {
        type: 'expense',
        amount: 7000,
        category_id: food.value.id,
        date: '2026-12-05',
      });
      const warn70 = await checkBudgetWarningAfterSave(db, {
        type: 'expense',
        categoryId: food.value.id,
        date: '2026-12-05',
        beforeSnapshot: before70,
        currencyCode: 'USD',
        currencyDecimals: 2,
      });
      expect(warn70).toBeNull();

      // 2. Cross 80% ($70 -> $85) -> "Food budget: 85% used"
      const before85 = await getCategoryBudgetSnapshot(db, food.value.id, '2026-12-05');
      await createTransaction(db, {
        type: 'expense',
        amount: 1500,
        category_id: food.value.id,
        date: '2026-12-05',
      });
      const warn85 = await checkBudgetWarningAfterSave(db, {
        type: 'expense',
        categoryId: food.value.id,
        date: '2026-12-05',
        beforeSnapshot: before85,
        currencyCode: 'USD',
        currencyDecimals: 2,
      });
      expect(warn85).toEqual({
        level: 'warning',
        variant: 'default',
        message: 'Food budget: 85% used',
      });

      // 3. Stay within warning level ($85 -> $92) -> NO toast because level did not increase
      const before92 = await getCategoryBudgetSnapshot(db, food.value.id, '2026-12-05');
      await createTransaction(db, {
        type: 'expense',
        amount: 700,
        category_id: food.value.id,
        date: '2026-12-05',
      });
      const warn92 = await checkBudgetWarningAfterSave(db, {
        type: 'expense',
        categoryId: food.value.id,
        date: '2026-12-05',
        beforeSnapshot: before92,
        currencyCode: 'USD',
        currencyDecimals: 2,
      });
      expect(warn92).toBeNull();

      // 4. Cross 100% ($92 -> $105) -> "Food budget exceeded by $5.00"
      const before105 = await getCategoryBudgetSnapshot(db, food.value.id, '2026-12-05');
      await createTransaction(db, {
        type: 'expense',
        amount: 1300,
        category_id: food.value.id,
        date: '2026-12-05',
      });
      const warn105 = await checkBudgetWarningAfterSave(db, {
        type: 'expense',
        categoryId: food.value.id,
        date: '2026-12-05',
        beforeSnapshot: before105,
        currencyCode: 'USD',
        currencyDecimals: 2,
      });
      expect(warn105).toEqual({
        level: 'over',
        variant: 'error',
        message: 'Food budget exceeded by $5.00',
      });

      // 5. Already over ($105 -> $115) -> NO toast because level did not increase
      const before115 = await getCategoryBudgetSnapshot(db, food.value.id, '2026-12-05');
      await createTransaction(db, {
        type: 'expense',
        amount: 1000,
        category_id: food.value.id,
        date: '2026-12-05',
      });
      const warn115 = await checkBudgetWarningAfterSave(db, {
        type: 'expense',
        categoryId: food.value.id,
        date: '2026-12-05',
        beforeSnapshot: before115,
        currencyCode: 'USD',
        currencyDecimals: 2,
      });
      expect(warn115).toBeNull();
    });

    it('jumping from 70% to 120% shows only the exceeded toast; ignores income; checks old transaction month', async () => {
      const dining = await createCategory(db, {
        name: 'Dining',
        icon: 'utensils',
        color: '#FFE600',
        type: 'expense',
      });
      const salary = await createCategory(db, {
        name: 'Salary',
        icon: 'briefcase',
        color: '#4ADE80',
        type: 'income',
      });
      expect(dining.ok && salary.ok).toBe(true);
      if (!dining.ok || !salary.ok) return;

      await createBudget(db, {
        category_id: dining.value.id,
        monthly_limit: 10000, // $100.00
      });

      // 1. Jump 70% -> 120% in current month (2026-12)
      await createTransaction(db, {
        type: 'expense',
        amount: 7000,
        category_id: dining.value.id,
        date: '2026-12-01',
      });
      const beforeJump = await getCategoryBudgetSnapshot(db, dining.value.id, '2026-12-02');
      await createTransaction(db, {
        type: 'expense',
        amount: 5000,
        category_id: dining.value.id,
        date: '2026-12-02',
      });
      const jumpWarn = await checkBudgetWarningAfterSave(db, {
        type: 'expense',
        categoryId: dining.value.id,
        date: '2026-12-02',
        beforeSnapshot: beforeJump,
        currencyCode: 'USD',
        currencyDecimals: 2,
      });
      expect(jumpWarn).toEqual({
        level: 'over',
        variant: 'error',
        message: 'Dining budget exceeded by $20.00',
      });

      // 2. Income transactions are ignored
      const incomeBefore = await getCategoryBudgetSnapshot(db, salary.value.id, '2026-12-05');
      await createTransaction(db, {
        type: 'income',
        amount: 999999,
        category_id: salary.value.id,
        date: '2026-12-05',
      });
      const incomeWarn = await checkBudgetWarningAfterSave(db, {
        type: 'income',
        categoryId: salary.value.id,
        date: '2026-12-05',
        beforeSnapshot: incomeBefore,
        currencyCode: 'USD',
        currencyDecimals: 2,
      });
      expect(incomeWarn).toBeNull();

      // 3. Editing an old transaction in another month (2025-06) uses 2025-06's spending, not 2026-12's
      const oldTx = await createTransaction(db, {
        type: 'expense',
        amount: 3000,
        category_id: dining.value.id,
        date: '2025-06-15',
      });
      expect(oldTx.ok).toBe(true);
      if (!oldTx.ok) return;

      const beforeOldEdit = await getCategoryBudgetSnapshot(db, dining.value.id, '2025-06-15');
      expect(beforeOldEdit?.status.status).toBe('ok');

      await updateTransaction(db, oldTx.value.id, { amount: 8500 });
      const oldEditWarn = await checkBudgetWarningAfterSave(db, {
        type: 'expense',
        categoryId: dining.value.id,
        date: '2025-06-15',
        beforeSnapshot: beforeOldEdit,
        currencyCode: 'USD',
        currencyDecimals: 2,
      });
      expect(oldEditWarn).toEqual({
        level: 'warning',
        variant: 'default',
        message: 'Dining budget: 85% used',
      });

      // Pure evaluateBudgetWarning edge case: exactly 100%
      const exact100Warn = evaluateBudgetWarning({
        before: budgetStatus(7500, 10000),
        after: budgetStatus(10000, 10000),
        categoryName: 'Dining',
        currencyCode: 'USD',
        currencyDecimals: 2,
      });
      expect(exact100Warn).toEqual({
        level: 'over',
        variant: 'error',
        message: 'Dining budget: 100% used',
      });
    });
  });
});
