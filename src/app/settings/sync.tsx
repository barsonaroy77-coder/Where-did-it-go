import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Href, Stack, router } from 'expo-router';
import { Button, ScreenHeader, getSyncStatus, useToast } from '@/components';
import { useDatabase } from '@/db';
import { useLiveQuery } from '@/db/live';
import { DbLike } from '@/db/types';
import { useAuth } from '@/hooks/useAuth';
import { useLayoutMode } from '@/lib/fontScale';
import {
  DetailedSyncCounts,
  SyncErrorSummaryItem,
  getDetailedSyncCounts,
  getRecentSyncErrors,
  getSyncPausedDescription,
} from '@/lib/settingsUtils';
import { SyncSummary, runSync } from '@/sync/engine';
import {
  borderWidths,
  colors,
  fonts,
  fontSizes,
  lineHeights,
  radii,
  shadowOffsets,
  spacing,
} from '@/theme';

interface SyncDetailsData {
  counts: DetailedSyncCounts;
  errors: SyncErrorSummaryItem[];
}

export default function SyncDetailsRoute() {
  const { db, isReady } = useDatabase();
  const { user, syncPaused } = useAuth();
  const { showToast } = useToast();
  const layoutMode = useLayoutMode();

  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);
  const [lastSyncSummary, setLastSyncSummary] = useState<SyncSummary | null>(null);

  const queryFn = useCallback(async (database: DbLike): Promise<SyncDetailsData> => {
    const [counts, errors] = await Promise.all([
      getDetailedSyncCounts(database),
      getRecentSyncErrors(database, 10),
    ]);
    return { counts, errors };
  }, []);

  const { data, loading, error, refresh } = useLiveQuery<SyncDetailsData>(
    ['outbox', 'conflicts', 'sync_errors'],
    queryFn
  );

  const counts: DetailedSyncCounts = data?.counts ?? {
    pending: 0,
    inFlight: 0,
    blocked: 0,
    failed: 0,
    unresolvedConflicts: 0,
  };

  const overallStatus = getSyncStatus(counts, syncPaused);
  const pausedDescription = getSyncPausedDescription(syncPaused);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings' as Href);
    }
  };

  const handleSyncNow = async () => {
    if (!db || !user?.id || isSyncing) return;
    setIsSyncing(true);
    try {
      const summary = await runSync(db, user.id);
      setLastSyncTime(new Date().toLocaleTimeString());
      setLastSyncSummary(summary);
      await refresh();

      if (summary.stoppedBecause === 'paused') {
        showToast({ message: 'Sync is paused', variant: 'error' });
      } else if (summary.stoppedBecause === 'network_error') {
        showToast({ message: 'Offline. Changes will sync when online.', variant: 'error' });
      } else if (summary.stoppedBecause === 'auth_error') {
        showToast({ message: 'Session expired. Sign in again.', variant: 'error' });
      } else if (summary.stoppedBecause) {
        showToast({ message: 'Sync could not finish', variant: 'error' });
      } else {
        showToast({ message: 'Sync complete', variant: 'success' });
      }
    } catch {
      showToast({ message: 'Sync failed', variant: 'error' });
    } finally {
      setIsSyncing(false);
    }
  };

  const countRows: { label: string; value: number; highlight?: boolean }[] = [
    { label: 'Pending', value: counts.pending },
    { label: 'In progress', value: counts.inFlight },
    { label: 'Blocked', value: counts.blocked, highlight: counts.blocked > 0 },
    { label: 'Failed', value: counts.failed, highlight: counts.failed > 0 },
    {
      label: 'Unresolved conflicts',
      value: counts.unresolvedConflicts,
      highlight: counts.unresolvedConflicts > 0,
    },
  ];

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          title: 'Sync details',
        }}
      />
      <View style={styles.screen}>
        <ScreenHeader title="Sync" onBack={handleBack} />

        {(loading || !isReady) && !data ? (
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            <View style={styles.skeletonCard} />
            <View style={styles.skeletonCard} />
          </ScrollView>
        ) : error && !data ? (
          <View style={styles.centerState}>
            <View style={styles.cardWrapper}>
              <View pointerEvents="none" style={styles.cardShadow} />
              <View style={styles.cardFace}>
                <Text style={styles.sectionTitle}>Unable to load sync details</Text>
                <Text style={styles.bodyText}>{error.message}</Text>
                <Button
                  variant="primary"
                  size="md"
                  title="Retry"
                  onPress={() => void refresh()}
                />
              </View>
            </View>
          </View>
        ) : (
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            {/* Overall Status */}
            <View style={styles.cardWrapper}>
              <View pointerEvents="none" style={styles.cardShadow} />
              <View style={styles.cardFace}>
                <View
                  style={[
                    styles.statusRow,
                    layoutMode === 'xlarge' && styles.statusRowStacked,
                  ]}
                >
                  <Text style={styles.sectionTitle}>Status</Text>
                  <Text style={styles.statusValue}>{overallStatus}</Text>
                </View>

                {pausedDescription ? (
                  <Text style={styles.pausedBanner}>{pausedDescription}</Text>
                ) : null}

                <View style={styles.lastSyncBlock}>
                  <Text style={styles.subLabel}>Last sync</Text>
                  {lastSyncTime && lastSyncSummary ? (
                    <Text style={styles.bodyText}>
                      {lastSyncTime} — {lastSyncSummary.pushed} pushed,{' '}
                      {lastSyncSummary.pulled} pulled, {lastSyncSummary.blocked} blocked,{' '}
                      {lastSyncSummary.failed} failed
                    </Text>
                  ) : (
                    <Text style={styles.bodyText}>Not synced yet</Text>
                  )}
                </View>
              </View>
            </View>

            {/* Sync Now Button */}
            <Button
              variant="primary"
              size="lg"
              fullWidth
              title={isSyncing ? 'Syncing...' : 'Sync now'}
              loading={isSyncing}
              disabled={isSyncing || !user?.id}
              accessibilityLabel={isSyncing ? 'Syncing' : 'Sync now'}
              onPress={() => void handleSyncNow()}
            />

            {/* Counts */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel} accessibilityRole="header">
                QUEUE COUNTS
              </Text>
              <View style={styles.cardWrapper}>
                <View pointerEvents="none" style={styles.cardShadow} />
                <View style={styles.listCardFace}>
                  {countRows.map((item, idx) => {
                    const isLast = idx === countRows.length - 1;
                    return (
                      <View
                        key={item.label}
                        style={[
                          styles.countRow,
                          layoutMode === 'xlarge' && styles.countRowStacked,
                          !isLast && styles.rowDivider,
                        ]}
                      >
                        <Text style={styles.countLabel}>{item.label}</Text>
                        <Text
                          style={[
                            styles.countValue,
                            item.highlight && styles.countValueAlert,
                          ]}
                        >
                          {item.value}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </View>
            </View>

            {/* Conflict Note */}
            <Text style={styles.greyNote}>
              Conflict resolution is coming in a later update.
            </Text>

            {/* Last 10 Sync Errors */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel} accessibilityRole="header">
                RECENT SYNC ERRORS
              </Text>
              <View style={styles.cardWrapper}>
                <View pointerEvents="none" style={styles.cardShadow} />
                <View style={styles.listCardFace}>
                  {!data || data.errors.length === 0 ? (
                    <View style={styles.emptyErrorRow}>
                      <Text style={styles.bodyText}>No recent sync errors.</Text>
                    </View>
                  ) : (
                    data.errors.map((errItem, idx) => {
                      const isLast = idx === data.errors.length - 1;
                      return (
                        <View
                          key={errItem.id}
                          style={[styles.errorRow, !isLast && styles.rowDivider]}
                        >
                          <Text style={styles.errorCode}>{errItem.code}</Text>
                          <Text style={styles.errorMsg}>{errItem.message}</Text>
                        </View>
                      );
                    })
                  )}
                </View>
              </View>
            </View>
          </ScrollView>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  centerState: {
    flex: 1,
    padding: spacing.md,
    justifyContent: 'center',
  },
  section: {
    gap: spacing.xs,
  },
  sectionLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    letterSpacing: 0.8,
  },
  cardWrapper: {
    position: 'relative',
    marginRight: shadowOffsets.default.width,
    marginBottom: shadowOffsets.default.height,
  },
  cardShadow: {
    position: 'absolute',
    top: shadowOffsets.default.height,
    left: shadowOffsets.default.width,
    width: '100%',
    height: '100%',
    backgroundColor: colors.border,
    borderRadius: radii.md,
  },
  cardFace: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  listCardFace: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    overflow: 'hidden',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  statusRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.lg,
    lineHeight: lineHeights.lg,
    color: colors.text,
    flexShrink: 1,
  },
  statusValue: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  pausedBanner: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.negative,
    flexShrink: 1,
  },
  lastSyncBlock: {
    gap: 2,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: '#EAEAEA',
  },
  subLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
  },
  bodyText: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  countRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#EAEAEA',
  },
  countLabel: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  countValue: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
  },
  countValueAlert: {
    color: colors.negative,
  },
  greyNote: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textMuted,
    flexShrink: 1,
  },
  emptyErrorRow: {
    minHeight: 52,
    padding: spacing.md,
    justifyContent: 'center',
  },
  errorRow: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    gap: 2,
  },
  errorCode: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.negative,
    flexShrink: 1,
  },
  errorMsg: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.text,
    flexShrink: 1,
  },
  skeletonCard: {
    minHeight: 110,
    backgroundColor: '#E5E0D5',
    borderRadius: radii.md,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
  },
});
