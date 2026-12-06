import React, { useCallback, useState } from 'react';
import { StyleSheet, View, ScrollView } from 'react-native';
import { Href, Stack, router } from 'expo-router';
import { Button, ScreenHeader, SettingsRow, useToast } from '@/components';
import { borderWidths, colors, radii, shadowOffsets, spacing } from '@/theme';
import { useAuth } from '@/hooks/useAuth';
import { useLiveQuery } from '@/db/live';
import { DbLike } from '@/db/types';
import { listBudgets } from '@/db/repositories/budgets';

export default function SettingsRoute() {
  const { signOut } = useAuth();
  const { showToast } = useToast();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const budgetsCountQuery = useCallback(async (database: DbLike): Promise<number> => {
    const budgets = await listBudgets(database);
    return budgets.length;
  }, []);

  const { data: activeBudgetsCount } = useLiveQuery<number>(['budgets'], budgetsCountQuery);

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/');
    }
  };

  const handleSignOut = async () => {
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
                  activeBudgetsCount !== null ? String(activeBudgetsCount) : undefined
                }
                isLast
                onPress={() => router.push('/settings/budgets' as Href)}
                accessibilityHint="Manage monthly category budgets"
              />
            </View>
          </View>

          <View style={styles.footer}>
            <Button
              variant="danger"
              size="lg"
              fullWidth
              loading={isSigningOut}
              disabled={isSigningOut}
              onPress={handleSignOut}
              title="Sign Out"
            />
          </View>
        </ScrollView>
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
    flexGrow: 1,
    justifyContent: 'space-between',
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
  footer: {
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
});
