import React, { useCallback, useMemo, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  Pressable,
  RefreshControl,
  Modal,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Href, router } from 'expo-router';
import {
  colors,
  fonts,
  fontSizes,
  lineHeights,
  spacing,
  borderWidths,
  radii,
  shadowOffsets,
} from '@/theme';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CalendarIcon,
  InfoIcon,
} from '@/components/icons';
import { Penny } from '@/components/illustrations';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { SegmentedProgress } from '@/components/SegmentedProgress';
import { BarChart, BarChartItem, LineChart, MonthlyChartPoint, buildChartCaption } from '@/components/charts';
import { TransactionRowItem } from '@/components/transaction';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/hooks/useAuth';
import { useDatabase } from '@/db/DatabaseProvider';
import { useLiveQuery } from '@/db/live';
import { useMonth } from '@/lib/MonthProvider';
import { getProfile } from '@/db/repositories/profile';
import {
  monthTotals,
  monthlyTotalsRange,
  spendingByDay,
  topExpenseCategories,
  recentTransactions,
  TransactionWithCategoryRow,
  MonthTotalsResult,
  MonthlyTotalsRangeRow,
  TopExpenseCategory,
} from '@/db/repositories/transactions';
import { listGoalsForMonth } from '@/db/repositories/goals';
import { GoalRow, DbLike } from '@/db/types';
import { runSync } from '@/sync';
import { formatMoneyDisplay, MAX_AMOUNT } from '@/lib/money';
import { todayLocal, monthRange, addDays, addMonths, firstOfMonth } from '@/lib/dates';
import {
  calculateSavingsRate,
  getGoalCardState,
  isMonthToDate,
  formatPercentage,
} from '@/lib/calculations';
import { useLayoutMode } from '@/lib/fontScale';
import { deleteWithUndo } from '@/lib/transactionActions';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

interface DashboardData {
  totals: MonthTotalsResult;
  spending7Days: BarChartItem[];
  savings6Months: MonthlyTotalsRangeRow[];
  topCategories: TopExpenseCategory[];
  recent: TransactionWithCategoryRow[];
  goals: GoalRow[];
  currencyCode: string;
  currencyDecimals: number;
}

export const DashboardScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const layoutMode = useLayoutMode();
  const { user, profile: authProfile } = useAuth();
  const { db } = useDatabase();
  const { showToast } = useToast();
  const toastHandle = useMemo(() => ({ showToast }), [showToast]);

  const {
    selectedMonth,
    canGoNext,
    goToPrevious,
    goToNext,
  } = useMonth();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showInfoSheet, setShowInfoSheet] = useState(false);

  const today = useMemo(() => todayLocal(), []);
  const isCurrentMonth = useMemo(
    () => isMonthToDate(selectedMonth, today),
    [selectedMonth, today]
  );

  const { monthName, year } = useMemo(() => {
    const [y, m] = selectedMonth.split('-');
    const mIndex = parseInt(m, 10) - 1;
    return {
      monthName: MONTH_NAMES[mIndex] || m,
      year: y,
    };
  }, [selectedMonth]);

  // Combined live query observing 'transactions', 'categories', and 'goals'
  const query = useCallback(
    async (database: DbLike): Promise<DashboardData> => {
      // 1. Month Totals
      const totals = await monthTotals(database, selectedMonth);

      // 2. Spending 7 days range
      const { end: monthEnd } = monthRange(selectedMonth);
      const endDate = isCurrentMonth ? today : monthEnd;
      const startDate = addDays(endDate, -6);
      const spending7Days = await spendingByDay(database, startDate, endDate);

      // 2b. Savings trend, last 6 months ending at selectedMonth
      const startMonth6 = firstOfMonth(addMonths(selectedMonth, -5));
      const savings6Months = await monthlyTotalsRange(
        database,
        startMonth6,
        selectedMonth
      );

      // 3. Top Expense Categories
      const topCategories = await topExpenseCategories(database, selectedMonth, 3);

      // 4. Recent Transactions
      const recent = await recentTransactions(database, selectedMonth, 5);

      // 5. Goals for this month (up to 2)
      const allGoals = await listGoalsForMonth(database, selectedMonth);
      const goals = allGoals.slice(0, 2);

      // 6. Currency profile
      const localProfile = await getProfile(database);
      const currencyCode = localProfile?.currency || authProfile?.currency || 'USD';
      const currencyDecimals =
        localProfile?.currency_decimals ?? authProfile?.currency_decimals ?? 2;

      return {
        totals,
        spending7Days,
        savings6Months,
        topCategories,
        recent,
        goals,
        currencyCode,
        currencyDecimals,
      };
    },
    [selectedMonth, isCurrentMonth, today, authProfile]
  );

  const { data, loading, error, refresh } = useLiveQuery<DashboardData>(
    ['transactions', 'categories', 'goals'],
    query,
    [selectedMonth, isCurrentMonth, today]
  );

  const handleRefresh = useCallback(async () => {
    if (!db || !user?.id) {
      await refresh();
      return;
    }
    setIsRefreshing(true);
    try {
      await runSync(db, user.id);
      await refresh();
    } catch {
      showToast({ message: 'Sync failed during refresh', variant: 'error' });
    } finally {
      setIsRefreshing(false);
    }
  }, [db, user, refresh, showToast]);

  const handleDeleteTransaction = useCallback(
    async (tx: TransactionWithCategoryRow) => {
      if (!db) return;
      await deleteWithUndo(
        db,
        tx.id,
        toastHandle,
        async () => {
          await refresh();
        },
        {
          title: tx.note?.trim() || tx.category_name,
          categoryName: tx.category_name,
        }
      );
    },
    [db, toastHandle, refresh]
  );

  // Derived values
  const currencyCode = data?.currencyCode || 'USD';
  const currencyDecimals = data?.currencyDecimals ?? 2;
  const totals = data?.totals;
  const isSumExceeded =
    (totals?.exceedsMax ?? false) ||
    (data?.savings6Months.some((m) => m.exceedsMax) ?? false);

  const income = totals?.income ?? 0;
  const spent = totals?.spent ?? 0;
  const saved = totals?.saved ?? 0;
  const incomeCount = totals?.incomeCount ?? 0;
  const spentCount = totals?.spentCount ?? 0;

  const isPositive = saved > 0;
  const isNegative = saved < 0;
  const isZero = saved === 0;

  // Format Hero Saved Amount: "+" for positive, "-" for negative, no sign for zero
  const savedFormatted = formatMoneyDisplay(
    saved,
    currencyDecimals,
    currencyCode,
    { sign: isZero ? 'never' : 'always' }
  );

  // Savings rate chip: ONLY when income > 0 and saved > 0
  const savingsRate = calculateSavingsRate(income, saved);

  // Negative month message: "Spent X more than earned." where X = spent - income
  const deficitAmount = spent - income;
  const deficitFormatted = isNegative
    ? formatMoneyDisplay(deficitAmount, currencyDecimals, currencyCode, { sign: 'never' })
    : null;
  const deficitMessage = isNegative ? `Spent ${deficitFormatted} more than earned.` : null;

  // Income & Spent formatted
  const incomeFormatted = formatMoneyDisplay(
    income,
    currencyDecimals,
    currencyCode,
    { sign: 'never' }
  );
  const spentFormatted = formatMoneyDisplay(
    spent,
    currencyDecimals,
    currencyCode,
    { sign: 'never' }
  );

  // Hero accessibility label
  const heroAccessibilityLabel = useMemo(() => {
    const timeLabel = isCurrentMonth ? 'Saved this month' : `Saved in ${monthName}`;
    const signPrefix = isPositive ? 'plus ' : isNegative ? 'minus ' : '';
    const cleanSaved = savedFormatted.replace(/^[+-]/, '');
    let label = `${timeLabel}: ${signPrefix}${cleanSaved}. Income ${incomeFormatted}, spent ${spentFormatted}.`;
    if (deficitMessage) {
      label += ` ${deficitMessage}`;
    }
    return label;
  }, [
    isCurrentMonth,
    monthName,
    isPositive,
    isNegative,
    savedFormatted,
    incomeFormatted,
    spentFormatted,
    deficitMessage,
  ]);

  // Spending card 7-day caption
  const spendingCaption = useMemo(() => {
    if (!data?.spending7Days) return '';
    return buildChartCaption(data.spending7Days, currencyCode, currencyDecimals);
  }, [data, currencyCode, currencyDecimals]);

  // Compact 6-month savings trend chart items
  const savings6MonthsItems = useMemo<MonthlyChartPoint[]>(() => {
    if (!data?.savings6Months) return [];
    const currentMonth = firstOfMonth(today);
    return data.savings6Months.map((row) => ({
      month: row.month,
      income: row.income,
      spent: row.spent,
      saved: row.saved,
      isMonthToDate: row.month === currentMonth,
    }));
  }, [data, today]);

  // Tab bar clearance: tab bar is 64px + 16px center button protrusion
  const bottomClearance = (insets?.bottom ?? 0) + 96;

  // Render Skeleton Loading State
  if (loading && !data) {
    return (
      <View
        style={[
          styles.screen,
          {
            paddingTop: (insets?.top ?? 0) + spacing.sm,
          },
        ]}
      >
        <ScrollView contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomClearance }]}>
          {/* Skeleton Month Pill */}
          <View style={styles.skeletonMonthPill} />
          {/* Skeleton Hero Card */}
          <View style={styles.skeletonHeroCard} />
          {/* Skeleton Goals Card */}
          <View style={styles.skeletonCard} />
          {/* Skeleton Spending Card */}
          <View style={styles.skeletonCard} />
          {/* Skeleton Recent Card */}
          <View style={styles.skeletonCard} />
        </ScrollView>
      </View>
    );
  }

  // Render Error State
  if (error || isSumExceeded) {
    return (
      <View
        style={[
          styles.screen,
          styles.centerContainer,
          {
            paddingTop: (insets?.top ?? 0) + spacing.md,
            paddingBottom: bottomClearance,
          },
        ]}
      >
        <Card title="Unable to Load Dashboard">
          <Text style={styles.errorText}>
            {isSumExceeded
              ? `A calculated total exceeds the maximum supported safe amount (${MAX_AMOUNT}).`
              : error?.message || 'An error occurred while loading your financial data.'}
          </Text>
          <Button
            variant="primary"
            size="md"
            title="Retry"
            onPress={() => refresh()}
            style={styles.retryButton}
          />
        </Card>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: (insets?.top ?? 0) + spacing.sm,
        },
      ]}
    >
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomClearance }]}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handleRefresh}
            tintColor={colors.border}
          />
        }
      >
        {/* ==================================================================== */}
        {/* a. Month Selector Pill                                              */}
        {/* ==================================================================== */}
        <View style={styles.monthSelectorWrapper}>
          <View style={styles.monthPillShadow} />
          <View style={styles.monthPill}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={goToPrevious}
              hitSlop={8}
              style={styles.monthArrowBtn}
            >
              <ChevronLeftIcon size={18} color={colors.text} strokeWidth={2.5} />
            </Pressable>

            <View style={styles.monthCenter}>
              <CalendarIcon size={16} color={colors.text} strokeWidth={2.2} />
              <Text
                style={styles.monthLabel}
                numberOfLines={1}
                adjustsFontSizeToFit={true}
                minimumFontScale={0.7}
              >
                {monthName} {year}
              </Text>
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next month"
              disabled={!canGoNext}
              onPress={goToNext}
              hitSlop={8}
              style={[
                styles.monthArrowBtn,
                !canGoNext && styles.monthArrowDisabled,
              ]}
            >
              <ChevronRightIcon
                size={18}
                color={canGoNext ? colors.text : colors.textMuted}
                strokeWidth={2.5}
              />
            </Pressable>
          </View>
        </View>

        {/* ==================================================================== */}
        {/* b. HERO CARD (Yellow, 3px border, hard shadow)                       */}
        {/* ==================================================================== */}
        <View
          style={styles.heroWrapper}
          accessible={true}
          accessibilityLabel={heroAccessibilityLabel}
        >
          {/* Hard offset shadow underlay */}
          <View style={styles.heroShadow} />

          {/* Hero Surface */}
          <View style={styles.heroSurface}>
            {/* Top row: Label + (i) info button on left; Green savings rate chip on right */}
            <View style={styles.heroHeaderRow}>
              <View style={styles.heroLabelGroup}>
                <Text
                  style={styles.heroSavedLabel}
                  numberOfLines={1}
                  adjustsFontSizeToFit={true}
                  minimumFontScale={0.7}
                >
                  {isCurrentMonth ? 'Saved this month' : `Saved in ${monthName}`}
                </Text>
                {isCurrentMonth ? (
                  <Text style={styles.monthToDateLabel}>month to date</Text>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Information about monthly saved calculation"
                  onPress={() => setShowInfoSheet(true)}
                  hitSlop={8}
                  style={styles.infoBtn}
                >
                  <InfoIcon size={16} color={colors.text} strokeWidth={2.2} />
                </Pressable>
              </View>

              {savingsRate !== null ? (
                <View
                  style={styles.savingsRateChip}
                  accessibilityLabel={`${formatPercentage(savingsRate)} of income saved`}
                >
                  <Text style={styles.savingsRateText} maxFontSizeMultiplier={1.3}>
                    {formatPercentage(savingsRate)} of income saved
                  </Text>
                </View>
              ) : null}
            </View>

            {/* Very large Saved Amount */}
            <View style={styles.savedAmountRow}>
              <Text
                style={[
                  styles.savedAmountText,
                  isNegative ? styles.savedAmountNegative : styles.savedAmountNeutral,
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit={true}
                minimumFontScale={0.5}
              >
                {savedFormatted}
              </Text>
            </View>

            {/* Negative Month: EXACTLY ONE message under the number */}
            {isNegative && deficitMessage ? (
              <View style={styles.deficitPill}>
                <Text style={styles.deficitText}>{deficitMessage}</Text>
              </View>
            ) : null}

            {/* Sub-cards: Income & Spent */}
            <View style={[styles.subCardsRow, layoutMode !== 'normal' && styles.subCardsRowStacked]}>
              {/* Income sub-card */}
              <View style={styles.subCard}>
                <Text style={styles.subCardTitle}>INCOME</Text>
                <Text
                  style={[styles.subCardAmount, styles.incomeAmount]}
                  numberOfLines={1}
                  adjustsFontSizeToFit={true}
                  minimumFontScale={0.7}
                >
                  {incomeFormatted}
                </Text>
                <Text style={styles.subCardCaption}>
                  {incomeCount === 1 ? '1 entry' : `${incomeCount} entries`}
                </Text>
              </View>

              {/* Spent sub-card */}
              <View style={styles.subCard}>
                <Text style={styles.subCardTitle}>SPENT</Text>
                <Text
                  style={[styles.subCardAmount, styles.spentAmount]}
                  numberOfLines={1}
                  adjustsFontSizeToFit={true}
                  minimumFontScale={0.7}
                >
                  {spentFormatted}
                </Text>
                <Text style={styles.subCardCaption}>
                  {income > 0
                    ? `${formatPercentage((spent / income) * 100)} of income`
                    : spentCount === 1
                    ? '1 entry'
                    : `${spentCount} entries`}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* ==================================================================== */}
        {/* c. GOAL CARD(S)                                                      */}
        {/* ==================================================================== */}
        <View style={styles.sectionWrapper}>
          {data?.goals && data.goals.length > 0 ? (
            <>
              {data.goals.map((goal) => {
                const goalState = getGoalCardState(saved, goal.target_amount, goal.name);
                const targetFormatted = formatMoneyDisplay(
                  goal.target_amount,
                  currencyDecimals,
                  currencyCode,
                  { sign: 'never' }
                );
                const savedActualFormatted = formatMoneyDisplay(
                  saved,
                  currencyDecimals,
                  currencyCode,
                  { sign: saved < 0 ? 'always' : 'never' }
                );

                return (
                  <View key={goal.id} style={styles.goalCardWrapper}>
                    <View style={styles.cardShadow} />
                    <View style={styles.cardSurface}>
                      <View style={[styles.goalHeaderRow, layoutMode !== 'normal' && styles.goalHeaderRowStacked]}>
                        <View style={styles.goalTitleGroup}>
                          <Text
                            style={styles.goalName}
                            numberOfLines={2}
                            adjustsFontSizeToFit={true}
                            minimumFontScale={0.8}
                          >
                            {goal.name}
                          </Text>
                          <Text style={styles.goalTarget}>
                            Target: {targetFormatted}
                          </Text>
                        </View>
                        <View
                          style={[
                            styles.goalChip,
                            goalState.isGoalReached && styles.goalChipSuccess,
                          ]}
                          accessibilityLabel={goalState.statusChipText}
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

                      {/* 10-Segment Progress Bar */}
                      <SegmentedProgress
                        progress={goalState.progress}
                        accessibilityLabel={goalState.accessibilityLabel}
                        style={styles.goalProgress}
                      />

                      {/* Real Saved Line: Saved X of Y */}
                      <View style={styles.goalFooterRow}>
                        <Text style={styles.goalSavedLine}>
                          Saved{' '}
                          <Text
                            style={[
                              styles.goalSavedAmount,
                              isNegative && styles.goalSavedNegative,
                            ]}
                          >
                            {savedActualFormatted}
                          </Text>{' '}
                          of {targetFormatted}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })}

              {/* See all link to Goals tab */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="See all savings goals"
                onPress={() => router.push('/(tabs)/goals')}
                style={styles.seeAllGoalsLink}
              >
                <Text style={styles.seeAllGoalsText}>See all goals →</Text>
              </Pressable>
            </>
          ) : (
            /* No goals for this month: "Set a savings goal" card */
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Set a savings goal"
              onPress={() =>
                router.push(`/goals/new?month=${encodeURIComponent(selectedMonth)}` as Href)
              }
              style={styles.emptyGoalWrapper}
            >
              <View style={styles.cardShadow} />
              <View style={[styles.cardSurface, styles.emptyGoalSurface, layoutMode !== 'normal' && styles.emptyGoalSurfaceStacked]}>
                <View style={styles.emptyGoalTextGroup}>
                  <Text style={styles.emptyGoalTitle}>Set a savings goal</Text>
                  <Text style={styles.emptyGoalSubtitle}>
                    Plan your target savings for {monthName}
                  </Text>
                </View>
                <View style={styles.emptyGoalAddBtn}>
                  <Text style={styles.emptyGoalAddBtnText} maxFontSizeMultiplier={1.3}>+ SET GOAL</Text>
                </View>
              </View>
            </Pressable>
          )}
        </View>

        {/* ==================================================================== */}
        {/* d. SPENDING CARD                                                     */}
        {/* ==================================================================== */}
        <View style={styles.sectionWrapper}>
          <View style={styles.cardShadow} />
          <View style={styles.cardSurface}>
            <Text style={styles.cardHeaderTitle}>Spending, last 7 days</Text>

            {/* 7-day BarChart */}
            <BarChart
              items={data?.spending7Days ?? []}
              currencyCode={currencyCode}
              currencyDecimals={currencyDecimals}
              height={140}
            />

            {/* Visible text caption equivalent (PRD 10) */}
            {spendingCaption ? (
              <Text style={styles.chartCaptionText}>{spendingCaption}</Text>
            ) : null}

            {/* Top 3 Expense Category Chips */}
            {data?.topCategories && data.topCategories.length > 0 ? (
              <View style={styles.topCategoriesSection}>
                <Text style={styles.topCategoriesTitle}>TOP SPENDING</Text>
                <View style={styles.topChipsRow}>
                  {data.topCategories.map((cat) => (
                    <View
                      key={cat.categoryId}
                      style={[
                        styles.topCategoryChip,
                        { borderColor: colors.border },
                      ]}
                      accessibilityLabel={`${cat.name} ${cat.percent}%`}
                    >
                      <View
                        style={[
                          styles.catChipDot,
                          { backgroundColor: cat.color || colors.accent },
                        ]}
                      />
                      <Text style={styles.topCategoryChipText} maxFontSizeMultiplier={1.3}>
                        {cat.name} {cat.percent}%
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        </View>

        {/* ==================================================================== */}
        {/* d2. SAVINGS TREND (LAST 6 MONTHS) CARD                               */}
        {/* ==================================================================== */}
        <View style={styles.sectionWrapper}>
          <View style={styles.cardShadow} />
          <View style={styles.cardSurface}>
            <View
              style={[
                styles.recentHeaderRow,
                layoutMode !== 'normal' && styles.recentHeaderRowStacked,
              ]}
            >
              <Text style={styles.cardHeaderTitle}>
                Savings trend, last 6 months
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="See insights"
                onPress={() => router.push('/(tabs)/insights')}
                hitSlop={8}
              >
                <Text style={styles.seeAllRecentText}>See insights →</Text>
              </Pressable>
            </View>

            <LineChart
              items={savings6MonthsItems}
              currencyCode={currencyCode}
              currencyDecimals={currencyDecimals}
              height={110}
              testID="dashboard-savings-trend"
            />
          </View>
        </View>

        {/* ==================================================================== */}
        {/* e. RECENT CARD                                                       */}
        {/* ==================================================================== */}
        <View style={styles.sectionWrapper}>
          <View style={styles.cardShadow} />
          <View style={styles.cardSurface}>
            {/* Header with Title and "See all" link */}
            <View style={[styles.recentHeaderRow, layoutMode !== 'normal' && styles.recentHeaderRowStacked]}>
              <Text style={styles.cardHeaderTitle}>
                {isCurrentMonth ? 'Where did it go today?' : `Where did it go in ${monthName}?`}
              </Text>
              {data?.recent && data.recent.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="See all transactions"
                  onPress={() => router.push('/(tabs)/transactions')}
                  hitSlop={8}
                >
                  <Text style={styles.seeAllRecentText}>SEE ALL →</Text>
                </Pressable>
              ) : null}
            </View>

            {/* Transaction List or Penny Empty State */}
            {data?.recent && data.recent.length > 0 ? (
              <View style={styles.recentListContainer}>
                {data.recent.map((tx, idx) => (
                  <TransactionRowItem
                    key={tx.id}
                    transaction={tx}
                    isLast={idx === data.recent.length - 1}
                    onEdit={(id) => router.push(`/add/${id}`)}
                    onDelete={handleDeleteTransaction}
                    currencySymbol={formatMoneyDisplay(0, currencyDecimals, currencyCode, {
                      sign: 'never',
                    }).replace(/0[.,0]*/, '')}
                    currencyDecimals={currencyDecimals}
                  />
                ))}
              </View>
            ) : (
              /* Month has no transactions: Penny shrug pose */
              <View style={styles.pennyEmptyContainer}>
                <Penny pose="shrug" width={180} height={140} />
                <Text style={styles.pennyEmptyText}>
                  No expenses yet. Suspiciously quiet...
                </Text>
                <Button
                  variant="primary"
                  size="md"
                  title="Add your first one"
                  onPress={() => router.push('/add')}
                  style={styles.addFirstButton}
                />
              </View>
            )}
          </View>
        </View>
      </ScrollView>

      {/* ==================================================================== */}
      {/* Cash Flow Info Sheet / Modal                                         */}
      {/* ==================================================================== */}
      <Modal
        visible={showInfoSheet}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowInfoSheet(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setShowInfoSheet(false)}
        >
          <Pressable style={styles.modalCardWrapper} onPress={(e) => e.stopPropagation()}>
            <View style={styles.modalCardShadow} />
            <View style={styles.modalCardSurface}>
              <ScrollView
                style={styles.modalScrollView}
                contentContainerStyle={styles.modalScrollContent}
                showsVerticalScrollIndicator={false}
              >
                <Text style={styles.modalTitle}>Monthly Cash Flow</Text>
                <Text style={styles.modalBody}>
                  Saved = income minus spent this month. It is your monthly cash flow, not your
                  account balance.
                </Text>
                <Button
                  variant="primary"
                  size="md"
                  title="Got it"
                  onPress={() => setShowInfoSheet(false)}
                  style={styles.modalCloseBtn}
                />
              </ScrollView>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.xs,
  },
  centerContainer: {
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  errorText: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.negative,
    marginBottom: spacing.md,
  },
  retryButton: {
    alignSelf: 'flex-start',
  },

  // Skeleton Styles
  skeletonMonthPill: {
    height: 44,
    backgroundColor: '#E5E5E5',
    borderRadius: radii.full,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  skeletonHeroCard: {
    height: 220,
    backgroundColor: '#E5E5E5',
    borderRadius: radii.md,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  skeletonCard: {
    height: 140,
    backgroundColor: '#E5E5E5',
    borderRadius: radii.md,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },

  // a. Month Selector Pill
  monthSelectorWrapper: {
    position: 'relative',
    marginBottom: spacing.md,
    marginRight: shadowOffsets.sm.width,
  },
  monthPillShadow: {
    position: 'absolute',
    top: shadowOffsets.sm.height,
    left: shadowOffsets.sm.width,
    width: '100%',
    height: '100%',
    backgroundColor: colors.border,
    borderRadius: radii.full,
  },
  monthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.full,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.sm,
  },
  monthArrowBtn: {
    padding: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthArrowDisabled: {
    opacity: 0.35,
  },
  monthCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    flexShrink: 1,
  },
  monthLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },

  // b. HERO CARD
  heroWrapper: {
    position: 'relative',
    marginBottom: spacing.md,
    marginRight: shadowOffsets.default.width,
  },
  heroShadow: {
    position: 'absolute',
    top: shadowOffsets.default.height,
    left: shadowOffsets.default.width,
    width: '100%',
    height: '100%',
    backgroundColor: colors.border,
    borderRadius: radii.md,
  },
  heroSurface: {
    backgroundColor: colors.accent,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    rowGap: spacing.xs + 2,
    columnGap: spacing.xs,
    marginBottom: spacing.xs,
  },
  heroLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'nowrap',
    gap: spacing.xs,
    flexShrink: 1,
  },
  heroSavedLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    color: colors.text,
    letterSpacing: 0.5,
    flexShrink: 1,
  },
  monthToDateLabel: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.xs,
    color: colors.textSecondary,
    backgroundColor: 'rgba(255, 255, 255, 0.6)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radii.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  infoBtn: {
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  savingsRateChip: {
    backgroundColor: colors.positive,
    paddingVertical: 3,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.full,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    alignSelf: 'flex-start',
  },
  savingsRateText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.white,
  },
  savedAmountRow: {
    marginVertical: spacing.xs,
  },
  savedAmountText: {
    fontFamily: fonts.bold,
    fontSize: 40,
    lineHeight: 48,
  },
  savedAmountNeutral: {
    color: colors.text,
  },
  savedAmountNegative: {
    color: colors.negative,
  },
  deficitPill: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    paddingVertical: 4,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radii.full,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    marginVertical: spacing.xs,
  },
  deficitText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.negative,
  },
  subCardsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm + 2,
  },
  subCardsRowStacked: {
    flexDirection: 'column',
    gap: spacing.sm,
  },
  subCard: {
    flex: 1,
    minHeight: 76,
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.sm + 2,
  },
  subCardTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.textSecondary,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  subCardAmount: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.lg,
    lineHeight: lineHeights.lg,
    marginBottom: 2,
  },
  incomeAmount: {
    color: colors.positive,
  },
  spentAmount: {
    color: colors.negative,
  },
  subCardCaption: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.xs,
    color: colors.textSecondary,
    flexWrap: 'wrap',
  },

  // Common Card Wrapper & Surface (for Goals, Spending, Recent)
  sectionWrapper: {
    position: 'relative',
    marginBottom: spacing.md,
    marginRight: shadowOffsets.default.width,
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
  cardSurface: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  cardHeaderTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
  },

  // c. Goals Card
  goalCardWrapper: {
    position: 'relative',
    marginBottom: spacing.sm,
    marginRight: shadowOffsets.default.width,
  },
  goalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    rowGap: spacing.xs,
    marginBottom: spacing.xs,
  },
  goalHeaderRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  goalTitleGroup: {
    flex: 1,
    minWidth: 140,
    marginRight: spacing.sm,
  },
  goalName: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    color: colors.text,
  },
  goalTarget: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  goalChip: {
    backgroundColor: colors.background,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.full,
    paddingVertical: 3,
    paddingHorizontal: spacing.sm,
    alignSelf: 'flex-start',
  },
  goalChipSuccess: {
    backgroundColor: colors.positive,
  },
  goalChipText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.text,
  },
  goalChipTextSuccess: {
    color: colors.white,
  },
  goalProgress: {
    marginVertical: spacing.sm,
  },
  goalFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  goalSavedLine: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.xs,
    color: colors.textSecondary,
  },
  goalSavedAmount: {
    fontFamily: fonts.bold,
    color: colors.text,
  },
  goalSavedNegative: {
    color: colors.negative,
  },
  seeAllGoalsLink: {
    alignSelf: 'flex-end',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  seeAllGoalsText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.text,
    textDecorationLine: 'underline',
  },
  emptyGoalWrapper: {
    position: 'relative',
    marginRight: shadowOffsets.default.width,
  },
  emptyGoalSurface: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.md,
  },
  emptyGoalSurfaceStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  emptyGoalTextGroup: {
    flex: 1,
    marginRight: spacing.sm,
  },
  emptyGoalTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    color: colors.text,
  },
  emptyGoalSubtitle: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    color: colors.textSecondary,
    marginTop: 2,
  },
  emptyGoalAddBtn: {
    backgroundColor: colors.accent,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.full,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm + 2,
  },
  emptyGoalAddBtnText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.text,
  },

  // d. Spending Card
  chartCaptionText: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  topCategoriesSection: {
    marginTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: '#EAEAEA',
    paddingTop: spacing.sm,
  },
  topCategoriesTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.textSecondary,
    letterSpacing: 0.5,
    marginBottom: spacing.xs,
  },
  topChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
    rowGap: spacing.xs + 2,
  },
  topCategoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderRadius: radii.full,
    paddingVertical: 4,
    paddingHorizontal: spacing.sm + 2,
    gap: spacing.xs,
    maxWidth: '100%',
  },
  catChipDot: {
    width: 8,
    height: 8,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  topCategoryChipText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.text,
    flexShrink: 1,
  },

  // e. Recent Card
  recentHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    rowGap: spacing.xs,
    marginBottom: spacing.xs,
  },
  recentHeaderRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  seeAllRecentText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.text,
    letterSpacing: 0.5,
  },
  recentListContainer: {
    marginTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: '#EAEAEA',
  },
  pennyEmptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg,
  },
  pennyEmptyText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  addFirstButton: {
    minWidth: 180,
  },

  // Modal / Info Sheet
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCardWrapper: {
    position: 'relative',
    width: '100%',
    maxWidth: 340,
    marginRight: shadowOffsets.default.width,
  },
  modalCardShadow: {
    position: 'absolute',
    top: shadowOffsets.default.height,
    left: shadowOffsets.default.width,
    width: '100%',
    height: '100%',
    backgroundColor: colors.border,
    borderRadius: radii.md,
  },
  modalCardSurface: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.lg,
    maxHeight: '80%',
  },
  modalScrollView: {
    maxHeight: 350,
  },
  modalScrollContent: {
    flexGrow: 0,
  },
  modalTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.lg,
    lineHeight: lineHeights.lg,
    color: colors.text,
    marginBottom: spacing.sm,
  },
  modalBody: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.text,
    marginBottom: spacing.lg,
  },
  modalCloseBtn: {
    alignSelf: 'flex-end',
    minWidth: 100,
  },
});

export default DashboardScreen;
