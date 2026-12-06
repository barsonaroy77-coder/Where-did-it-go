import React, { useCallback } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Href, Stack, router } from 'expo-router';
import { BudgetForm } from '@/components/budget';
import { useLiveQuery } from '@/db/live';
import { BudgetRow, CategoryRow, DbLike } from '@/db/types';
import { listBudgets } from '@/db/repositories/budgets';
import { listCategories } from '@/db/repositories/categories';
import { colors } from '@/theme';

interface NewBudgetData {
  categories: CategoryRow[];
  budgets: BudgetRow[];
}

export default function NewBudgetRoute() {
  const queryFn = useCallback(async (database: DbLike): Promise<NewBudgetData> => {
    const [categories, budgets] = await Promise.all([
      listCategories(database, { includeArchived: true }),
      listBudgets(database),
    ]);
    return { categories, budgets };
  }, []);

  const { data, loading } = useLiveQuery<NewBudgetData>(
    ['categories', 'budgets'],
    queryFn
  );

  const handleClose = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings/budgets' as Href);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          title: 'New Budget',
        }}
      />
      <View style={styles.screen}>
        {loading && !data ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.border} />
          </View>
        ) : (
          <BudgetForm
            mode="create"
            categories={data?.categories ?? []}
            activeBudgets={data?.budgets ?? []}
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
