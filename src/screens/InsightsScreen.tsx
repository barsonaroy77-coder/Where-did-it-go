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
import { router } from 'expo-router';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  Button,
  GroupedBarChart,
  HorizontalBarList,
  LineChart,
  MonthSelectorPill,
  MonthlyChartPoint,
  Penny,
} from '@/components';
import { useDatabase } from '@/db';
import { useLiveQuery } from '@/db/live';
import { getProfile } from '@/db/repositories/profile';
import {
  CategoryBreakdownRow,
  MonthlyTotalsRangeRow,
  categoryBreakdown,
  monthlyTotalsRange,
} from '@/db/repositories/transactions';
import { DbLike } from '@/db/types';
import { useAuth } from '@/hooks/useAuth';
import { isMonthToDate } from '@/lib/calculations';
import { addMonths, firstOfMonth, todayLocal } from '@/lib/dates';
import { useLayoutMode } from '@/lib/fontScale';
import { FULL_MONTH_NAMES } from '@/lib/goalForm';
import {
  bucketCategoryBreakdown,
  buildComparisonSummary,
} from '@/lib/insights';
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

interface InsightsQueryData {
  months12: MonthlyTotalsRangeRow[];
  categories: CategoryBreakdownRow[];
  currencyCode: string;
  currencyDecimals: number;
}

type RangeLength = 6 | 12;

function getMonthFullName(monthStr: string): string {
  const parts = monthStr.split('-');
  const idx = parseInt(parts[1] ?? '1', 10) - 1;
  return FULL_MONTH_NAMES[idx] ?? parts[1] ?? '';
}

export const InsightsScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const layoutMode = useLayoutMode();
  const { profile: authProfile } = useAuth();
  const { isReady } = useDatabase();
  const { selectedMonth } = useMonth();

  const [rangeLength, setRangeLength] = useState<RangeLength>(6);

  const today = useMemo(() => todayLocal(), []);
  const currentMonth = useMemo(() => firstOfMonth(today), [today]);
  const isCurrentMonth = useMemo(
    () => isMonthToDate(selectedMonth, today),
    [selectedMonth, today]
  );

  // Query once per month change: fetches 12 months ending at selectedMonth
  // (which also contains previous month for comparison and 6-month slice).
  const queryFn = useCallback(
    async (database: DbLike): Promise<InsightsQueryData> => {
      const firstMonth12 = firstOfMonth(addMonths(selectedMonth, -11));
      const [months12, categories, localProfile] = await Promise.all([
        monthlyTotalsRange(database, firstMonth12, selectedMonth),
        categoryBreakdown(database, selectedMonth),
        getProfile(database),
      ]);

      return {
        months12,
        categories,
        currencyCode: localProfile?.currency || authProfile?.currency || 'USD',
        currencyDecimals:
          localProfile?.currency_decimals ?? authProfile?.currency_decimals ?? 2,
      };
    },
    [selectedMonth, authProfile]
  );

  const { data, loading, error, refresh } = useLiveQuery<InsightsQueryData>(
    ['transactions', 'categories'],
    queryFn,
    [selectedMonth]
  );

  const bottomClearance = (insets?.bottom ?? 0) + 96;

  const currencyCode = data?.currencyCode ?? authProfile?.currency ?? 'USD';
  const currencyDecimals =
    data?.currencyDecimals ?? authProfile?.currency_decimals ?? 2;

  const monthName = useMemo(
    () => getMonthFullName(selectedMonth),
    [selectedMonth]
  );
  const previousMonth = useMemo(
    () => firstOfMonth(addMonths(selectedMonth, -1)),
    [selectedMonth]
  );
  const prevMonthName = useMemo(
    () => getMonthFullName(previousMonth),
    [previousMonth]
  );

  const months12 = useMemo(() => data?.months12 ?? [], [data?.months12]);
  const visibleMonths = useMemo(
    () => (rangeLength === 12 ? months12 : months12.slice(-6)),
    [months12, rangeLength]
  );

  const chartPoints = useMemo<MonthlyChartPoint[]>(
    () =>
      visibleMonths.map((row) => ({
        month: row.month,
        income: row.income,
        spent: row.spent,
        saved: row.saved,
        isMonthToDate: row.month === currentMonth,
      })),
    [visibleMonths, currentMonth]
  );

  const comparison = useMemo(() => {
    const currentRow = months12[months12.length - 1];
    const prevRow = months12[months12.length - 2];
    return buildComparisonSummary(
      currentRow?.spent ?? 0,
      prevRow?.spent ?? 0,
      isCurrentMonth
    );
  }, [months12, isCurrentMonth]);

  const categoryBuckets = useMemo(
    () => bucketCategoryBreakdown(data?.categories ?? [], 6),
    [data?.categories]
  );

  const isSumExceeded = useMemo(
    () =>
      months12.some((m) => m.exceedsMax) ||
      categoryBuckets.exceedsMax,
    [months12, categoryBuckets.exceedsMax]
  );

  const hasAnyTransactionInRange = useMemo(
    () => visibleMonths.some((m) => m.income > 0 || m.spent > 0),
    [visibleMonths]
  );

  const pennyWidth = Math.min(200, Math.max(120, Math.round(windowWidth * 0.45)));
  const pennyHeight = Math.round(pennyWidth * (165 / 220));
  const shrugWidth = Math.min(170, Math.max(110, Math.round(windowWidth * 0.4)));
  const shrugHeight = Math.round(shrugWidth * (160 / 200));

  const isStacked = layoutMode !== 'normal';

  // Loading skeleton state
  if ((loading || !isReady) && !data) {
    return (
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: bottomClearance },
        ]}
      >
        <View style={styles.skeletonPill} />
        <View style={styles.skeletonCard} />
        <View style={styles.skeletonCardTall} />
        <View style={styles.skeletonCardTall} />
      </ScrollView>
    );
  }

  // Error or MAX_AMOUNT overflow state
  if (error || isSumExceeded) {
    return (
      <View
        style={[
          styles.screen,
          styles.centerState,
          { paddingBottom: bottomClearance },
        ]}
      >
        <View style={styles.cardWrapper}>
          <View pointerEvents="none" style={styles.cardShadow} />
          <View style={styles.cardFace}>
            <Text style={styles.cardTitle}>Unable to load insights</Text>
            <Text style={styles.errorMessage}>
              {isSumExceeded
                ? `A calculated monthly total exceeds the maximum supported safe amount (${MAX_AMOUNT}).`
                : error?.message ||
                  'An error occurred while loading your insights.'}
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

  const currentSpentFormatted = formatMoneyDisplay(
    comparison.currentSpent,
    currencyDecimals,
    currencyCode,
    { sign: 'never' }
  );
  const previousSpentFormatted = formatMoneyDisplay(
    comparison.previousSpent,
    currencyDecimals,
    currencyCode,
    { sign: 'never' }
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.scrollContent,
        { paddingBottom: bottomClearance },
      ]}
    >
      {/* a. Month selector pill (MonthProvider) */}
      <MonthSelectorPill />

      {/* f. Empty range state */}
      {!hasAnyTransactionInRange ? (
        <View style={styles.cardWrapper}>
          <View pointerEvents="none" style={styles.cardShadow} />
          <View style={styles.emptyCardFace}>
            <Penny pose="wallet" width={pennyWidth} height={pennyHeight} />
            <Text style={styles.emptyMessage}>
              Add a few expenses and the charts fill themselves.
            </Text>
            <Button
              variant="primary"
              size="md"
              title="Add expense"
              onPress={() => router.push('/add')}
            />
          </View>
        </View>
      ) : (
        <>
          {/* b. COMPARISON CARD: "Spending vs last month" */}
          <View style={styles.cardWrapper}>
            <View pointerEvents="none" style={styles.cardShadow} />
            <View style={styles.cardFace}>
              <View
                style={[
                  styles.cardHeaderRow,
                  isStacked && styles.cardHeaderRowStacked,
                ]}
              >
                <Text style={styles.cardTitle}>Spending vs last month</Text>
                {comparison.monthToDateLabel ? (
                  <View style={styles.mtdBadge}>
                    <Text
                      style={styles.mtdBadgeText}
                      maxFontSizeMultiplier={1.3}
                    >
                      {comparison.monthToDateLabel}
                    </Text>
                  </View>
                ) : null}
              </View>

              <View
                style={[
                  styles.compareBoxesRow,
                  isStacked && styles.compareBoxesRowStacked,
                ]}
              >
                <View style={[styles.compareBox, isStacked && styles.compareBoxStacked]}>
                  <Text style={styles.compareBoxLabel}>{monthName}</Text>
                  <Text
                    style={styles.compareBoxAmount}
                    numberOfLines={1}
                    adjustsFontSizeToFit={true}
                    minimumFontScale={0.55}
                  >
                    {currentSpentFormatted}
                  </Text>
                </View>

                <View style={[styles.compareBox, isStacked && styles.compareBoxStacked]}>
                  <Text style={styles.compareBoxLabel}>{prevMonthName}</Text>
                  <Text
                    style={styles.compareBoxAmount}
                    numberOfLines={1}
                    adjustsFontSizeToFit={true}
                    minimumFontScale={0.55}
                  >
                    {previousSpentFormatted}
                  </Text>
                </View>
              </View>

              <View style={styles.comparisonSentenceRow}>
                {comparison.direction === 'more' ? (
                  <ArrowUpIcon
                    size={16}
                    color={colors.negative}
                    strokeWidth={2.5}
                  />
                ) : comparison.direction === 'less' ? (
                  <ArrowDownIcon
                    size={16}
                    color={colors.positive}
                    strokeWidth={2.5}
                  />
                ) : null}

                <Text
                  style={[
                    styles.comparisonSentence,
                    comparison.direction === 'more' && styles.sentenceMore,
                    comparison.direction === 'less' && styles.sentenceLess,
                  ]}
                >
                  {comparison.sentence}
                </Text>
              </View>

              {comparison.comparisonNote ? (
                <Text style={styles.comparisonNote}>
                  {comparison.comparisonNote}
                </Text>
              ) : null}
            </View>
          </View>

          {/* c. CATEGORY BREAKDOWN CARD: "Where it went in <Month>" */}
          <View style={styles.cardWrapper}>
            <View pointerEvents="none" style={styles.cardShadow} />
            <View style={styles.cardFace}>
              <Text style={styles.cardTitle}>Where it went in {monthName}</Text>

              {categoryBuckets.items.length === 0 ? (
                <View style={styles.shrugContainer}>
                  <Penny
                    pose="shrug"
                    width={shrugWidth}
                    height={shrugHeight}
                  />
                  <Text style={styles.shrugText}>
                    No spending in {monthName}.
                  </Text>
                </View>
              ) : (
                <HorizontalBarList
                  items={categoryBuckets.items}
                  currencyCode={currencyCode}
                  currencyDecimals={currencyDecimals}
                  monthName={monthName}
                  testID="insights-category-breakdown"
                />
              )}
            </View>
          </View>

          {/* d. INCOME VS SPENT CARD */}
          <View style={styles.cardWrapper}>
            <View pointerEvents="none" style={styles.cardShadow} />
            <View style={styles.cardFace}>
              <View
                style={[
                  styles.cardHeaderRow,
                  isStacked && styles.cardHeaderRowStacked,
                ]}
              >
                <Text style={styles.cardTitle}>Income vs spent</Text>

                <View
                  style={styles.rangeToggleGroup}
                  accessibilityRole="radiogroup"
                  accessibilityLabel="Chart month range"
                >
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityLabel="6 months"
                    accessibilityState={{ checked: rangeLength === 6 }}
                    onPress={() => setRangeLength(6)}
                    hitSlop={6}
                    style={[
                      styles.rangeBtn,
                      rangeLength === 6 && styles.rangeBtnActive,
                    ]}
                  >
                    <Text
                      style={styles.rangeBtnText}
                      maxFontSizeMultiplier={1.3}
                    >
                      6 mo
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityLabel="12 months"
                    accessibilityState={{ checked: rangeLength === 12 }}
                    onPress={() => setRangeLength(12)}
                    hitSlop={6}
                    style={[
                      styles.rangeBtn,
                      rangeLength === 12 && styles.rangeBtnActive,
                    ]}
                  >
                    <Text
                      style={styles.rangeBtnText}
                      maxFontSizeMultiplier={1.3}
                    >
                      12 mo
                    </Text>
                  </Pressable>
                </View>
              </View>

              <GroupedBarChart
                items={chartPoints}
                currencyCode={currencyCode}
                currencyDecimals={currencyDecimals}
                height={160}
                testID="insights-income-vs-spent"
              />
            </View>
          </View>

          {/* e. SAVINGS TREND CARD */}
          <View style={styles.cardWrapper}>
            <View pointerEvents="none" style={styles.cardShadow} />
            <View style={styles.cardFace}>
              <Text style={styles.cardTitle}>Savings trend</Text>
              <LineChart
                items={chartPoints}
                currencyCode={currencyCode}
                currencyDecimals={currencyDecimals}
                height={140}
                testID="insights-savings-trend"
              />
            </View>
          </View>
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  centerState: {
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  skeletonPill: {
    minHeight: 48,
    backgroundColor: '#E5E5E5',
    borderRadius: radii.full,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
  },
  skeletonCard: {
    minHeight: 160,
    backgroundColor: '#E5E5E5',
    borderRadius: radii.md,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
  },
  skeletonCardTall: {
    minHeight: 220,
    backgroundColor: '#E5E5E5',
    borderRadius: radii.md,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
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
  cardFace: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  cardHeaderRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  cardTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.lg,
    lineHeight: lineHeights.lg,
    color: colors.text,
    flexShrink: 1,
  },
  mtdBadge: {
    backgroundColor: colors.accent,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  mtdBadgeText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.text,
  },
  compareBoxesRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  compareBoxesRowStacked: {
    flexDirection: 'column',
  },
  compareBox: {
    flex: 1,
    minHeight: 68,
    backgroundColor: colors.background,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.sm + 2,
    justifyContent: 'center',
  },
  compareBoxStacked: {
    flex: 0,
    width: '100%',
  },
  compareBoxLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    marginBottom: 2,
    flexShrink: 1,
  },
  compareBoxAmount: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xl,
    lineHeight: lineHeights.xl,
    color: colors.text,
  },
  comparisonSentenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
  comparisonSentence: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  sentenceMore: {
    color: colors.negative,
  },
  sentenceLess: {
    color: colors.positive,
  },
  comparisonNote: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
  },
  shrugContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  shrugText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  rangeToggleGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    maxWidth: '100%',
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.sm,
    overflow: 'hidden',
    backgroundColor: colors.background,
  },
  rangeBtn: {
    minHeight: 44,
    minWidth: 48,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rangeBtnActive: {
    backgroundColor: colors.accent,
  },
  rangeBtnText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.text,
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
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  errorMessage: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.negative,
  },
});

export default InsightsScreen;
