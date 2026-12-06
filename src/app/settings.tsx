import React, { useCallback, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Href, Stack, router } from 'expo-router';
import {
  CurrencyInfoSheet,
  ScreenHeader,
  SettingsRow,
  getSyncStatus,
  useToast,
} from '@/components';
import { useDatabase } from '@/db';
import { useLiveQuery } from '@/db/live';
import { DbLike } from '@/db/types';
import { listBudgets } from '@/db/repositories/budgets';
import { getProfile } from '@/db/repositories/profile';
import { countActiveRecurring } from '@/db/repositories/recurring';
import { useAuth } from '@/hooks/useAuth';
import {
  DetailedSyncCounts,
  buildSignOutAlertMessage,
  getDetailedSyncCounts,
  getUnsyncedChangeCount,
} from '@/lib/settingsUtils';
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

interface SettingsHomeData {
  activeBudgetsCount: number;
  activeRecurringCount: number;
  currencyCode: string;
  currencyDecimals: number;
  syncCounts: DetailedSyncCounts;
}

export default function SettingsRoute() {
  const { db } = useDatabase();
  const { user, profile: authProfile, syncPaused, signOut } = useAuth();
  const { showToast } = useToast();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [showCurrencySheet, setShowCurrencySheet] = useState(false);

  const settingsQuery = useCallback(
    async (database: DbLike): Promise<SettingsHomeData> => {
      const [budgets, activeRecurringCount, localProfile, syncCounts] = await Promise.all([
        listBudgets(database),
        countActiveRecurring(database),
        getProfile(database),
        getDetailedSyncCounts(database),
      ]);

      return {
        activeBudgetsCount: budgets.length,
        activeRecurringCount,
        currencyCode: localProfile?.currency || authProfile?.currency || 'USD',
        currencyDecimals:
          localProfile?.currency_decimals ?? authProfile?.currency_decimals ?? 2,
        syncCounts,
      };
    },
    [authProfile]
  );

  const { data } = useLiveQuery<SettingsHomeData>(
    ['budgets', 'recurring', 'profiles', 'outbox', 'conflicts'],
    settingsQuery
  );

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const performSignOut = async () => {
    setIsSigningOut(true);
    try {
      await signOut();
      showToast({ message: 'Signed out successfully', variant: 'default' });
    } catch {
      showToast({ message: 'Error signing out', variant: 'error' });
    } finally {
      setIsSigningOut(false);
    }
  };

  const handleSignOutPress = async () => {
    if (isSigningOut) return;

    let counts: DetailedSyncCounts = data?.syncCounts ?? {
      pending: 0,
      inFlight: 0,
      blocked: 0,
      failed: 0,
      unresolvedConflicts: 0,
    };

    if (db) {
      counts = await getDetailedSyncCounts(db);
    }

    const unsyncedCount = getUnsyncedChangeCount(counts);
    const message = buildSignOutAlertMessage(unsyncedCount);

    Alert.alert('Sign out', message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign out',
        style: 'destructive',
        onPress: () => {
          void performSignOut();
        },
      },
    ]);
  };

  const currencyCode = data?.currencyCode ?? authProfile?.currency ?? 'USD';
  const currencyDecimals =
    data?.currencyDecimals ?? authProfile?.currency_decimals ?? 2;

  const syncStatusText = getSyncStatus(
    data?.syncCounts ?? {
      pending: 0,
      inFlight: 0,
      blocked: 0,
      failed: 0,
      unresolvedConflicts: 0,
    },
    syncPaused
  );

  const accountSubtitle = user?.email ? user.email : 'Signed in with Google';

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          title: 'Settings',
        }}
      />
      <View style={styles.screen}>
        <ScreenHeader title="Settings" onBack={handleBack} />

        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          <Text style={styles.accountLine} accessibilityRole="text">
            {accountSubtitle}
          </Text>

          {/* Group 1: Categories, Budgets, Recurring rules */}
          <View style={styles.groupWrapper}>
            <View pointerEvents="none" style={styles.groupShadow} />
            <View style={styles.groupCard}>
              <SettingsRow
                label="Categories"
                onPress={() => router.push('/settings/categories' as Href)}
                accessibilityHint="Manage expense and income categories"
              />
              <SettingsRow
                label="Budgets"
                value={
                  data !== null ? String(data.activeBudgetsCount) : undefined
                }
                onPress={() => router.push('/settings/budgets' as Href)}
                accessibilityHint="Manage monthly category budgets"
              />
              <SettingsRow
                label="Recurring rules"
                value={
                  data !== null ? String(data.activeRecurringCount) : undefined
                }
                isLast
                onPress={() => router.push('/settings/recurring' as Href)}
                accessibilityHint="Manage repeating income and expense rules"
              />
            </View>
          </View>

          {/* Group 2: Currency, Export CSV, Sync, About */}
          <View style={styles.groupWrapper}>
            <View pointerEvents="none" style={styles.groupShadow} />
            <View style={styles.groupCard}>
              <SettingsRow
                label="Currency"
                value={currencyCode}
                showChevron={false}
                onPress={() => setShowCurrencySheet(true)}
                accessibilityHint="View account currency details"
              />
              <SettingsRow
                label="Export CSV"
                onPress={() => router.push('/settings/export' as Href)}
                accessibilityHint="Export local transactions as a CSV file"
              />
              <SettingsRow
                label="Sync"
                value={syncStatusText}
                onPress={() => router.push('/settings/sync' as Href)}
                accessibilityHint="View sync queue counts and errors"
              />
              <SettingsRow
                label="About"
                isLast
                onPress={() => router.push('/settings/about' as Href)}
                accessibilityHint="View app version information"
              />
            </View>
          </View>

          {/* Separate Sign out row */}
          <View style={styles.groupWrapper}>
            <View pointerEvents="none" style={styles.groupShadow} />
            <View style={styles.groupCard}>
              <SettingsRow
                label={isSigningOut ? 'Signing out...' : 'Sign out'}
                destructive
                showChevron={false}
                isLast
                disabled={isSigningOut}
                onPress={() => void handleSignOutPress()}
                accessibilityHint="Sign out of your account on this device"
              />
            </View>
          </View>
        </ScrollView>

        <CurrencyInfoSheet
          visible={showCurrencySheet}
          currencyCode={currencyCode}
          decimals={currencyDecimals}
          onClose={() => setShowCurrencySheet(false)}
        />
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
    gap: spacing.lg,
  },
  accountLine: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  groupWrapper: {
    position: 'relative',
    marginRight: shadowOffsets.default.width,
    marginBottom: shadowOffsets.default.height,
  },
  groupShadow: {
    position: 'absolute',
    top: shadowOffsets.default.height,
    left: shadowOffsets.default.width,
    right: -shadowOffsets.default.width,
    bottom: -shadowOffsets.default.height,
    backgroundColor: colors.border,
    borderRadius: radii.md,
  },
  groupCard: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    overflow: 'hidden',
  },
});
