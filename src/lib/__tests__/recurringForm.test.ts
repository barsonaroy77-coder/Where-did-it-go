import { SqlJsAdapter } from '../../db/testAdapter';
import { createCategory, archiveCategory } from '../../db/repositories/categories';
import {
  createRecurring,
  updateRecurring,
  softDeleteRecurring,
  countActiveRecurring,
} from '../../db/repositories/recurring';
import { CategoryRow, OutboxRow } from '../../db/types';
import { MAX_AMOUNT } from '../money';
import { MAX_NOTE_LENGTH } from '../validation';
import {
  SERVER_RECURRING_FREQUENCIES,
  computeAnchorDay,
  countPastStartOccurrences,
  formatRecurringScheduleSentence,
  getDeviceTimezone,
  getRecurringStartDateBounds,
  normalizeRecurringFrequency,
  sortRecurringRules,
  validateRecurringForm,
} from '../recurringForm';

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => globalThis.crypto.randomUUID()),
}));

function makeCategory(overrides: Partial<CategoryRow> = {}): CategoryRow {
  return {
    id: overrides.id ?? 'cat-expense-1',
    user_id: 'user-1',
    name: 'Rent',
    icon: 'home',
    color: '#FFE600',
    type: 'expense',
    archived_at: null,
    version: 1,
    change_seq: 1,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    deleted_at: null,
    local_revision: 0,
    sync_state: 'synced',
    ...overrides,
  };
}

describe('recurringForm & recurring repository', () => {
  const today = '2026-12-06';
  const expenseCat = makeCategory({ id: 'cat-exp', name: 'Rent', type: 'expense' });
  const incomeCat = makeCategory({ id: 'cat-inc', name: 'Salary', type: 'income' });
  const archivedCat = makeCategory({
    id: 'cat-arch',
    name: 'Old Gym',
    type: 'expense',
    archived_at: '2026-05-01T00:00:00.000Z',
  });
  const categories = [expenseCat, incomeCat, archivedCat];

  describe('validateRecurringForm', () => {
    it('rejects amount 0 and amount MAX_AMOUNT + 1', () => {
      const zeroRes = validateRecurringForm(
        {
          type: 'expense',
          amountText: '0',
          categoryId: expenseCat.id,
          frequency: 'monthly',
          startDate: today,
          decimals: 2,
        },
        categories,
        { today }
      );
      expect(zeroRes.isValid).toBe(false);
      expect(zeroRes.errors.amount).toBeDefined();

      // MAX_AMOUNT = 9007199254740991 -> in 2 decimals, 90071992547409.92 is MAX_AMOUNT + 1
      const overMaxStr = `${Math.floor((MAX_AMOUNT + 1) / 100)}.${String((MAX_AMOUNT + 1) % 100).padStart(2, '0')}`;
      const overRes = validateRecurringForm(
        {
          type: 'expense',
          amountText: overMaxStr,
          categoryId: expenseCat.id,
          frequency: 'monthly',
          startDate: today,
          decimals: 2,
        },
        categories,
        { today }
      );
      expect(overRes.isValid).toBe(false);
      expect(overRes.errors.amount).toBe('Amount exceeds maximum allowed');
    });

    it('rejects category of wrong type and archived category on create', () => {
      const wrongType = validateRecurringForm(
        {
          type: 'expense',
          amountText: '10.00',
          categoryId: incomeCat.id,
          frequency: 'monthly',
          startDate: today,
          decimals: 2,
        },
        categories,
        { today }
      );
      expect(wrongType.isValid).toBe(false);
      expect(wrongType.errors.category).toBe('Category does not match the selected type');

      const archived = validateRecurringForm(
        {
          type: 'expense',
          amountText: '10.00',
          categoryId: archivedCat.id,
          frequency: 'monthly',
          startDate: today,
          decimals: 2,
        },
        categories,
        { today }
      );
      expect(archived.isValid).toBe(false);
      expect(archived.errors.category).toBe('Archived categories cannot be selected');
    });

    it('validates start date range (today - 1 year to today + 5 years)', () => {
      const bounds = getRecurringStartDateBounds(today);
      expect(bounds.minDate).toBe('2025-12-06');
      expect(bounds.maxDate).toBe('2031-12-06');

      const minOk = validateRecurringForm(
        {
          type: 'expense',
          amountText: '10.00',
          categoryId: expenseCat.id,
          frequency: 'monthly',
          startDate: '2025-12-06',
          decimals: 2,
        },
        categories,
        { today }
      );
      expect(minOk.isValid).toBe(true);

      const maxOk = validateRecurringForm(
        {
          type: 'expense',
          amountText: '10.00',
          categoryId: expenseCat.id,
          frequency: 'monthly',
          startDate: '2031-12-06',
          decimals: 2,
        },
        categories,
        { today }
      );
      expect(maxOk.isValid).toBe(true);

      const tooOld = validateRecurringForm(
        {
          type: 'expense',
          amountText: '10.00',
          categoryId: expenseCat.id,
          frequency: 'monthly',
          startDate: '2025-12-05',
          decimals: 2,
        },
        categories,
        { today }
      );
      expect(tooOld.isValid).toBe(false);
      expect(tooOld.errors.startDate).toBeDefined();

      const tooFar = validateRecurringForm(
        {
          type: 'expense',
          amountText: '10.00',
          categoryId: expenseCat.id,
          frequency: 'monthly',
          startDate: '2031-12-07',
          decimals: 2,
        },
        categories,
        { today }
      );
      expect(tooFar.isValid).toBe(false);
      expect(tooFar.errors.startDate).toBeDefined();
    });

    it('accepts ONLY frequency values from the server list and rejects others', () => {
      for (const freq of SERVER_RECURRING_FREQUENCIES) {
        expect(normalizeRecurringFrequency(freq)).toBe(freq);
        const res = validateRecurringForm(
          {
            type: 'expense',
            amountText: '25.00',
            categoryId: expenseCat.id,
            frequency: freq,
            startDate: today,
            decimals: 2,
          },
          categories,
          { today }
        );
        expect(res.isValid).toBe(true);
        expect(res.normalizedFrequency).toBe(freq);
      }

      for (const invalid of ['hourly', 'quarterly', 'custom', '']) {
        expect(normalizeRecurringFrequency(invalid)).toBeNull();
        const res = validateRecurringForm(
          {
            type: 'expense',
            amountText: '25.00',
            categoryId: expenseCat.id,
            frequency: invalid,
            startDate: today,
            decimals: 2,
          },
          categories,
          { today }
        );
        expect(res.isValid).toBe(false);
        expect(res.errors.frequency).toBeDefined();
      }
    });

    it('rejects notes exceeding MAX_NOTE_LENGTH', () => {
      const longNote = 'a'.repeat(MAX_NOTE_LENGTH + 1);
      const res = validateRecurringForm(
        {
          type: 'expense',
          amountText: '10.00',
          categoryId: expenseCat.id,
          note: longNote,
          frequency: 'monthly',
          startDate: today,
          decimals: 2,
        },
        categories,
        { today }
      );
      expect(res.isValid).toBe(false);
      expect(res.errors.note).toBeDefined();
    });
  });

  describe('computeAnchorDay', () => {
    it('computes anchor_day (1..31) for every server frequency', () => {
      for (const freq of SERVER_RECURRING_FREQUENCIES) {
        expect(computeAnchorDay(freq, '2026-01-31')).toBe(31);
        expect(computeAnchorDay(freq, '2026-02-01')).toBe(1);
        expect(computeAnchorDay(freq, '2024-02-29')).toBe(29);
      }
    });
  });

  describe('formatRecurringScheduleSentence', () => {
    it('builds exact schedule sentences for each frequency', () => {
      expect(
        formatRecurringScheduleSentence({
          frequency: 'daily',
          start_date: '2026-12-06',
          anchor_day: 6,
        })
      ).toBe('Every day');

      // 2026-12-04 is Friday
      expect(
        formatRecurringScheduleSentence({
          frequency: 'weekly',
          start_date: '2026-12-04',
          anchor_day: 4,
        })
      ).toBe('Every week on Friday');

      expect(
        formatRecurringScheduleSentence({
          frequency: 'biweekly',
          start_date: '2026-12-04',
          anchor_day: 4,
        })
      ).toBe('Every 2 weeks on Friday');

      expect(
        formatRecurringScheduleSentence({
          frequency: 'monthly',
          start_date: '2026-01-31',
          anchor_day: 31,
        })
      ).toBe('Every month on the 31st');

      expect(
        formatRecurringScheduleSentence({
          frequency: 'monthly',
          start_date: '2026-01-11',
          anchor_day: 11,
        })
      ).toBe('Every month on the 11th');

      expect(
        formatRecurringScheduleSentence({
          frequency: 'monthly',
          start_date: '2026-01-22',
          anchor_day: 22,
        })
      ).toBe('Every month on the 22nd');

      expect(
        formatRecurringScheduleSentence({
          frequency: 'yearly',
          start_date: '2026-03-03',
          anchor_day: 3,
        })
      ).toBe('Every year on March 3rd');
    });
  });

  describe('countPastStartOccurrences', () => {
    it('returns 0 when start date is today or in the future', () => {
      expect(countPastStartOccurrences('2026-12-06', 'daily', 6, '2026-12-06')).toEqual({
        count: 0,
        capped: false,
      });
      expect(countPastStartOccurrences('2026-12-10', 'daily', 10, '2026-12-06')).toEqual({
        count: 0,
        capped: false,
      });
    });

    it('counts daily occurrences up to today', () => {
      // Dec 1, 2, 3, 4, 5, 6 = 6
      expect(countPastStartOccurrences('2026-12-01', 'daily', 1, '2026-12-06')).toEqual({
        count: 6,
        capped: false,
      });
    });

    it('counts weekly occurrences up to today', () => {
      // 14 days ago -> today-14, today-7, today = 3 occurrences (matches 0008 SQL test)
      expect(countPastStartOccurrences('2026-11-22', 'weekly', 22, '2026-12-06')).toEqual({
        count: 3,
        capped: false,
      });
    });

    it('counts monthly occurrences anchored on the 31st across short months', () => {
      // 2025-01-31, 2025-02-28, 2025-03-31, 2025-04-30 -> 4 occurrences
      expect(countPastStartOccurrences('2025-01-31', 'monthly', 31, '2025-04-30')).toEqual({
        count: 4,
        capped: false,
      });

      // Leap year 2024: 2024-01-31, 2024-02-29, 2024-03-31, 2024-04-15 -> 3 occurrences
      expect(countPastStartOccurrences('2024-01-31', 'monthly', 31, '2024-04-15')).toEqual({
        count: 3,
        capped: false,
      });
    });

    it('caps occurrence count at 400 per run', () => {
      // 500 days back daily
      const res = countPastStartOccurrences('2025-01-01', 'daily', 1, '2026-12-06');
      expect(res.count).toBe(400);
      expect(res.capped).toBe(true);
    });
  });

  describe('getDeviceTimezone & sortRecurringRules', () => {
    it('returns a non-empty timezone string', () => {
      expect(getDeviceTimezone().length).toBeGreaterThan(0);
    });

    it('sorts active rules before paused rules', () => {
      const paused = {
        id: 'r1',
        user_id: 'u1',
        type: 'expense' as const,
        amount: 100,
        category_id: 'c1',
        note: null,
        frequency: 'monthly' as const,
        start_date: '2026-01-01',
        next_date: '2026-02-01',
        schedule_timezone: 'UTC',
        anchor_day: 1,
        is_active: 0,
        version: 1,
        change_seq: 1,
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        deleted_at: null,
        local_revision: 0,
        sync_state: 'synced' as const,
      };
      const active = { ...paused, id: 'r2', is_active: 1, created_at: '2026-02-01T00:00:00Z' };
      const sorted = sortRecurringRules([paused, active]);
      expect(sorted.map((r) => r.id)).toEqual(['r2', 'r1']);
    });
  });

  describe('recurring outbox entries (sql.js)', () => {
    let db: SqlJsAdapter;

    beforeEach(async () => {
      db = await SqlJsAdapter.createWithMigrations();
    });

    it('creates, updates, pauses, and deletes recurring rules with exact outbox payloads and zero server-controlled fields', async () => {
      const catRes = await createCategory(db, {
        name: 'Utilities',
        icon: 'bolt',
        color: '#FFE600',
        type: 'expense',
      });
      expect(catRes.ok).toBe(true);
      if (!catRes.ok) return;

      // 1. CREATE
      const createRes = await createRecurring(db, {
        type: 'expense',
        amount: 4500,
        category_id: catRes.value.id,
        note: 'Internet',
        frequency: 'monthly',
        start_date: '2026-01-31',
        next_date: '2026-01-31',
        schedule_timezone: 'UTC',
        anchor_day: 31,
        is_active: true,
      });
      expect(createRes.ok).toBe(true);
      if (!createRes.ok) return;
      const ruleId = createRes.value.id;

      expect(await countActiveRecurring(db)).toBe(1);

      const createOutbox = await db.getFirstAsync<OutboxRow>(
        "SELECT * FROM outbox WHERE table_name = 'recurring' AND entity_id = ?;",
        [ruleId]
      );
      expect(createOutbox).not.toBeNull();
      expect(createOutbox?.op).toBe('create');
      expect(createOutbox?.base_version).toBeNull();
      const createPayload = JSON.parse(createOutbox?.payload ?? '{}');
      expect(createPayload).toEqual({
        type: 'expense',
        amount: 4500,
        category_id: catRes.value.id,
        note: 'Internet',
        frequency: 'monthly',
        start_date: '2026-01-31',
        next_date: '2026-01-31',
        schedule_timezone: 'UTC',
        anchor_day: 31,
        is_active: true,
      });
      expect(createPayload.id).toBeUndefined();
      expect(createPayload.user_id).toBeUndefined();
      expect(createPayload.version).toBeUndefined();
      expect(createPayload.change_seq).toBeUndefined();
      expect(createPayload.created_at).toBeUndefined();
      expect(createPayload.updated_at).toBeUndefined();
      expect(createPayload.deleted_at).toBeUndefined();

      // Simulate synced state at version 3
      await db.runAsync(
        "UPDATE recurring SET sync_state = 'synced', version = 3 WHERE id = ?;",
        [ruleId]
      );
      await db.runAsync('DELETE FROM outbox WHERE entity_id = ?;', [ruleId]);

      // 2. UPDATE (amount, note, frequency, anchor_day) — must NOT send next_date or server fields
      const updateRes = await updateRecurring(db, ruleId, {
        amount: 5000,
        note: 'Fiber Internet',
        frequency: 'weekly',
        anchor_day: 31,
      });
      expect(updateRes.ok).toBe(true);

      const updateOutbox = await db.getFirstAsync<OutboxRow>(
        "SELECT * FROM outbox WHERE table_name = 'recurring' AND entity_id = ?;",
        [ruleId]
      );
      expect(updateOutbox?.op).toBe('update');
      expect(updateOutbox?.base_version).toBe(3);
      const updatePayload = JSON.parse(updateOutbox?.payload ?? '{}');
      expect(updatePayload).toEqual({
        amount: 5000,
        note: 'Fiber Internet',
        frequency: 'weekly',
        anchor_day: 31,
      });
      expect(updatePayload.next_date).toBeUndefined();
      expect(updatePayload.version).toBeUndefined();
      expect(updatePayload.user_id).toBeUndefined();

      // Simulate synced again at version 4
      await db.runAsync(
        "UPDATE recurring SET sync_state = 'synced', version = 4 WHERE id = ?;",
        [ruleId]
      );
      await db.runAsync('DELETE FROM outbox WHERE entity_id = ?;', [ruleId]);

      // 3. PAUSE (is_active: false)
      const pauseRes = await updateRecurring(db, ruleId, { is_active: false });
      expect(pauseRes.ok).toBe(true);
      if (!pauseRes.ok) return;
      expect(pauseRes.value.is_active).toBe(0);
      expect(pauseRes.value.deleted_at).toBeNull();
      expect(await countActiveRecurring(db)).toBe(0);

      const pauseOutbox = await db.getFirstAsync<OutboxRow>(
        "SELECT * FROM outbox WHERE table_name = 'recurring' AND entity_id = ?;",
        [ruleId]
      );
      expect(pauseOutbox?.op).toBe('update');
      expect(pauseOutbox?.base_version).toBe(4);
      const pausePayload = JSON.parse(pauseOutbox?.payload ?? '{}');
      expect(pausePayload).toEqual({ is_active: false });
      expect(pausePayload.next_date).toBeUndefined();

      // Simulate synced again at version 5
      await db.runAsync(
        "UPDATE recurring SET sync_state = 'synced', version = 5 WHERE id = ?;",
        [ruleId]
      );
      await db.runAsync('DELETE FROM outbox WHERE entity_id = ?;', [ruleId]);

      // 4. DELETE
      const delRes = await softDeleteRecurring(db, ruleId);
      expect(delRes.ok).toBe(true);

      const delOutbox = await db.getFirstAsync<OutboxRow>(
        "SELECT * FROM outbox WHERE table_name = 'recurring' AND entity_id = ?;",
        [ruleId]
      );
      expect(delOutbox?.op).toBe('delete');
      expect(delOutbox?.base_version).toBe(5);
      expect(delOutbox?.payload).toBeNull();

      // Also verify archived category cannot be newly assigned via createRecurring
      await archiveCategory(db, catRes.value.id);
      const blockedCatRes = await createRecurring(db, {
        type: 'expense',
        amount: 1000,
        category_id: catRes.value.id,
        frequency: 'daily',
        start_date: '2026-12-01',
        next_date: '2026-12-01',
        schedule_timezone: 'UTC',
        anchor_day: 1,
      });
      expect(blockedCatRes.ok).toBe(false);
    });
  });
});
