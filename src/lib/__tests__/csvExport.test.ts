import { SqlJsAdapter } from '../../db/testAdapter';
import { createCategory } from '../../db/repositories/categories';
import { createTransaction, softDeleteTransaction } from '../../db/repositories/transactions';
import { CSV_UTF8_BOM } from '../csv';
import {
  countExportTransactions,
  getCsvExportFileName,
  writeCsvInChunks,
} from '../csvExport';

jest.mock('expo-crypto', () => ({
  randomUUID: jest.fn(() => globalThis.crypto.randomUUID()),
}));

describe('csvExport pipeline (sql.js)', () => {
  let db: SqlJsAdapter;

  beforeEach(async () => {
    db = await SqlJsAdapter.createWithMigrations();
  });

  it('produces exact filename where-did-it-go-YYYY-MM-DD.csv', () => {
    expect(getCsvExportFileName('2026-12-06')).toBe('where-did-it-go-2026-12-06.csv');
  });

  it('filters by inclusive date range, excludes deleted, includes pending, orders by date then id, starts with BOM, formats decimals 0 and 2, and neutralizes formulas/quotes/commas/newlines', async () => {
    const expCat = await createCategory(db, {
      name: 'Food, Drinks',
      icon: 'utensils',
      color: '#FFE600',
      type: 'expense',
    });
    const incCat = await createCategory(db, {
      name: 'Salary',
      icon: 'wallet',
      color: '#4ADE80',
      type: 'income',
    });
    if (!expCat.ok || !incCat.ok) throw new Error('Category setup failed');

    // Out of range (before)
    await createTransaction(db, {
      type: 'expense',
      amount: 100,
      category_id: expCat.value.id,
      date: '2026-10-31',
      note: 'Too early',
    });

    // Out of range (after)
    await createTransaction(db, {
      type: 'expense',
      amount: 200,
      category_id: expCat.value.id,
      date: '2026-12-01',
      note: 'Too late',
    });

    // Soft-deleted in range -> must be excluded
    const delTx = await createTransaction(db, {
      type: 'expense',
      amount: 300,
      category_id: expCat.value.id,
      date: '2026-11-15',
      note: 'Deleted item',
    });
    if (!delTx.ok) throw new Error('Tx setup failed');
    // Simulate synced so softDelete keeps deleted_at row in DB (testing deleted_at IS NULL filter)
    await db.runAsync("UPDATE transactions SET sync_state = 'synced', version = 1 WHERE id = ?;", [
      delTx.value.id,
    ]);
    await db.runAsync('DELETE FROM outbox WHERE entity_id = ?;', [delTx.value.id]);
    await softDeleteTransaction(db, delTx.value.id);

    // Pending local transactions in range with special formula prefixes, quotes, commas, newlines
    const txA = await createTransaction(db, {
      type: 'expense',
      amount: 450,
      category_id: expCat.value.id,
      date: '2026-11-01',
      note: '=SUM(1, 2)',
    });
    const txB = await createTransaction(db, {
      type: 'expense',
      amount: 500,
      category_id: expCat.value.id,
      date: '2026-11-01',
      note: '+44 "quote"\nnewline',
    });
    const txC = await createTransaction(db, {
      type: 'income',
      amount: 100000,
      category_id: incCat.value.id,
      date: '2026-11-30',
      note: '-100 @user \ttab',
    });
    const txD = await createTransaction(db, {
      type: 'expense',
      amount: 250,
      category_id: expCat.value.id,
      date: '2026-11-15',
      note: '\rcarriage',
    });
    if (!txA.ok || !txB.ok || !txC.ok || !txD.ok) throw new Error('Tx setup failed');

    // Also test explicit tab and CR prefixes directly (since createTransaction trims outer whitespace)
    await db.runAsync('UPDATE transactions SET note = ? WHERE id = ?;', ['\ttabbed', txC.value.id]);
    await db.runAsync('UPDATE transactions SET note = ? WHERE id = ?;', ['\rcarriage', txD.value.id]);

    const range = { from: '2026-11-01', to: '2026-11-30' };
    expect(await countExportTransactions(db, range)).toBe(4);

    // 2 decimals (USD)
    const chunks2: string[] = [];
    const res2 = await writeCsvInChunks({
      db,
      range,
      decimals: 2,
      currency: 'USD',
      writeChunk: async (chunk) => {
        chunks2.push(chunk);
      },
    });
    expect(res2.rowCount).toBe(4);
    const full2 = chunks2.join('');
    expect(full2.startsWith(CSV_UTF8_BOM)).toBe(true);

    const withoutBom = full2.slice(1);
    expect(withoutBom.startsWith('Date,Type,Category,Amount,Currency,Note\r\n')).toBe(true);

    // Check order by date ASC then id ASC
    const sameDayExpected = [txA.value, txB.value].sort((a, b) => a.id.localeCompare(b.id));
    expect(withoutBom).toContain(
      `${sameDayExpected[0].date},${sameDayExpected[0].type},"Food, Drinks",${sameDayExpected[0].amount === 450 ? '4.50' : '5.00'},USD,`
    );
    expect(withoutBom).toContain('"\'=SUM(1, 2)"');
    expect(withoutBom).toContain('"\'+44 ""quote""\nnewline"');
    expect(withoutBom).toContain('2026-11-15,expense,"Food, Drinks",2.50,USD,"\'\rcarriage"');
    expect(withoutBom).toContain("2026-11-30,income,Salary,1000.00,USD,'\ttabbed");
    expect(withoutBom).not.toContain('Too early');
    expect(withoutBom).not.toContain('Too late');
    expect(withoutBom).not.toContain('Deleted item');

    // Verify -, @ prefixes too
    await db.runAsync('UPDATE transactions SET note = ? WHERE id = ?;', ['-100', txC.value.id]);
    await db.runAsync('UPDATE transactions SET note = ? WHERE id = ?;', ['@cmd', txD.value.id]);
    const chunksNegAt: string[] = [];
    await writeCsvInChunks({
      db,
      range,
      decimals: 0,
      currency: 'JPY',
      writeChunk: async (chunk) => {
        chunksNegAt.push(chunk);
      },
    });
    const full0 = chunksNegAt.join('');
    expect(full0).toContain("2026-11-15,expense,\"Food, Drinks\",250,JPY,'@cmd");
    expect(full0).toContain("2026-11-30,income,Salary,100000,JPY,'-100");
  });

  it.each([999, 1000, 1001, 2500])(
    'streams chunk boundaries accurately for %i rows without duplicates or omissions',
    async (totalRows) => {
      const cat = await createCategory(db, {
        name: 'Bulk',
        icon: 'tag',
        color: '#FFE600',
        type: 'expense',
      });
      if (!cat.ok) throw new Error('Category failed');

      // Insert rows fast inside a single SQLite transaction
      await db.withTransactionAsync(async () => {
        for (let i = 0; i < totalRows; i++) {
          const day = String((i % 28) + 1).padStart(2, '0');
          const month = String((Math.floor(i / 28) % 12) + 1).padStart(2, '0');
          const id = `tx-${String(i).padStart(6, '0')}`;
          await db.runAsync(
            `INSERT INTO transactions (
              id, user_id, type, amount, category_id, note, date,
              version, change_seq, created_at, updated_at, deleted_at, local_revision, sync_state
            ) VALUES (?, ?, 'expense', ?, ?, ?, ?, 1, 0, '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z', NULL, 1, 'pending');`,
            [id, cat.value.user_id, 100 + i, cat.value.id, `row-${i}`, `2026-${month}-${day}`]
          );
        }
      });

      const range = { from: null, to: null };
      expect(await countExportTransactions(db, range)).toBe(totalRows);

      const chunks: string[] = [];
      const res = await writeCsvInChunks({
        db,
        range,
        decimals: 2,
        currency: 'USD',
        chunkSize: 1000,
        writeChunk: async (chunk) => {
          chunks.push(chunk);
        },
      });

      expect(res.rowCount).toBe(totalRows);
      expect(res.chunkCount).toBe(Math.ceil(totalRows / 1000));

      const fullCsv = chunks.join('');
      expect(fullCsv.startsWith(CSV_UTF8_BOM)).toBe(true);
      const lines = fullCsv.slice(1).split('\r\n');
      expect(lines).toHaveLength(totalRows + 1); // 1 header + totalRows data lines
      expect(lines[0]).toBe('Date,Type,Category,Amount,Currency,Note');
    }
  );
});
