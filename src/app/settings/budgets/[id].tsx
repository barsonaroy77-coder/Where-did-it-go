import React, { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Href, Stack, router, useLocalSearchParams } from 'expo-router';
import { BudgetForm } from '@/components/budget';
import { useToast } from '@/components/Toast';
import { useLiveQuery } from '@/db/live';
import { BudgetRow, CategoryRow, DbLike } from '@/db/types';
import { getBudget, listBudgets } from '@/db/repositories/budgets';
import { listCategories } from '@/db/repositories/categories';
import { colors } from '@/theme';

interface EditBudgetData {
  budget: BudgetRow | null;
  categories: CategoryRow[];
  activeBudgets: BudgetRow[];
}

export default function EditBudgetRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const hasHandledMissingRef = useRef(false);
  const isLeavingRef = useRef(false);
  const lastBudgetRef = useRef<BudgetRow | null>(null);

  const queryFn = useCallback(
    async (database: DbLike): Promise<EditBudgetData> => {
      if (!id) {
        return { budget: null, categories: [], activeBudgets: [] };
      }
      const [budget, categories, activeBudgets] = await Promise.all([
        getBudget(database, id),
        listCategories(database, { includeArchived: true }),
        listBudgets(database),
      ]);

      if (budget) {
        lastBudgetRef.current = budget;
      }

      return {
        budget: budget ?? (isLeavingRef.current ? lastBudgetRef.current : null),
        categories,
        activeBudgets,
      };
    },
    [id]
  );

  const { data, loading, error } = useLiveQuery<EditBudgetData>(
    ['budgets', 'categories'],
    queryFn,
    [id]
  );

  const handleClose = useCallback(() => {
    isLeavingRef.current = true;
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings/budgets' as Href);
    }
  }, []);

  useEffect(() => {
    if (isLeavingRef.current || hasHandledMissingRef.current || loading) {
      return;
    }

    if (error || (data && !data.budget)) {
      hasHandledMissingRef.current = true;
      toast.showToast({
        message: error ? 'Failed to load budget' : 'Budget not found or deleted',
        variant: 'error',
      });
      handleClose();
    }
  }, [loading, error, data, toast, handleClose]);

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          title: 'Edit Budget',
        }}
      />
      <View style={styles.screen}>
        {!data || !data.budget ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.border} />
          </View>
        ) : (
          <BudgetForm
            mode="edit"
            initialBudget={data.budget}
            categories={data.categories}
            activeBudgets={data.activeBudgets}
            onLeavingChange={(leaving) => {
              isLeavingRef.current = leaving;
            }}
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
