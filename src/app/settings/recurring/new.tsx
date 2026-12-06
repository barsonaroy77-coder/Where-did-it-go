import React, { useCallback } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Href, Stack, router } from 'expo-router';
import { RecurringForm } from '@/components/recurring';
import { useLiveQuery } from '@/db/live';
import { CategoryRow, DbLike } from '@/db/types';
import { listCategories } from '@/db/repositories/categories';
import { colors } from '@/theme';

export default function NewRecurringRoute() {
  const queryFn = useCallback(async (database: DbLike): Promise<CategoryRow[]> => {
    return listCategories(database, { includeArchived: true });
  }, []);

  const { data, loading } = useLiveQuery<CategoryRow[]>(['categories'], queryFn);

  const handleClose = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings/recurring' as Href);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          title: 'New Recurring Rule',
        }}
      />
      <View style={styles.screen}>
        {loading && !data ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.border} />
          </View>
        ) : (
          <RecurringForm
            mode="create"
            categories={data ?? []}
            onSuccess={handleClose}
            onCancel={handleClose}
          />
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
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
