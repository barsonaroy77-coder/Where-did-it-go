import React, { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Href, router } from 'expo-router';
import {
  Button,
  ChevronRightIcon,
  MonthSelectorPill,
  Penny,
  SegmentedProgress,
} from '@/components';
import { useDatabase } from '@/db';
import { useLiveQuery } from '@/db/live';
import { DbLike, GoalRow } from '@/db/types';
import { listBudgets } from '@/db/repositories/budgets';
import { listGoals } from '@/db/repositories/goals';
import { getProfile } from '@/db/repositories/profile';
import { monthTotals, MonthTotalsResult } from '@/db/repositories/transactions';
import { useAuth } from '@/hooks/useAuth';
import { getGoalCardState } from '@/lib/calculations';
import { useLayoutMode } from '@/lib/fontScale';
import {
  formatMonthYearLabel,
  formatShortMonthYear,
  groupOtherMonthGoals,
} from '@/lib/goalForm';
import { MAX_AMOUNT, formatMoneyDisplay } from '@/lib/money';
import { useMonth } from '@/lib/MonthProvider';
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

interface GoalsTabData {
  totals: MonthTotalsResult;
  allGoals: GoalRow[];
  activeBudgetCount: number;
  currencyCode: string;
  currencyDecimals: number;
}

export default function GoalsTabRoute() {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const layoutMode = useLayoutMode();
  const { profile: authProfile } = useAuth();
  const { selectedMonth } = useMonth();
  const { isReady } = useDatabase();

  const [isOtherExpanded, setIsOtherExpanded] = useState(false);

  const queryFn = useCallback(
    async (database: DbLike): Promise<GoalsTabData> => {
      const [totals, allGoals, activeBudgets, localProfile] = await Promise.all([
        monthTotals(database, selectedMonth),
        listGoals(database),
        listBudgets(database),
        getProfile(database),
      ]);

      return {
        totals,
        allGoals,
        activeBudgetCount: activeBudgets.length,
        currencyCode: localProfile?.currency || authProfile?.currency || 'USD',
        currencyDecimals:
          localProfile?.currency_decimals ?? authProfile?.currency_decimals ?? 2,
      };
    },
    [selectedMonth, authProfile]
  );

  const { data, loading, error, refresh } = useLiveQuery<GoalsTabData>(
    ['goals', 'transactions', 'budgets', 'profiles'],
    queryFn,
    [selectedMonth]
  );

  const bottomClearance = (insets?.bottom ?? 0) + 96;
  const monthLabel = useMemo(() => formatMonthYearLabel(selectedMonth), [selectedMonth]);

  const currencyCode = data?.currencyCode ?? authProfile?.currency ?? 'USD';
  const currencyDecimals =
    data?.currencyDecimals ?? authProfile?.currency_decimals ?? 2;

  const goalsForSelectedMonth = useMemo(
    () => (data?.allGoals ?? []).filter((g) => g.month === selectedMonth),
    [data?.allGoals, selectedMonth]
  );

  const otherMonthGroups = useMemo(
    () => groupOtherMonthGoals(data?.allGoals ?? [], selectedMonth),
    [data?.allGoals, selectedMonth]
  );

  const otherGoalsCount = useMemo(
    () => otherMonthGroups.reduce((sum, grp) => sum + grp.goals.length, 0),
    [otherMonthGroups]
  );

  const pennyWidth = Math.min(200, Math.max(120, Math.round(windowWidth * 0.45)));
  const pennyHeight = Math.round(pennyWidth * (165 / 220));

  const openNewGoal = () => {
    router.push(`/goals/new?month=${encodeURIComponent(selectedMonth)}` as Href);
  };

  const openEditGoal = (goalId: string) => {
    router.push(`/goals/${encodeURIComponent(goalId)}` as Href);
  };

  const isSumExceeded = data?.totals.exceedsMax ?? false;

  // Loading skeleton state
  if ((loading || !isReady) && !data) {
    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomClearance }]}
      >
        <View style={styles.skeletonPill} />
        <View style={styles.skeletonButton} />
        <View style={styles.skeletonCard} />
        <View style={styles.skeletonCard} />
      </ScrollView>
    );
  }

  // Error or MAX_AMOUNT overflow state
  if (error || isSumExceeded) {
    return (
      <View style={[styles.screen, styles.centerState, { paddingBottom: bottomClearance }]}>
        <View style={styles.cardWrapper}>
          <View pointerEvents="none" style={styles.cardShadow} />
          <View style={styles.stateCardFace}>
            <Text style={styles.stateTitle}>Unable to load goals</Text>
            <Text style={styles.stateMessage}>
              {isSumExceeded
                ? `A calculated monthly total exceeds the maximum supported safe amount (${MAX_AMOUNT}).`
                : error?.message || 'An error occurred while loading your savings goals.'}
            </Text>
            <Button
              variant="primary"
              size="md"
              title="Retry"
              onPress={() => void refresh()}
            />
          </View>
        </View>
      </View>
    );
  }

  const saved = data?.totals.saved ?? 0;
  const isNegativeMonth = saved < 0;
  const savedActualFormatted = formatMoneyDisplay(saved, currencyDecimals, currencyCode, {
    sign: isNegativeMonth ? 'always' : 'never',
  });
  const activeBudgetCount = data?.activeBudgetCount ?? 0;
  const budgetCountLabel =
    activeBudgetCount === 1 ? '1 active' : `${activeBudgetCount} active`;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomClearance }]}
    >
      {/* Month selector pill */}
      <MonthSelectorPill />

      {/* Yellow New goal button */}
      <Button
        variant="primary"
        size="md"
        fullWidth
        title="New goal"
        accessibilityLabel={`New goal for ${monthLabel}`}
        onPress={openNewGoal}
      />

      {/* Selected month goals or Empty state */}
      {goalsForSelectedMonth.length === 0 ? (
        <View style={styles.cardWrapper}>
          <View pointerEvents="none" style={styles.cardShadow} />
          <View style={styles.emptyCardFace}>
            <Penny pose="wallet" width={pennyWidth} height={pennyHeight} />
            <Text style={styles.emptyMessage}>
              No goals for {monthLabel}. Set one and watch it fill.
            </Text>
            <Button
              variant="primary"
              size="md"
              title="Set a savings goal"
              onPress={openNewGoal}
            />
          </View>
        </View>
      ) : (
        <View style={styles.goalsList}>
          {goalsForSelectedMonth.map((goal) => {
            const goalState = getGoalCardState(saved, goal.target_amount, goal.name);
            const targetFormatted = formatMoneyDisplay(
              goal.target_amount,
              currencyDecimals,
              currencyCode,
              { sign: 'never' }
            );
            const progressLabel = `${goal.name}, ${goalState.statusChipText}, saved ${savedActualFormatted} of ${targetFormatted}`;

            return (
              <Pressable
                key={goal.id}
                accessibilityRole="button"
                accessibilityLabel={`${goal.name}, target ${targetFormatted}, ${goalState.statusChipText}, saved ${savedActualFormatted} of ${targetFormatted}`}
                accessibilityHint="Edit savings goal"
                onPress={() => openEditGoal(goal.id)}
                style={styles.cardWrapper}
              >
                <View pointerEvents="none" style={styles.cardShadow} />
                <View style={styles.goalCardFace}>
                  <View
                    style={[
                      styles.goalHeaderRow,
                      layoutMode !== 'normal' && styles.goalHeaderRowStacked,
                    ]}
                  >
                    <View
                      style={[
                        styles.goalTitleGroup,
                        layoutMode !== 'normal' && styles.goalTitleGroupStacked,
                      ]}
                    >
                      <Text style={styles.goalName}>{goal.name}</Text>
                      <Text style={styles.goalTarget}>Target: {targetFormatted}</Text>
                    </View>

                    <View
                      style={[
                        styles.goalChip,
                        goalState.isGoalReached && styles.goalChipSuccess,
                      ]}
                    >
                      <Text
                        style={[
                          styles.goalChipText,
                          goalState.isGoalReached && styles.goalChipTextSuccess,
                        ]}
                        maxFontSizeMultiplier={1.3}
                      >
                        {goalState.statusChipText}
                      </Text>
                    </View>
                  </View>

                  <SegmentedProgress
                    progress={goalState.progress}
                    accessibilityLabel={progressLabel}
                  />

                  <Text style={styles.goalSavedLine}>
                    Saved{' '}
                    <Text
                      style={[
                        styles.goalSavedAmount,
                        isNegativeMonth && styles.goalSavedNegative,
                      ]}
                    >
                      {savedActualFormatted}
                    </Text>{' '}
                    of {targetFormatted}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Collapsible Other months section */}
      {otherGoalsCount > 0 ? (
        <View style={styles.section}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Other months (${otherGoalsCount})`}
            accessibilityState={{ expanded: isOtherExpanded }}
            onPress={() => setIsOtherExpanded((prev) => !prev)}
            style={({ pressed }) => [
              styles.otherToggle,
              pressed && styles.rowPressed,
            ]}
          >
            <Text style={styles.sectionTitle}>
              Other months ({otherGoalsCount})
            </Text>
            <View
              style={{
                transform: [{ rotate: isOtherExpanded ? '90deg' : '0deg' }],
              }}
            >
              <ChevronRightIcon size={18} color={colors.text} strokeWidth={2.5} />
            </View>
          </Pressable>

          {isOtherExpanded ? (
            <View style={styles.otherGroupsList}>
              {otherMonthGroups.map((group) => (
                <View key={group.month} style={styles.otherGroup}>
                  <Text style={styles.otherMonthHeader} accessibilityRole="header">
                    {group.label}
                  </Text>
                  <View style={styles.cardWrapper}>
                    <View pointerEvents="none" style={styles.cardShadow} />
                    <View style={styles.groupedCardFace}>
                      {group.goals.map((goal, idx) => {
                        const targetFormatted = formatMoneyDisplay(
                          goal.target_amount,
                          currencyDecimals,
                          currencyCode,
                          { sign: 'never' }
                        );
                        const isLast = idx === group.goals.length - 1;

                        return (
                          <Pressable
                            key={goal.id}
                            accessibilityRole="button"
                            accessibilityLabel={`${goal.name}, target ${targetFormatted}, ${group.label}`}
                            accessibilityHint="Edit savings goal"
                            onPress={() => openEditGoal(goal.id)}
                            style={({ pressed }) => [
                              styles.otherRow,
                              !isLast && styles.rowDivider,
                              pressed && styles.rowPressed,
                            ]}
                          >
                            <View
                              style={[
                                styles.otherRowContent,
                                layoutMode === 'xlarge' && styles.otherRowContentStacked,
                              ]}
                            >
                              <View
                                style={[
                                  styles.otherRowTextCol,
                                  layoutMode === 'xlarge' && styles.otherRowTextColStacked,
                                ]}
                              >
                                <Text style={styles.otherGoalName}>{goal.name}</Text>
                                <Text style={styles.otherGoalMeta}>
                                  Target: {targetFormatted} · {formatShortMonthYear(goal.month)}
                                </Text>
                              </View>
                              <ChevronRightIcon
                                size={18}
                                color={colors.text}
                                strokeWidth={2.2}
                              />
                            </View>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Bottom Budgets card */}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Budgets, ${budgetCountLabel}`}
        accessibilityHint="Manage monthly category budgets"
        onPress={() => router.push('/settings/budgets' as Href)}
        style={styles.cardWrapper}
      >
        <View pointerEvents="none" style={styles.cardShadow} />
        <View
          style={[
            styles.budgetsCardFace,
            layoutMode === 'xlarge' && styles.budgetsCardFaceStacked,
          ]}
        >
          <View
            style={[
              styles.budgetsCardTextCol,
              layoutMode === 'xlarge' && styles.budgetsCardTextColStacked,
            ]}
          >
            <Text style={styles.budgetsCardTitle}>Budgets</Text>
            <Text style={styles.budgetsCardSubtitle}>
              Monthly category spending limits
            </Text>
          </View>
          <View style={styles.budgetsRightGroup}>
            <View style={styles.budgetsCountBadge}>
              <Text style={styles.budgetsCountText} maxFontSizeMultiplier={1.3}>
                {budgetCountLabel}
              </Text>
            </View>
            <ChevronRightIcon size={18} color={colors.text} strokeWidth={2.2} />
          </View>
        </View>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    padding: spacing.md,
    gap: spacing.md,
  },
  centerState: {
    flex: 1,
    padding: spacing.md,
    justifyContent: 'center',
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
  stateCardFace: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.lg,
    gap: spacing.md,
    alignItems: 'flex-start',
  },
  stateTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.lg,
    lineHeight: lineHeights.lg,
    color: colors.text,
    flexShrink: 1,
  },
  stateMessage: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  emptyCardFace: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.lg,
    alignItems: 'center',
    gap: spacing.md,
  },
  emptyMessage: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    textAlign: 'center',
    flexShrink: 1,
  },
  goalsList: {
    gap: spacing.xs,
  },
  goalCardFace: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
    minHeight: 48,
  },
  goalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  goalHeaderRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  goalTitleGroup: {
    flex: 1,
    gap: 2,
    flexShrink: 1,
  },
  goalTitleGroupStacked: {
    flex: 0,
    width: '100%',
  },
  goalName: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.lg,
    lineHeight: lineHeights.lg,
    color: colors.text,
    flexShrink: 1,
  },
  goalTarget: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  goalChip: {
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.full,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  goalChipSuccess: {
    backgroundColor: colors.positive,
  },
  goalChipText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.text,
  },
  goalChipTextSuccess: {
    color: colors.white,
  },
  goalSavedLine: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  goalSavedAmount: {
    fontFamily: fonts.bold,
    color: colors.text,
  },
  goalSavedNegative: {
    color: colors.negative,
  },
  section: {
    gap: spacing.sm,
  },
  otherToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingVertical: spacing.xs,
    gap: spacing.sm,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.lg,
    lineHeight: lineHeights.lg,
    color: colors.text,
    flexShrink: 1,
  },
  otherGroupsList: {
    gap: spacing.md,
  },
  otherGroup: {
    gap: spacing.xs,
  },
  otherMonthHeader: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  groupedCardFace: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    overflow: 'hidden',
  },
  otherRow: {
    minHeight: 56,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  otherRowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  otherRowContentStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  otherRowTextCol: {
    flex: 1,
    gap: 2,
    flexShrink: 1,
  },
  otherRowTextColStacked: {
    flex: 0,
    width: '100%',
  },
  otherGoalName: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  otherGoalMeta: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#EAEAEA',
  },
  rowPressed: {
    backgroundColor: colors.background,
  },
  budgetsCardFace: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
    minHeight: 64,
  },
  budgetsCardFaceStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  budgetsCardTextCol: {
    flex: 1,
    gap: 2,
    flexShrink: 1,
  },
  budgetsCardTextColStacked: {
    flex: 0,
    width: '100%',
  },
  budgetsCardTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  budgetsCardSubtitle: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  budgetsRightGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  budgetsCountBadge: {
    backgroundColor: colors.accent,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  budgetsCountText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.text,
  },
  skeletonPill: {
    minHeight: 48,
    backgroundColor: '#E5E0D5',
    borderRadius: radii.full,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
  },
  skeletonButton: {
    minHeight: 48,
    backgroundColor: '#E5E0D5',
    borderRadius: radii.md,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
  },
  skeletonCard: {
    minHeight: 130,
    backgroundColor: '#E5E0D5',
    borderRadius: radii.md,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
  },
});
