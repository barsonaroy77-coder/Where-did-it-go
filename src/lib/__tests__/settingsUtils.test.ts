import { SqlJsAdapter } from '../../db/testAdapter';
import {
  buildSignOutAlertMessage,
  getAboutInfo,
  getDetailedSyncCounts,
  getRecentSyncErrors,
  getSyncPausedDescription,
  getUnsyncedChangeCount,
} from '../settingsUtils';

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: {
    expoConfig: {
      name: 'Where Did It Go?',
      version: '1.0.0',
    },
  },
}));

describe('settingsUtils', () => {
  describe('buildSignOutAlertMessage', () => {
    it('returns standard prompt when 0 unsynced changes', () => {
      expect(buildSignOutAlertMessage(0)).toBe('Sign out of Where Did It Go?');
    });

    it('returns unsynced warning with count when N unsynced changes exist', () => {
      expect(buildSignOutAlertMessage(1)).toBe(
        "1 change hasn't synced yet. They stay on this phone and sync after you sign in again with the same account."
      );
      expect(buildSignOutAlertMessage(5)).toBe(
        "5 changes haven't synced yet. They stay on this phone and sync after you sign in again with the same account."
      );
    });
  });

  describe('getSyncPausedDescription', () => {
    it('returns plain words for offline and session_expired, and null when active', () => {
      expect(getSyncPausedDescription('offline')).toContain('offline');
      expect(getSyncPausedDescription('session_expired')).toContain('session expired');
      expect(getSyncPausedDescription(null)).toBeNull();
    });
  });

  describe('getDetailedSyncCounts & getRecentSyncErrors (sql.js)', () => {
    let db: SqlJsAdapter;

    beforeEach(async () => {
      db = await SqlJsAdapter.createWithMigrations();
    });

    it('counts pending, in_flight, blocked, failed, and unresolved conflicts accurately', async () => {
      const insertOutbox = async (id: string, status: string) => {
        await db.runAsync(
          `INSERT INTO outbox (mutation_id, table_name, entity_id, op, status, created_at)
           VALUES (?, 'transactions', ?, 'create', ?, '2026-12-06T00:00:00Z');`,
          [id, id, status]
        );
      };

      await insertOutbox('m1', 'pending');
      await insertOutbox('m2', 'pending');
      await insertOutbox('m3', 'in_flight');
      await insertOutbox('m4', 'blocked');
      await insertOutbox('m5', 'failed');
      await insertOutbox('m6', 'failed');

      await db.runAsync(
        `INSERT INTO conflicts (mutation_id, table_name, entity_id, local_payload, server_row, created_at, resolved_at)
         VALUES ('c1', 'transactions', 'e1', '{}', '{}', '2026-12-06T00:00:00Z', NULL),
                ('c2', 'transactions', 'e2', '{}', '{}', '2026-12-06T00:00:00Z', '2026-12-06T01:00:00Z');`
      );

      const counts = await getDetailedSyncCounts(db);
      expect(counts).toEqual({
        pending: 2,
        inFlight: 1,
        blocked: 1,
        failed: 2,
        unresolvedConflicts: 1,
      });
      expect(getUnsyncedChangeCount(counts)).toBe(6);
    });

    it('returns last 10 sync errors with only id, code, and message', async () => {
      for (let i = 1; i <= 12; i++) {
        await db.runAsync(
          `INSERT INTO sync_errors (mutation_id, table_name, entity_id, code, message, created_at)
           VALUES (?, 'transactions', 'secret-id', ?, ?, '2026-12-06T00:00:00Z');`,
          [`mut-${i}`, `ERR_${i}`, `Error message ${i}`]
        );
      }

      const errors = await getRecentSyncErrors(db, 10);
      expect(errors).toHaveLength(10);
      expect(errors[0].code).toBe('ERR_12');
      expect(errors[9].code).toBe('ERR_3');
      expect(Object.keys(errors[0]).sort()).toEqual(['code', 'id', 'message']);
    });
  });

  describe('getAboutInfo', () => {
    it('reads app name and version', () => {
      const info = getAboutInfo();
      expect(info.name).toBe('Where Did It Go?');
      expect(info.version).toBe('1.0.0');
    });
  });
});
