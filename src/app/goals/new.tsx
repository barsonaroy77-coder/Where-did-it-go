import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Href, Stack, router, useLocalSearchParams } from 'expo-router';
import { GoalForm } from '@/components/goal';
import { useMonth } from '@/lib/MonthProvider';
import { colors } from '@/theme';

export default function NewGoalRoute() {
  const { month } = useLocalSearchParams<{ month?: string }>();
  const { selectedMonth } = useMonth();
  const defaultMonth = typeof month === 'string' && month.length > 0 ? month : selectedMonth;

  const handleClose = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/goals' as Href);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          title: 'New Goal',
        }}
      />
      <View style={styles.screen}>
        <GoalForm
          mode="create"
          defaultMonth={defaultMonth}
          onSuccess={handleClose}
          onCancel={handleClose}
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
});
