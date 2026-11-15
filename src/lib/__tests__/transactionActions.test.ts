import { SqlJsAdapter } from '@/db/testAdapter';
import { createCategory } from '@/db/repositories/categories';
import { createTransaction, getTransaction } from '@/db/repositories/transactions';
import { deleteWithUndo } from '../transactionActions';
import { ToastOptions } from '@/components/Toast';

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => crypto.randomUUID()),
}));

describe('transactionActions - deleteWithUndo', () => {
  let db: SqlJsAdapter;
  const userId = 'user-test-actions';
  let categoryId: string;

  beforeEach(async () => {
    db = await SqlJsAdapter.createWithMigrations();
    // Seed profile
    await db.runAsync(
      `INSERT INTO profiles (id, currency, currency_decimals, version, change_seq, created_at, updated_at)
       VALUES (?, 'USD', 2, 1, 0, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z');`,
      [userId]
    );

    const catRes = await createCategory(db, {
      userId,
      name: 'Groceries',
      icon: 'cart',
      color: '#FFE600',
      type: 'expense',
    });
    expect(catRes.ok).toBe(true);
    categoryId = catRes.ok ? catRes.value.id : '';
  });

  it('undo inside the window restores transaction and removes pending delete entry', async () => {
    const txRes = await createTransaction(db, {
      type: 'expense',
      amount: 450,
      category_id: categoryId,
      date: '2026-11-08',
      note: 'Milk and bread',
    });
    expect(txRes.ok).toBe(true);
    const txId = txRes.ok ? txRes.value.id : '';

    // Mark transaction as synced to simulate existing transaction
    await db.runAsync("UPDATE transactions SET sync_state = 'synced', version = 2 WHERE id = ?;", [txId]);
    await db.runAsync('DELETE FROM outbox WHERE entity_id = ?;', [txId]);

    const toastCalls: ToastOptions[] = [];
    const mockToast = {
      showToast: jest.fn((opts: ToastOptions | string) => {
        if (typeof opts !== 'string') {
          toastCalls.push(opts);
        }
      }),
    };

    const success = await deleteWithUndo(db, txId, mockToast);
    expect(success).toBe(true);

    // Verify transaction is hidden locally (deleted_at is set)
    const afterDelete = await getTransaction(db, txId);
    expect(afterDelete).toBeNull();

    // Verify outbox has a pending delete entry
    const outboxAfterDelete = await db.getAllAsync(
      "SELECT * FROM outbox WHERE entity_id = ? AND op = 'delete';",
      [txId]
    );
    expect(outboxAfterDelete).toHaveLength(1);

    // Verify Toast parameters (5000ms, "Deleted", action "Undo")
    expect(mockToast.showToast).toHaveBeenCalledTimes(1);
    const toast = toastCalls[0];
    expect(toast.message).toBe('Deleted');
    expect(toast.duration).toBe(5000);
    expect(toast.action).toBeDefined();
    expect(toast.action?.label).toBe('Undo');

    // Trigger Undo inside the window
    await toast.action?.onPress();

    // Verify transaction is restored and visible
    const afterRestore = await getTransaction(db, txId);
    expect(afterRestore).not.toBeNull();
    expect(afterRestore?.id).toBe(txId);
    expect(afterRestore?.deleted_at).toBeNull();

    // Verify pending delete entry in outbox is gone
    const outboxAfterRestore = await db.getAllAsync(
      'SELECT * FROM outbox WHERE entity_id = ?;',
      [txId]
    );
    expect(outboxAfterRestore).toHaveLength(0);
  });

  it('calls onUndo callback when undo successfully restores transaction', async () => {
    const txRes = await createTransaction(db, {
      type: 'expense',
      amount: 800,
      category_id: categoryId,
      date: '2026-11-08',
    });
    const txId = txRes.ok ? txRes.value.id : '';

    // Mark transaction as synced to simulate existing transaction
    await db.runAsync("UPDATE transactions SET sync_state = 'synced', version = 2 WHERE id = ?;", [txId]);
    await db.runAsync('DELETE FROM outbox WHERE entity_id = ?;', [txId]);

    const toastCalls: ToastOptions[] = [];
    const mockToast = {
      showToast: jest.fn((opts: ToastOptions | string) => {
        if (typeof opts !== 'string') {
          toastCalls.push(opts);
        }
      }),
    };

    const onUndoMock = jest.fn();
    const success = await deleteWithUndo(db, txId, mockToast, onUndoMock);
    expect(success).toBe(true);

    const toast = toastCalls[0];
    expect(toast.action).toBeDefined();

    await toast.action?.onPress();

    expect(onUndoMock).toHaveBeenCalledTimes(1);
    const restored = await getTransaction(db, txId);
    expect(restored?.id).toBe(txId);
  });

  it('shows "Too late to undo" and does not restore when outbox delete is in-flight', async () => {
    const txRes = await createTransaction(db, {
      type: 'expense',
      amount: 1200,
      category_id: categoryId,
      date: '2026-11-08',
    });
    const txId = txRes.ok ? txRes.value.id : '';

    // Mark as synced first so soft delete creates a pending delete mutation
    await db.runAsync("UPDATE transactions SET sync_state = 'synced', version = 2 WHERE id = ?;", [txId]);
    await db.runAsync('DELETE FROM outbox WHERE entity_id = ?;', [txId]);

    const toastCalls: ToastOptions[] = [];
    const mockToast = {
      showToast: jest.fn((opts: ToastOptions | string) => {
        if (typeof opts !== 'string') {
          toastCalls.push(opts);
        }
      }),
    };

    await deleteWithUndo(db, txId, mockToast);

    // Simulate sync in progress (status changed to 'in_flight')
    await db.runAsync(
      "UPDATE outbox SET status = 'in_flight' WHERE entity_id = ? AND op = 'delete';",
      [txId]
    );

    // User taps Undo
    const undoAction = toastCalls[0].action;
    await undoAction?.onPress();

    // Verify error toast announces "Too late to undo"
    expect(mockToast.showToast).toHaveBeenCalledTimes(2);
    expect(toastCalls[1].message).toBe('Too late to undo');
    expect(toastCalls[1].variant).toBe('error');

    // Verify transaction was NOT restored
    const afterFailedRestore = await getTransaction(db, txId);
    expect(afterFailedRestore).toBeNull();
  });

  it('shows "Too late to undo" and does not restore when delete mutation was already sent to server', async () => {
    const txRes = await createTransaction(db, {
      type: 'expense',
      amount: 1500,
      category_id: categoryId,
      date: '2026-11-08',
    });
    const txId = txRes.ok ? txRes.value.id : '';

    // Mark as synced first so soft delete creates a pending delete mutation
    await db.runAsync("UPDATE transactions SET sync_state = 'synced', version = 2 WHERE id = ?;", [txId]);
    await db.runAsync('DELETE FROM outbox WHERE entity_id = ?;', [txId]);

    const toastCalls: ToastOptions[] = [];
    const mockToast = {
      showToast: jest.fn((opts: ToastOptions | string) => {
        if (typeof opts !== 'string') {
          toastCalls.push(opts);
        }
      }),
    };

    await deleteWithUndo(db, txId, mockToast);

    // Simulate entry already sent to server and pruned from local outbox
    await db.runAsync('DELETE FROM outbox WHERE entity_id = ?;', [txId]);

    // Tap Undo
    const undoAction = toastCalls[0].action;
    await undoAction?.onPress();

    // Verify error toast
    expect(mockToast.showToast).toHaveBeenCalledTimes(2);
    expect(toastCalls[1].message).toBe('Too late to undo');
    expect(toastCalls[1].variant).toBe('error');

    // Verify transaction remains deleted
    const afterFailedRestore = await getTransaction(db, txId);
    expect(afterFailedRestore).toBeNull();
  });

  it('returns false and shows error toast if deletion fails', async () => {
    const mockToast = {
      showToast: jest.fn(),
    };

    const success = await deleteWithUndo(db, 'non-existent-id', mockToast);
    expect(success).toBe(false);
    expect(mockToast.showToast).toHaveBeenCalledWith(
      expect.objectContaining({
        variant: 'error',
      })
    );
  });
});
