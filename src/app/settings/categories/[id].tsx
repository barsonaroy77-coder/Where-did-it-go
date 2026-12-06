import React, { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Href, Stack, router, useLocalSearchParams } from 'expo-router';
import { CategoryForm, CategoryUsageCounts } from '@/components/category';
import { useToast } from '@/components/Toast';
import { useLiveQuery } from '@/db/live';
import { CategoryRow, DbLike } from '@/db/types';
import {
  budgetCountForCategory,
  getCategory,
  listCategories,
  recurringCountForCategory,
  transactionCountForCategory,
} from '@/db/repositories/categories';
import { colors } from '@/theme';

interface EditCategoryData {
  category: CategoryRow | null;
  existingCategories: CategoryRow[];
  usageCounts: CategoryUsageCounts;
}

export default function EditCategoryRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const hasHandledMissingRef = useRef(false);
  const isLeavingRef = useRef(false);
  const lastCategoryRef = useRef<CategoryRow | null>(null);

  const queryFn = useCallback(
    async (database: DbLike): Promise<EditCategoryData> => {
      if (!id) {
        return {
          category: null,
          existingCategories: [],
          usageCounts: {
            transactionCount: 0,
            budgetCount: 0,
            recurringCount: 0,
            activeRecurringCount: 0,
          },
        };
      }

      const [
        category,
        existingCategories,
        transactionCount,
        budgetCount,
        recurringCount,
        activeRecurringCount,
      ] = await Promise.all([
        getCategory(database, id),
        listCategories(database, { includeArchived: true }),
        transactionCountForCategory(database, id),
        budgetCountForCategory(database, id),
        recurringCountForCategory(database, id),
        recurringCountForCategory(database, id, { activeOnly: true }),
      ]);

      if (category) {
        lastCategoryRef.current = category;
      }

      return {
        category: category ?? (isLeavingRef.current ? lastCategoryRef.current : null),
        existingCategories,
        usageCounts: {
          transactionCount,
          budgetCount,
          recurringCount,
          activeRecurringCount,
        },
      };
    },
    [id]
  );

  const { data, loading, error } = useLiveQuery<EditCategoryData>(
    ['categories', 'transactions', 'budgets', 'recurring'],
    queryFn,
    [id]
  );

  const handleClose = useCallback(() => {
    isLeavingRef.current = true;
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings/categories' as Href);
    }
  }, []);

  useEffect(() => {
    if (isLeavingRef.current || hasHandledMissingRef.current || loading) {
      return;
    }

    if (error || (data && !data.category)) {
      hasHandledMissingRef.current = true;
      toast.showToast({
        message: error ? 'Failed to load category' : 'Category not found or deleted',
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
          title: 'Edit Category',
        }}
      />
      <View style={styles.screen}>
        {!data || !data.category ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.border} />
          </View>
        ) : (
          <CategoryForm
            mode="edit"
            initialCategory={data.category}
            existingCategories={data.existingCategories}
            usageCounts={data.usageCounts}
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
