import React, { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Href, Stack, router, useLocalSearchParams } from 'expo-router';
import { RecurringForm } from '@/components/recurring';
import { useToast } from '@/components/Toast';
import { useLiveQuery } from '@/db/live';
import { CategoryRow, DbLike, RecurringRow } from '@/db/types';
import { listCategories } from '@/db/repositories/categories';
import { getRecurring } from '@/db/repositories/recurring';
import { colors } from '@/theme';

interface EditRecurringData {
  rule: RecurringRow | null;
  categories: CategoryRow[];
}

export default function EditRecurringRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();
  const hasHandledMissingRef = useRef(false);
  const isLeavingRef = useRef(false);
  const lastRuleRef = useRef<RecurringRow | null>(null);

  const queryFn = useCallback(
    async (database: DbLike): Promise<EditRecurringData> => {
      if (!id) {
        return { rule: null, categories: [] };
      }
      const [rule, categories] = await Promise.all([
        getRecurring(database, id),
        listCategories(database, { includeArchived: true }),
      ]);

      if (rule) {
        lastRuleRef.current = rule;
      }

      return {
        rule: rule ?? (isLeavingRef.current ? lastRuleRef.current : null),
        categories,
      };
    },
    [id]
  );

  const { data, loading, error } = useLiveQuery<EditRecurringData>(
    ['recurring', 'categories'],
    queryFn,
    [id]
  );

  const handleClose = useCallback(() => {
    isLeavingRef.current = true;
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings/recurring' as Href);
    }
  }, []);

  useEffect(() => {
    if (isLeavingRef.current || hasHandledMissingRef.current || loading) {
      return;
    }

    if (error || (data && !data.rule)) {
      hasHandledMissingRef.current = true;
      toast.showToast({
        message: error ? 'Failed to load recurring rule' : 'Recurring rule not found or deleted',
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
          title: 'Edit Recurring Rule',
        }}
      />
      <View style={styles.screen}>
        {!data || !data.rule ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.border} />
          </View>
        ) : (
          <RecurringForm
            mode="edit"
            initialRule={data.rule}
            categories={data.categories}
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
