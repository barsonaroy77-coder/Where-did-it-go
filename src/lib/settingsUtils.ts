/**
 * Pure helpers and SQLite read queries for Settings, Sync Details, Sign Out, and About.
 */

import Constants from 'expo-constants';
import appConfig from '../../app.json';
import { DbLike } from '../db/types';
import { SyncPausedReason } from '../sync/state';

export interface DetailedSyncCounts {
  pending: number;
  inFlight: number;
  blocked: number;
  failed: number;
  unresolvedConflicts: number;
}

export interface SyncErrorSummaryItem {
  id: number;
  code: string;
  message: string;
}

export interface AboutAppInfo {
  name: string;
  version: string;
}

/**
 * Queries local SQLite for all outbox status counts (pending, in_flight, blocked, failed)
 * and unresolved conflicts count.
 */
export async function getDetailedSyncCounts(db: DbLike): Promise<DetailedSyncCounts> {
  try {
    const [outboxRows, conflictRow] = await Promise.all([
      db.getAllAsync<{ status: string; count: number }>(
        'SELECT status, COUNT(*) AS count FROM outbox GROUP BY status;'
      ),
      db.getFirstAsync<{ count: number }>(
        'SELECT COUNT(*) AS count FROM conflicts WHERE resolved_at IS NULL;'
      ),
    ]);

    let pending = 0;
    let inFlight = 0;
    let blocked = 0;
    let failed = 0;

    for (const r of outboxRows) {
      if (r.status === 'pending') pending = r.count;
      if (r.status === 'in_flight') inFlight = r.count;
      if (r.status === 'blocked') blocked = r.count;
      if (r.status === 'failed') failed = r.count;
    }

    return {
      pending,
      inFlight,
      blocked,
      failed,
      unresolvedConflicts: conflictRow?.count ?? 0,
    };
  } catch {
    return {
      pending: 0,
      inFlight: 0,
      blocked: 0,
      failed: 0,
      unresolvedConflicts: 0,
    };
  }
}

/**
 * Returns total unsynced outbox items (pending + in_flight + blocked + failed).
 */
export function getUnsyncedChangeCount(counts: DetailedSyncCounts): number {
  return (
    (counts.pending ?? 0) +
    (counts.inFlight ?? 0) +
    (counts.blocked ?? 0) +
    (counts.failed ?? 0)
  );
}

/**
 * Formats the confirmation Alert message for Sign Out.
 */
export function buildSignOutAlertMessage(unsyncedCount: number): string {
  if (unsyncedCount <= 0) {
    return 'Sign out of Where Did It Go?';
  }
  const noun = unsyncedCount === 1 ? "change hasn't" : "changes haven't";
  return `${unsyncedCount} ${noun} synced yet. They stay on this phone and sync after you sign in again with the same account.`;
}

/**
 * Returns a plain-words explanation when sync is paused, or null if active.
 */
export function getSyncPausedDescription(reason: SyncPausedReason): string | null {
  if (reason === 'offline') {
    return "Sync is paused because you're offline. Changes stay saved on this phone and sync when you reconnect.";
  }
  if (reason === 'session_expired') {
    return 'Sync is paused because your session expired. Sign in again to resume syncing.';
  }
  return null;
}

/**
 * Returns up to `limit` (default 10) recent sync errors with ONLY id, code, and short message.
 * Never returns row data, amounts, notes, or entity IDs.
 */
export async function getRecentSyncErrors(
  db: DbLike,
  limit: number = 10
): Promise<SyncErrorSummaryItem[]> {
  try {
    return await db.getAllAsync<SyncErrorSummaryItem>(
      'SELECT id, code, message FROM sync_errors ORDER BY id DESC LIMIT ?;',
      [limit]
    );
  } catch {
    return [];
  }
}

/**
 * Reads app name and version from expo-constants with fallback to app.json.
 */
export function getAboutInfo(): AboutAppInfo {
  const name = Constants.expoConfig?.name || appConfig.expo.name || 'Where Did It Go?';
  const version = Constants.expoConfig?.version || appConfig.expo.version || '1.0.0';
  return { name, version };
}
