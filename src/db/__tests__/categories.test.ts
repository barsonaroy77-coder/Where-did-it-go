import { SqlJsAdapter } from '../testAdapter';
import {
  archiveCategory,
  budgetCountForCategory,
  createCategory,
  getCategory,
  getTransactionCountsByCategory,
  listCategories,
  recurringCountForCategory,
  softDeleteCategory,
  transactionCountForCategory,
  unarchiveCategory,
  updateCategory,
} from '../repositories/categories';
import {
  createTransaction,
  updateTransaction,
} from '../repositories/transactions';
import { createBudget } from '../repositories/budgets';
import { createRecurring } from '../repositories/recurring';
import { OutboxRow } from '../types';
import {
  CATEGORY_PICKER_ICONS,
  isKnownCategoryIcon,
  KNOWN_CATEGORY_ICON_NAMES,
} from '@/lib/categoryIcons';
import {
  buildArchiveCategoryMessage,
  partitionAndSortCategories,
  validateCategoryForm,
} from '@/lib/categoryForm';
import { getCategoryIconComponent } from '@/components/icons';
import { categoryPalette, colors } from '@/theme';
import { getContrastRatio } from '@/lib/contrast';

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const nodeCrypto = require('crypto') as { randomUUID: () => string };
    return nodeCrypto.randomUUID();
  }),
}));

declare const __dirname: string;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const fs = require('fs') as { readFileSync: (filePath: string, encoding: 'utf8') => string };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const path = require('path') as { resolve: (...segments: string[]) => string };

describe('Categories Repository, Validation, Lifecycle & Seed Coverage', () => {
  let db: SqlJsAdapter;

  beforeEach(async () => {
    db = await SqlJsAdapter.createWithMigrations();
  });

  // ---------------------------------------------------------------------------
  // 1. Create: outbox entry payload & base_version null
  // ---------------------------------------------------------------------------
  it('creates category with exact outbox payload and base_version null', async () => {
    const res = await createCategory(db, {
      name: '  Coffee & Tea  ',
      icon: 'coffee',
      color: '#FFE600',
      type: 'expense',
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.value.name).toBe('Coffee & Tea');
    expect(res.value.icon).toBe('coffee');
    expect(res.value.color).toBe('#FFE600');
    expect(res.value.type).toBe('expense');
    expect(res.value.archived_at).toBeNull();
    expect(res.value.sync_state).toBe('pending');
    expect(res.value.local_revision).toBe(1);

    const outboxRows = await db.getAllAsync<OutboxRow>(
      'SELECT * FROM outbox WHERE entity_id = ?;',
      [res.value.id]
    );
    expect(outboxRows).toHaveLength(1);
    const outbox = outboxRows[0];
    expect(outbox.table_name).toBe('categories');
    expect(outbox.op).toBe('create');
    expect(outbox.base_version).toBeNull();
    expect(outbox.status).toBe('pending');

    const payload = JSON.parse(outbox.payload || '{}');
    expect(payload).toEqual({
      name: 'Coffee & Tea',
      icon: 'coffee',
      color: '#FFE600',
      type: 'expense',
      archived_at: null,
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Name trimming, length 30 and 31
  // ---------------------------------------------------------------------------
  it('trims category names, allows length 30, and rejects length 31 and empty names', async () => {
    const emptyRes = await createCategory(db, {
      name: '   ',
      icon: 'utensils',
      color: '#FFE600',
      type: 'expense',
    });
    expect(emptyRes.ok).toBe(false);

    const len30 = `  ${'a'.repeat(30)}  `;
    const okRes = await createCategory(db, {
      name: len30,
      icon: 'utensils',
      color: '#FFE600',
      type: 'expense',
    });
    expect(okRes.ok).toBe(true);
    if (!okRes.ok) return;
    expect(okRes.value.name).toHaveLength(30);

    const len31 = 'b'.repeat(31);
    const failRes = await createCategory(db, {
      name: len31,
      icon: 'utensils',
      color: '#FFE600',
      type: 'expense',
    });
    expect(failRes.ok).toBe(false);

    const updateFail = await updateCategory(db, okRes.value.id, { name: len31 });
    expect(updateFail.ok).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // 3. Duplicate names: case-insensitive, same type, archived counts, different type allowed
  // ---------------------------------------------------------------------------
  it('enforces case-insensitive unique names per type (including archived) while allowing same name on different type', async () => {
    const activeExp = await createCategory(db, {
      name: 'Travel',
      icon: 'plane',
      color: '#38BDF8',
      type: 'expense',
    });
    expect(activeExp.ok).toBe(true);
    if (!activeExp.ok) return;

    // Duplicate same type (different case & whitespace) -> rejected
    const dupSameType = await createCategory(db, {
      name: '  travel  ',
      icon: 'car',
      color: '#FFE600',
      type: 'expense',
    });
    expect(dupSameType.ok).toBe(false);

    // Same name on different type -> allowed
    const sameNameDiffType = await createCategory(db, {
      name: 'Travel',
      icon: 'briefcase',
      color: '#4ADE80',
      type: 'income',
    });
    expect(sameNameDiffType.ok).toBe(true);

    // Archive the expense category -> archived ones still count against uniqueness
    await archiveCategory(db, activeExp.value.id);
    const dupAgainstArchived = await createCategory(db, {
      name: 'TRAVEL',
      icon: 'car',
      color: '#FFE600',
      type: 'expense',
    });
    expect(dupAgainstArchived.ok).toBe(false);

    // Form validator matches repository rule
    const allCats = await listCategories(db, { includeArchived: true });
    const formCheck = validateCategoryForm(
      { name: 'travel', type: 'expense', icon: 'car', color: '#FFE600' },
      allCats
    );
    expect(formCheck.isValid).toBe(false);
    expect(formCheck.errors.name).toBe('A category with this name already exists');

    // Deleted category does NOT block reuse of its name
    const tempCat = await createCategory(db, {
      name: 'Temporary',
      icon: 'star',
      color: '#FB923C',
      type: 'expense',
    });
    expect(tempCat.ok).toBe(true);
    if (!tempCat.ok) return;
    await softDeleteCategory(db, tempCat.value.id);
    const reuseAfterDelete = await createCategory(db, {
      name: 'Temporary',
      icon: 'star',
      color: '#FB923C',
      type: 'expense',
    });
    expect(reuseAfterDelete.ok).toBe(true);
  });

  // ---------------------------------------------------------------------------
  // 4. Type is not changeable on update
  // ---------------------------------------------------------------------------
  it('rejects changing category type on update', async () => {
    const cat = await createCategory(db, {
      name: 'Dining',
      icon: 'utensils',
      color: '#FFE600',
      type: 'expense',
    });
    expect(cat.ok).toBe(true);
    if (!cat.ok) return;

    const changeType = await updateCategory(db, cat.value.id, { type: 'income' });
    expect(changeType.ok).toBe(false);

    const sameType = await updateCategory(db, cat.value.id, {
      name: 'Dining Out',
      type: 'expense',
    });
    expect(sameType.ok).toBe(true);
    if (!sameType.ok) return;
    expect(sameType.value.type).toBe('expense');
    expect(sameType.value.name).toBe('Dining Out');
  });

  // ---------------------------------------------------------------------------
  // 5. Invalid color and unknown icon rejected
  // ---------------------------------------------------------------------------
  it('rejects invalid hex color and unknown icon names on create and update', async () => {
    const badColor = await createCategory(db, {
      name: 'Groceries',
      icon: 'utensils',
      color: 'yellow',
      type: 'expense',
    });
    expect(badColor.ok).toBe(false);

    const shortColor = await createCategory(db, {
      name: 'Groceries',
      icon: 'utensils',
      color: '#FFF',
      type: 'expense',
    });
    expect(shortColor.ok).toBe(false);

    const badIcon = await createCategory(db, {
      name: 'Groceries',
      icon: 'not-a-real-icon',
      color: '#FFE600',
      type: 'expense',
    });
    expect(badIcon.ok).toBe(false);

    const validCat = await createCategory(db, {
      name: 'Groceries',
      icon: 'utensils',
      color: '#FFE600',
      type: 'expense',
    });
    expect(validCat.ok).toBe(true);
    if (!validCat.ok) return;

    const badColorUpdate = await updateCategory(db, validCat.value.id, { color: '#GGGGGG' });
    expect(badColorUpdate.ok).toBe(false);

    const badIconUpdate = await updateCategory(db, validCat.value.id, { icon: 'unicorn' });
    expect(badIconUpdate.ok).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // 6. Archive and restore (outbox entries, state, coalescing when pending)
  // ---------------------------------------------------------------------------
  it('archives and restores category, coalescing into one outbox entry when archive is still pending', async () => {
    const cat = await createCategory(db, {
      name: 'Subscriptions',
      icon: 'receipt',
      color: '#38BDF8',
      type: 'expense',
    });
    expect(cat.ok).toBe(true);
    if (!cat.ok) return;

    // Simulate synced state with server version 3
    await db.runAsync(
      "UPDATE categories SET sync_state = 'synced', version = 3 WHERE id = ?;",
      [cat.value.id]
    );
    await db.runAsync('DELETE FROM outbox WHERE entity_id = ?;', [cat.value.id]);

    // 1. Archive -> creates pending update outbox entry with archived_at timestamp
    const archRes = await archiveCategory(db, cat.value.id);
    expect(archRes.ok).toBe(true);
    if (!archRes.ok) return;
    expect(archRes.value.archived_at).not.toBeNull();
    expect(archRes.value.sync_state).toBe('pending');

    const outboxAfterArchive = await db.getAllAsync<OutboxRow>(
      'SELECT * FROM outbox WHERE entity_id = ?;',
      [cat.value.id]
    );
    expect(outboxAfterArchive).toHaveLength(1);
    expect(outboxAfterArchive[0].op).toBe('update');
    expect(outboxAfterArchive[0].base_version).toBe(3);
    const archivedPayload = JSON.parse(outboxAfterArchive[0].payload || '{}');
    expect(typeof archivedPayload.archived_at).toBe('string');

    // 2. Restore while archive is STILL pending -> coalescing keeps ONE outbox entry
    const restorePendingRes = await unarchiveCategory(db, cat.value.id);
    expect(restorePendingRes.ok).toBe(true);
    if (!restorePendingRes.ok) return;
    expect(restorePendingRes.value.archived_at).toBeNull();
    expect(restorePendingRes.value.sync_state).toBe('pending');

    const outboxAfterRestore = await db.getAllAsync<OutboxRow>(
      'SELECT * FROM outbox WHERE entity_id = ?;',
      [cat.value.id]
    );
    expect(outboxAfterRestore).toHaveLength(1);
    expect(outboxAfterRestore[0].mutation_id).toBe(outboxAfterArchive[0].mutation_id);
    expect(outboxAfterRestore[0].op).toBe('update');
    expect(outboxAfterRestore[0].base_version).toBe(3);
    const restoredPayload = JSON.parse(outboxAfterRestore[0].payload || '{}');
    expect(restoredPayload.archived_at).toBeNull();

    // 3. Simulate synced archived state, then restore -> queues update with archived_at: null
    await db.runAsync(
      "UPDATE categories SET archived_at = '2026-03-01T00:00:00.000Z', sync_state = 'synced', version = 4 WHERE id = ?;",
      [cat.value.id]
    );
    await db.runAsync('DELETE FROM outbox WHERE entity_id = ?;', [cat.value.id]);

    const restoreSyncedRes = await unarchiveCategory(db, cat.value.id);
    expect(restoreSyncedRes.ok).toBe(true);
    if (!restoreSyncedRes.ok) return;
    expect(restoreSyncedRes.value.archived_at).toBeNull();

    const outboxSyncedRestore = await db.getAllAsync<OutboxRow>(
      'SELECT * FROM outbox WHERE entity_id = ?;',
      [cat.value.id]
    );
    expect(outboxSyncedRestore).toHaveLength(1);
    expect(outboxSyncedRestore[0].base_version).toBe(4);
    expect(JSON.parse(outboxSyncedRestore[0].payload || '{}').archived_at).toBeNull();
  });

  // ---------------------------------------------------------------------------
  // 7. Archive with transactions and a recurring rule returns right counts & warning text
  // ---------------------------------------------------------------------------
  it('computes live transaction, recurring, and budget counts and builds archive warning text', async () => {
    const cat = await createCategory(db, {
      name: 'Utilities',
      icon: 'bolt',
      color: '#FB923C',
      type: 'expense',
    });
    expect(cat.ok).toBe(true);
    if (!cat.ok) return;

    await createTransaction(db, {
      type: 'expense',
      amount: 5000,
      category_id: cat.value.id,
      date: '2026-03-01',
    });
    await createTransaction(db, {
      type: 'expense',
      amount: 6000,
      category_id: cat.value.id,
      date: '2026-03-02',
    });

    await createRecurring(db, {
      type: 'expense',
      amount: 5000,
      category_id: cat.value.id,
      frequency: 'monthly',
      start_date: '2026-01-01',
      next_date: '2026-04-01',
      schedule_timezone: 'UTC',
      anchor_day: 1,
      is_active: true,
    });

    const txCount = await transactionCountForCategory(db, cat.value.id);
    const activeRecurringCount = await recurringCountForCategory(db, cat.value.id, {
      activeOnly: true,
    });
    const budgetCount = await budgetCountForCategory(db, cat.value.id);
    const mapCounts = await getTransactionCountsByCategory(db);

    expect(txCount).toBe(2);
    expect(activeRecurringCount).toBe(1);
    expect(budgetCount).toBe(0);
    expect(mapCounts[cat.value.id]).toBe(2);

    const warning = buildArchiveCategoryMessage({
      transactionCount: txCount,
      activeRecurringCount,
      budgetCount,
    });

    expect(warning).toContain(
      '2 transactions use this category. They keep it. You will not be able to pick it for new entries.'
    );
    expect(warning).toContain(
      '1 recurring rule uses it and will stop creating transactions until you change their category or restore this one.'
    );
    expect(warning).not.toContain('Its budget stays');

    // Adding a budget appends the budget warning line
    await createBudget(db, { category_id: cat.value.id, monthly_limit: 20000 });
    const bCount = await budgetCountForCategory(db, cat.value.id);
    expect(bCount).toBe(1);
    const warningWithBudget = buildArchiveCategoryMessage({
      transactionCount: txCount,
      activeRecurringCount,
      budgetCount: bCount,
    });
    expect(warningWithBudget).toContain('Its budget stays but cannot be used for new entries.');
  });

  // ---------------------------------------------------------------------------
  // 8. Delete allowed only when unused; blocked when tx, budget, or recurring uses it
  // ---------------------------------------------------------------------------
  it('allows softDeleteCategory only when unused and blocks when transaction, budget, or recurring uses it', async () => {
    // 8a. Unused category -> allowed
    const unused = await createCategory(db, {
      name: 'Unused',
      icon: 'star',
      color: '#FFE600',
      type: 'expense',
    });
    expect(unused.ok).toBe(true);
    if (!unused.ok) return;

    const delUnused = await softDeleteCategory(db, unused.value.id);
    expect(delUnused.ok).toBe(true);
    expect(await getCategory(db, unused.value.id)).toBeNull();

    // 8b. Blocked by transaction
    const catTx = await createCategory(db, {
      name: 'Has Tx',
      icon: 'utensils',
      color: '#FFE600',
      type: 'expense',
    });
    expect(catTx.ok).toBe(true);
    if (!catTx.ok) return;
    await createTransaction(db, {
      type: 'expense',
      amount: 1000,
      category_id: catTx.value.id,
      date: '2026-03-05',
    });
    const delTx = await softDeleteCategory(db, catTx.value.id);
    expect(delTx.ok).toBe(false);
    if (!delTx.ok) expect(delTx.error).toContain('In use');

    // 8c. Blocked by budget
    const catBudget = await createCategory(db, {
      name: 'Has Budget',
      icon: 'home',
      color: '#4ADE80',
      type: 'expense',
    });
    expect(catBudget.ok).toBe(true);
    if (!catBudget.ok) return;
    await createBudget(db, {
      category_id: catBudget.value.id,
      monthly_limit: 50000,
    });
    const delBudget = await softDeleteCategory(db, catBudget.value.id);
    expect(delBudget.ok).toBe(false);

    // 8d. Blocked by recurring rule (even if inactive!)
    const catRec = await createCategory(db, {
      name: 'Has Recurring',
      icon: 'car',
      color: '#38BDF8',
      type: 'expense',
    });
    expect(catRec.ok).toBe(true);
    if (!catRec.ok) return;
    await createRecurring(db, {
      type: 'expense',
      amount: 2500,
      category_id: catRec.value.id,
      frequency: 'monthly',
      start_date: '2026-01-01',
      next_date: '2026-04-01',
      schedule_timezone: 'UTC',
      anchor_day: 1,
      is_active: false,
    });
    const delRec = await softDeleteCategory(db, catRec.value.id);
    expect(delRec.ok).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // 9. Old transactions in archived categories (local edit allowed, new/reassigned rejected)
  // ---------------------------------------------------------------------------
  it('allows editing note or amount of an existing transaction with an archived category, but rejects selecting archived category for new or changed transaction', async () => {
    const activeCat = await createCategory(db, {
      name: 'Active Food',
      icon: 'utensils',
      color: '#FFE600',
      type: 'expense',
    });
    const toArchiveCat = await createCategory(db, {
      name: 'Legacy Transit',
      icon: 'car',
      color: '#38BDF8',
      type: 'expense',
    });
    expect(activeCat.ok && toArchiveCat.ok).toBe(true);
    if (!activeCat.ok || !toArchiveCat.ok) return;

    // Create two transactions before archiving
    const txOld = await createTransaction(db, {
      type: 'expense',
      amount: 1200,
      category_id: toArchiveCat.value.id,
      date: '2026-03-01',
      note: 'Bus pass',
    });
    const txActive = await createTransaction(db, {
      type: 'expense',
      amount: 800,
      category_id: activeCat.value.id,
      date: '2026-03-02',
      note: 'Lunch',
    });
    expect(txOld.ok && txActive.ok).toBe(true);
    if (!txOld.ok || !txActive.ok) return;

    // Archive Legacy Transit
    const archRes = await archiveCategory(db, toArchiveCat.value.id);
    expect(archRes.ok).toBe(true);

    // 9a. Editing note and amount of txOld (category_id unchanged) -> ALLOWED
    const editOldRes = await updateTransaction(db, txOld.value.id, {
      amount: 1500,
      note: 'Monthly bus pass',
    });
    expect(editOldRes.ok).toBe(true);
    if (editOldRes.ok) {
      expect(editOldRes.value.amount).toBe(1500);
      expect(editOldRes.value.note).toBe('Monthly bus pass');
      expect(editOldRes.value.category_id).toBe(toArchiveCat.value.id);
    }

    // 9b. Creating a new transaction with archived category -> REJECTED
    const createWithArchived = await createTransaction(db, {
      type: 'expense',
      amount: 500,
      category_id: toArchiveCat.value.id,
      date: '2026-03-10',
    });
    expect(createWithArchived.ok).toBe(false);

    // 9c. Reassigning txActive's category_id to archived category -> REJECTED
    const changeToArchived = await updateTransaction(db, txActive.value.id, {
      category_id: toArchiveCat.value.id,
    });
    expect(changeToArchived.ok).toBe(false);
  });

  // ---------------------------------------------------------------------------
  // 10. Seed icon coverage (reads supabase/migrations/0004_seed_categories.sql)
  // ---------------------------------------------------------------------------
  it('covers every icon name used in 0004_seed_categories.sql in picker, known list, and SVG map', () => {
    const seedPath = path.resolve(
      __dirname,
      '../../../supabase/migrations/0004_seed_categories.sql'
    );
    const sql = fs.readFileSync(seedPath, 'utf8');

    const tupleRegex =
      /md5\(p_user_id::text\s*\|\|\s*':[^']+'\)::uuid,\s*p_user_id,\s*'[^']+',\s*'([^']+)',\s*'#[0-9A-Fa-f]{6}',\s*'(?:expense|income)'/g;
    const seedIcons: string[] = [];
    let match: RegExpExecArray | null = tupleRegex.exec(sql);
    while (match !== null) {
      seedIcons.push(match[1]);
      match = tupleRegex.exec(sql);
    }

    expect(seedIcons).toHaveLength(12);

    const pickerNames = new Set(CATEGORY_PICKER_ICONS.map((i) => i.name));
    for (const iconName of seedIcons) {
      expect(isKnownCategoryIcon(iconName)).toBe(true);
      expect(KNOWN_CATEGORY_ICON_NAMES.has(iconName)).toBe(true);
      expect(pickerNames.has(iconName)).toBe(true);
      expect(getCategoryIconComponent(iconName)).not.toBeNull();
    }

    // Unknown icon falls back to null (UI renders first letter)
    expect(getCategoryIconComponent('non-existent-icon')).toBeNull();
  });

  // ---------------------------------------------------------------------------
  // 11. Partitioning & case-insensitive sorting + palette contrast
  // ---------------------------------------------------------------------------
  it('partitions categories into sorted Expense, Income, and Archived groups and verifies palette contrast', async () => {
    await createCategory(db, { name: 'zeta', icon: 'star', color: '#FFE600', type: 'expense' });
    await createCategory(db, { name: 'Alpha', icon: 'utensils', color: '#4ADE80', type: 'expense' });
    await createCategory(db, { name: 'Salary', icon: 'briefcase', color: '#38BDF8', type: 'income' });
    await createCategory(db, {
      name: 'Old',
      icon: 'receipt',
      color: '#FF6B6B',
      type: 'expense',
      archived_at: '2026-01-01T00:00:00.000Z',
    });

    const all = await listCategories(db, { includeArchived: true });
    const grouped = partitionAndSortCategories(all);

    expect(grouped.expense.map((c) => c.name)).toEqual(['Alpha', 'zeta']);
    expect(grouped.income.map((c) => c.name)).toEqual(['Salary']);
    expect(grouped.archived.map((c) => c.name)).toEqual(['Old']);

    for (const swatch of categoryPalette) {
      expect(getContrastRatio(colors.black, swatch.hex)).toBeGreaterThanOrEqual(3.0);
    }
  });
});
