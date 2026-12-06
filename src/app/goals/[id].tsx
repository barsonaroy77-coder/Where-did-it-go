import React, { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Href, Stack, router, useLocalSearchParams } from 'expo-router';
import { GoalForm } from '@/components/goal';
import { useToast } from '@/components/Toast';
import { useLiveQuery } from '@/db/live';
import { DbLike, GoalRow } from '@/db/types';
import { getGoal } from '@/db/repositories/goals';
import { useMonth } from '@/lib/MonthProvider';
import { colors } from '@/theme';

interface EditGoalData {
  goal: GoalRow | null;
}

export default function EditGoalRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { selectedMonth } = useMonth();
  const toast = useToast();
  const hasHandledMissingRef = useRef(false);
  const isLeavingRef = useRef(false);
  const lastGoalRef = useRef<GoalRow | null>(null);

  const queryFn = useCallback(
    async (database: DbLike): Promise<EditGoalData> => {
      if (!id) {
        return { goal: null };
      }
      const goal = await getGoal(database, id);
      if (goal) {
        lastGoalRef.current = goal;
      }
      return {
        goal: goal ?? (isLeavingRef.current ? lastGoalRef.current : null),
      };
    },
    [id]
  );

  const { data, loading, error } = useLiveQuery<EditGoalData>(
    ['goals'],
    queryFn,
    [id]
  );

  const handleClose = useCallback(() => {
    isLeavingRef.current = true;
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/goals' as Href);
    }
  }, []);

  useEffect(() => {
    if (isLeavingRef.current || hasHandledMissingRef.current || loading) {
      return;
    }

    if (error || (data && !data.goal)) {
      hasHandledMissingRef.current = true;
      toast.showToast({
        message: error ? 'Failed to load goal' : 'Goal not found or deleted',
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
          title: 'Edit Goal',
        }}
      />
      <View style={styles.screen}>
        {!data || !data.goal ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.border} />
          </View>
        ) : (
          <GoalForm
            mode="edit"
            initialGoal={data.goal}
            defaultMonth={data.goal.month || selectedMonth}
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
