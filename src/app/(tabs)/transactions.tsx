import React, { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  Pressable,
  RefreshControl,
  ScrollView,
} from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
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
  SearchIcon,
  FilterIcon,
  XIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from '@/components/icons';
import { Penny } from '@/components/illustrations';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/hooks/useAuth';
import { useDatabase } from '@/db/DatabaseProvider';
import { useLiveQuery } from '@/db/live';
import { useMonth } from '@/lib/MonthProvider';
import { useLayoutMode } from '@/lib/fontScale';
import { getCurrency } from '@/lib/currencies';
import { formatMinorUnits } from '@/lib/money';
import { getDeficitDisplayMessage } from '@/lib/calculations';
import { runSync } from '@/sync';
import { listCategories } from '@/db/repositories/categories';
import {
  getTransactionTotals,
  getTransactionDayAggregates,
  listTransactionsWithCategory,
  TransactionWithCategoryRow,
} from '@/db/repositories/transactions';
import { CategoryRow, DbLike } from '@/db/types';
import { deleteWithUndo } from '@/lib/transactionActions';
import {
  ActiveFilters,
  TransactionFilterOptions,
  buildActiveFilterChips,
  formatDateGroupHeader,
  hasActiveFilterChips,
  shouldShowDeficitMessage,
  DayGroupAggregate,
  TransactionTotalsResult,
} from '@/lib/transactionsFilters';
import {
  TransactionRowItem,
  TransactionsFilterSheet,
} from '@/components/transaction';

const PAGE_SIZE = 50;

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

interface DateGroup {
  date: string;
  items: TransactionWithCategoryRow[];
}

interface TransactionsQueryResult {
  totals: TransactionTotalsResult;
  dayAggregates: Record<string, DayGroupAggregate>;
  transactions: TransactionWithCategoryRow[];
  allCategories: CategoryRow[];
}

export default function TransactionsScreen() {
  const { db } = useDatabase();
  const layoutMode = useLayoutMode();
  const { user, profile } = useAuth();
  const { showToast } = useToast();
  const toastHandle = useMemo(() => ({ showToast }), [showToast]);

  const {
    selectedMonth,
    canGoNext,
    goToPrevious,
    goToNext,
  } = useMonth();

  // Screen-level filter state (not persisted)
  const [activeFilters, setActiveFilters] = useState<ActiveFilters>({
    type: 'all',
    categoryIds: [],
    minAmount: undefined,
    maxAmount: undefined,
    customDateRange: null,
  });

  // Search input & debounced search
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }
    searchDebounceRef.current = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);

    return () => {
      if (searchDebounceRef.current) {
        clearTimeout(searchDebounceRef.current);
      }
    };
  }, [searchInput]);

  // Pagination state: page multiplier
  const [pageMultiplier, setPageMultiplier] = useState(1);
  const filterKey = `${selectedMonth}_${JSON.stringify(activeFilters)}_${debouncedSearch}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (prevFilterKey !== filterKey) {
    setPrevFilterKey(filterKey);
    setPageMultiplier(1);
  }

  // Filter bottom sheet visibility
  const [isFilterSheetVisible, setIsFilterSheetVisible] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Currency configuration
  const currencyInfo = useMemo(() => {
    const code = profile?.currency || 'USD';
    const found = getCurrency(code);
    return {
      code,
      symbol: found?.symbol || '$',
      decimals: profile?.currency_decimals ?? (found?.decimals ?? 2),
    };
  }, [profile]);

  // Filter options for current view
  const currentFilterOptions = useMemo<TransactionFilterOptions>(() => {
    return {
      ...activeFilters,
      month: selectedMonth,
      search: debouncedSearch,
    };
  }, [activeFilters, selectedMonth, debouncedSearch]);

  // useLiveQuery: queries SQLite directly, re-runs when 'transactions' or 'categories' mutate
  const queryFn = useCallback(
    async (database: DbLike): Promise<TransactionsQueryResult> => {
      const [totals, dayAggregates, transactions, allCategories] =
        await Promise.all([
          getTransactionTotals(database, currentFilterOptions),
          getTransactionDayAggregates(database, currentFilterOptions),
          listTransactionsWithCategory(database, currentFilterOptions, {
            limit: PAGE_SIZE * pageMultiplier,
            offset: 0,
          }),
          listCategories(database, { includeArchived: true }),
        ]);

      return {
        totals,
        dayAggregates,
        transactions,
        allCategories,
      };
    },
    [currentFilterOptions, pageMultiplier]
  );

  const { data, loading, error, refresh } = useLiveQuery<TransactionsQueryResult>(
    ['transactions', 'categories'],
    queryFn,
    [currentFilterOptions, pageMultiplier, selectedMonth]
  );

  const defaultTotals = useMemo<TransactionTotalsResult>(
    () => ({
      income: 0,
      spent: 0,
      net: 0,
      count: 0,
      exceedsMax: false,
    }),
    []
  );
  const totals = data?.totals ?? defaultTotals;

  const defaultDayAggregates = useMemo<Record<string, DayGroupAggregate>>(() => ({}), []);
  const dayAggregates = data?.dayAggregates ?? defaultDayAggregates;

  const defaultTransactions = useMemo<TransactionWithCategoryRow[]>(() => [], []);
  const transactions = data?.transactions ?? defaultTransactions;

  const defaultAllCategories = useMemo<CategoryRow[]>(() => [], []);
  const allCategories = data?.allCategories ?? defaultAllCategories;

  // Categories lookup map
  const categoriesById = useMemo(() => {
    const map: Record<string, { name: string; color: string; icon: string }> = {};
    for (const cat of allCategories) {
      map[cat.id] = { name: cat.name, color: cat.color, icon: cat.icon };
    }
    return map;
  }, [allCategories]);

  // Group transactions by date
  const groups = useMemo<DateGroup[]>(() => {
    const map = new Map<string, TransactionWithCategoryRow[]>();
    for (const tx of transactions) {
      const list = map.get(tx.date);
      if (list) {
        list.push(tx);
      } else {
        map.set(tx.date, [tx]);
      }
    }
    return Array.from(map.entries()).map(([date, items]) => ({
      date,
      items,
    }));
  }, [transactions]);

  // Active filter chips
  const activeChips = useMemo(() => {
    return buildActiveFilterChips({
      filters: activeFilters,
      categoriesById,
      currencySymbol: currencyInfo.symbol,
      decimals: currencyInfo.decimals,
    });
  }, [activeFilters, categoriesById, currencyInfo]);

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (activeFilters.type && activeFilters.type !== 'all') count++;
    if (activeFilters.categoryIds.length > 0) count += activeFilters.categoryIds.length;
    if (activeFilters.minAmount !== undefined || activeFilters.maxAmount !== undefined) count++;
    if (activeFilters.customDateRange?.from || activeFilters.customDateRange?.to) count++;
    return count;
  }, [activeFilters]);

  // Chip removal handlers
  const handleRemoveChip = useCallback((chipId: string) => {
    setActiveFilters((prev) => {
      if (chipId === 'type') {
        return { ...prev, type: 'all' };
      }
      if (chipId.startsWith('category_')) {
        const catId = chipId.replace('category_', '');
        return {
          ...prev,
          categoryIds: prev.categoryIds.filter((id) => id !== catId),
        };
      }
      if (chipId === 'amount') {
        return { ...prev, minAmount: undefined, maxAmount: undefined };
      }
      if (chipId === 'customDateRange') {
        return { ...prev, customDateRange: null };
      }
      return prev;
    });
  }, []);

  const handleClearAllFilters = useCallback(() => {
    setActiveFilters({
      type: 'all',
      categoryIds: [],
      minAmount: undefined,
      maxAmount: undefined,
      customDateRange: null,
    });
  }, []);

  // Row navigation and deletion actions
  const handleEdit = useCallback((id: string) => {
    router.push({
      pathname: '/add/[id]',
      params: { id },
    });
  }, []);

  const handleDelete = useCallback(
    async (tx: TransactionWithCategoryRow) => {
      if (!db) return;
      const formatted = formatMinorUnits(tx.amount, currencyInfo.decimals);
      const isIncome = tx.type === 'income';
      const amountStr = `${isIncome ? '+' : '-'}${currencyInfo.symbol}${formatted}`;
      const title = tx.note?.trim() || tx.category_name;

      await deleteWithUndo(
        db,
        tx.id,
        toastHandle,
        async () => {
          await refresh();
        },
        {
          title,
          amountFormatted: amountStr,
          categoryName: tx.category_name,
        }
      );
    },
    [db, toastHandle, currencyInfo, refresh]
  );

  // Pull to refresh using runSync
  const handlePullToRefresh = useCallback(async () => {
    if (!db || !user?.id) return;
    setIsRefreshing(true);
    try {
      await runSync(db, user.id);
    } catch {
      // Sync engine handles retry logic and status
    } finally {
      setIsRefreshing(false);
      await refresh();
    }
  }, [db, user?.id, refresh]);

  // Infinite scrolling: load more items
  const handleEndReached = useCallback(() => {
    if (transactions.length < totals.count) {
      setPageMultiplier((prev) => prev + 1);
    }
  }, [transactions.length, totals.count]);

  // Month selector label
  const monthSelectorLabel = useMemo(() => {
    if (
      activeFilters.customDateRange &&
      (activeFilters.customDateRange.from || activeFilters.customDateRange.to)
    ) {
      return 'Custom range';
    }
    const [yStr, mStr] = selectedMonth.split('-');
    const mIndex = parseInt(mStr, 10) - 1;
    const monthName = MONTH_NAMES[mIndex] || mStr;
    return `${monthName} ${yStr}`;
  }, [activeFilters.customDateRange, selectedMonth]);

  const isCustomRangeActive = Boolean(
    activeFilters.customDateRange &&
      (activeFilters.customDateRange.from || activeFilters.customDateRange.to)
  );

  const handleClearCustomRange = useCallback(() => {
    setActiveFilters((prev) => ({
      ...prev,
      customDateRange: null,
    }));
  }, []);

  // Check if any filter (including search) is active
  const isAnyFilterActive = useMemo(() => {
    return hasActiveFilterChips(activeFilters) || debouncedSearch.length > 0;
  }, [activeFilters, debouncedSearch]);

  const showDeficitMessage = useMemo(() => {
    return shouldShowDeficitMessage(totals.net, activeFilters, debouncedSearch);
  }, [totals.net, activeFilters, debouncedSearch]);

  // Memoized render item for FlashList
  const renderDateGroup = useCallback(
    ({ item }: { item: DateGroup }) => {
      const headerInfo = formatDateGroupHeader(item.date);
      const agg = dayAggregates[item.date] || {
        count: item.items.length,
        net: 0,
      };

      const dayNet = agg.net;
      const isNetPositive = dayNet >= 0;
      const absNetFormatted = formatMinorUnits(
        Math.abs(dayNet),
        currencyInfo.decimals
      );
      const dayNetStr = `${isNetPositive ? '+' : '-'}${currencyInfo.symbol}${absNetFormatted}`;

      return (
        <View style={styles.groupContainer}>
          {/* Date Group Header */}
          <View style={[styles.groupHeaderRow, layoutMode !== 'normal' && styles.groupHeaderRowStacked]}>
            {/* Tag Badge */}
            <View
              style={[
                styles.groupTag,
                headerInfo.isToday ? styles.groupTagToday : styles.groupTagOther,
              ]}
            >
              <Text
                style={[
                  styles.groupTagText,
                  headerInfo.isToday
                    ? styles.groupTagTextToday
                    : styles.groupTagTextOther,
                ]}
                maxFontSizeMultiplier={1.3}
              >
                {headerInfo.label}
              </Text>
            </View>

            {/* Right Summary: N items • net */}
            <Text style={styles.groupSummaryText} maxFontSizeMultiplier={1.3}>
              {agg.count} {agg.count === 1 ? 'ITEM' : 'ITEMS'} •{' '}
              <Text
                style={
                  isNetPositive
                    ? styles.groupSummaryPositive
                    : styles.groupSummaryNegative
                }
              >
                {dayNetStr}
              </Text>
            </Text>
          </View>

          {/* Group Card with 3px black border & hard shadow */}
          <View style={styles.groupCardWrapper}>
            <View pointerEvents="none" style={styles.groupCardShadow} />
            <View style={styles.groupCardSurface}>
              {item.items.map((tx, idx) => (
                <TransactionRowItem
                  key={tx.id}
                  transaction={tx}
                  isLast={idx === item.items.length - 1}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                  currencySymbol={currencyInfo.symbol}
                  currencyDecimals={currencyInfo.decimals}
                />
              ))}
            </View>
          </View>
        </View>
      );
    },
    [dayAggregates, currencyInfo, handleEdit, handleDelete, layoutMode]
  );

  // List header component containing Title, Search, Chips, and Totals Card
  const listHeader = useMemo(() => {
    return (
      <View style={styles.headerSection}>
        {/* Title row with Month Selector Pill */}
        <View style={[styles.titleRow, layoutMode !== 'normal' && styles.titleRowStacked]}>
          <Text style={styles.titleText}>Transactions</Text>

          {/* Month selector pill */}
          {isCustomRangeActive ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Custom range active. Tap to return to month view."
              onPress={handleClearCustomRange}
              style={styles.monthPill}
            >
              <Text style={styles.monthPillText} maxFontSizeMultiplier={1.3}>{monthSelectorLabel}</Text>
              <View style={styles.monthPillClose}>
                <XIcon size={14} color={colors.text} strokeWidth={2.5} />
              </View>
            </Pressable>
          ) : (
            <View style={styles.monthPill}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous month"
                onPress={goToPrevious}
                hitSlop={8}
                style={styles.monthArrowBtn}
              >
                <ChevronLeftIcon size={16} color={colors.text} strokeWidth={2.5} />
              </Pressable>

              <Text style={styles.monthPillText} maxFontSizeMultiplier={1.3}>{monthSelectorLabel}</Text>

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
                  size={16}
                  color={canGoNext ? colors.text : colors.textMuted}
                  strokeWidth={2.5}
                />
              </Pressable>
            </View>
          )}
        </View>

        {/* Search Field & Filters Button */}
        <View style={[styles.searchRow, layoutMode === 'xlarge' && styles.searchRowStacked]}>
          <View
            style={[
              styles.searchFieldWrapper,
              layoutMode === 'xlarge' && styles.searchFieldWrapperStacked,
            ]}
          >
            <SearchIcon size={18} color={colors.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search notes..."
              placeholderTextColor={colors.textMuted}
              value={searchInput}
              onChangeText={setSearchInput}
              accessibilityLabel="Search notes"
              returnKeyType="search"
            />
            {searchInput.length > 0 ? (
              <Pressable
                onPress={() => setSearchInput('')}
                accessibilityRole="button"
                accessibilityLabel="Clear search input"
                hitSlop={8}
              >
                <XIcon size={16} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Filters, ${activeFiltersCount} active`}
            onPress={() => setIsFilterSheetVisible(true)}
            style={[styles.filtersBtn, layoutMode === 'xlarge' && styles.filtersBtnStacked]}
          >
            <FilterIcon size={16} color={colors.text} strokeWidth={2.2} />
            <Text style={styles.filtersBtnText}>Filters</Text>
            {activeFiltersCount > 0 ? (
              <View style={styles.filterBadge}>
                <Text style={styles.filterBadgeText} maxFontSizeMultiplier={1.3}>{activeFiltersCount}</Text>
              </View>
            ) : null}
          </Pressable>
        </View>

        {/* Active Filter Chips Row */}
        <ScrollView
          horizontal={layoutMode === 'normal'}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.chipsRowContent, layoutMode !== 'normal' && styles.chipsRowContentWrapped]}
          style={[styles.chipsRow, layoutMode !== 'normal' && styles.chipsRowStacked]}
        >
          {activeChips.map((chip) => (
            <View key={chip.id} style={styles.activeChip}>
              <Text style={styles.activeChipText} maxFontSizeMultiplier={1.3} numberOfLines={1}>
                {chip.label}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Remove filter ${chip.label}`}
                onPress={() => handleRemoveChip(chip.id)}
                hitSlop={6}
                style={styles.chipRemoveBtn}
              >
                <XIcon size={12} color={colors.text} strokeWidth={2.5} />
              </Pressable>
            </View>
          ))}

          {/* Dashed "+ Add filter" chip */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add filter"
            onPress={() => setIsFilterSheetVisible(true)}
            style={styles.addFilterChip}
          >
            <Text style={styles.addFilterChipText} maxFontSizeMultiplier={1.3}>+ Add filter</Text>
          </Pressable>

          {/* Clear all button */}
          {activeChips.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear all filters"
              onPress={handleClearAllFilters}
              style={styles.clearAllBtn}
            >
              <Text style={styles.clearAllBtnText}>Clear all</Text>
            </Pressable>
          ) : null}
        </ScrollView>

        {/* Totals Card */}
        <Card
          variant="surface"
          title={isAnyFilterActive ? 'Filtered totals' : 'Monthly Summary'}
          titleStyle={styles.totalsCardTitle}
          style={styles.totalsCard}
        >
          {totals.exceedsMax ? (
            <Text style={styles.totalsErrorText}>
              Totals exceed maximum supported amount.
            </Text>
          ) : (
            <>
              <View style={[styles.totalsRow, layoutMode !== 'normal' && styles.totalsRowStacked]}>
                {/* Income */}
                <View style={[styles.totalsCol, layoutMode !== 'normal' && styles.totalsColStacked]}>
                  <Text style={styles.totalsColLabel}>INCOME</Text>
                  <Text
                    style={[styles.totalsColValue, styles.incomeValue]}
                    numberOfLines={1}
                    adjustsFontSizeToFit={true}
                    minimumFontScale={0.55}
                  >
                    +{currencyInfo.symbol}
                    {formatMinorUnits(totals.income, currencyInfo.decimals)}
                  </Text>
                </View>

                {layoutMode === 'normal' ? (
                  <View style={styles.totalsDivider} />
                ) : (
                  <View style={styles.totalsDividerHorizontal} />
                )}

                {/* Spent */}
                <View style={[styles.totalsCol, layoutMode !== 'normal' && styles.totalsColStacked]}>
                  <Text style={styles.totalsColLabel}>SPENT</Text>
                  <Text
                    style={[styles.totalsColValue, styles.spentValue]}
                    numberOfLines={1}
                    adjustsFontSizeToFit={true}
                    minimumFontScale={0.55}
                  >
                    -{currencyInfo.symbol}
                    {formatMinorUnits(totals.spent, currencyInfo.decimals)}
                  </Text>
                </View>

                {layoutMode === 'normal' ? (
                  <View style={styles.totalsDivider} />
                ) : (
                  <View style={styles.totalsDividerHorizontal} />
                )}

                {/* Net */}
                <View style={[styles.totalsCol, layoutMode !== 'normal' && styles.totalsColStacked]}>
                  <Text style={styles.totalsColLabel}>NET</Text>
                  <Text
                    style={[
                      styles.totalsColValue,
                      totals.net >= 0 ? styles.netPositive : styles.netNegative,
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit={true}
                    minimumFontScale={0.55}
                  >
                    {totals.net >= 0 ? '+' : '-'}
                    {currencyInfo.symbol}
                    {formatMinorUnits(Math.abs(totals.net), currencyInfo.decimals)}
                  </Text>
                </View>
              </View>

              {/* Deficit warning line */}
              {showDeficitMessage ? (
                <View style={styles.deficitLineContainer}>
                  <Text style={styles.deficitLineText}>
                    {getDeficitDisplayMessage(
                      totals.net,
                      currencyInfo.decimals,
                      currencyInfo.symbol
                    )}
                  </Text>
                </View>
              ) : null}
            </>
          )}
        </Card>
      </View>
    );
  }, [
    isCustomRangeActive,
    handleClearCustomRange,
    monthSelectorLabel,
    goToPrevious,
    canGoNext,
    goToNext,
    searchInput,
    activeFiltersCount,
    activeChips,
    handleRemoveChip,
    handleClearAllFilters,
    isAnyFilterActive,
    totals,
    currencyInfo,
    showDeficitMessage,
    layoutMode,
  ]);

  // Loading skeleton state
  if (loading && !data) {
    return (
      <View style={styles.screen}>
        {listHeader}
        <View style={styles.skeletonContainer}>
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <View key={i} style={styles.skeletonRow}>
              <View style={styles.skeletonIcon} />
              <View style={styles.skeletonDetails}>
                <View style={styles.skeletonLineTitle} />
                <View style={styles.skeletonLineSubtitle} />
              </View>
              <View style={styles.skeletonAmount} />
            </View>
          ))}
        </View>
      </View>
    );
  }

  // Error state
  if (error && !data) {
    return (
      <View style={styles.screen}>
        {listHeader}
        <View style={styles.errorContainer}>
          <Text style={styles.errorTitle}>Something went wrong</Text>
          <Text style={styles.errorMessage}>{error.message}</Text>
          <Button
            variant="secondary"
            size="md"
            title="Retry"
            onPress={() => void refresh()}
            style={styles.retryBtn}
          />
        </View>
      </View>
    );
  }

  // Render empty state vs no-matches state
  const renderEmptyComponent = () => {
    // 1. NO MATCHES state (when filters or search are active)
    if (isAnyFilterActive) {
      return (
        <View style={styles.noMatchContainer}>
          <Text style={styles.noMatchTitle}>No matches</Text>
          <Text style={styles.noMatchMessage}>
            Try adjusting your search or filters.
          </Text>
          <Button
            variant="secondary"
            size="md"
            title="Clear filters"
            onPress={() => {
              handleClearAllFilters();
              setSearchInput('');
            }}
            style={styles.clearFiltersBtn}
          />
        </View>
      );
    }

    // 2. EMPTY LEDGER state (no transactions in month and no filters)
    return (
      <View style={styles.emptyContainer}>
        {/* Hard shadow and card */}
        <View style={styles.emptyCardWrapper}>
          <View pointerEvents="none" style={styles.emptyCardShadow} />
          <View style={styles.emptyCardSurface}>
            {/* Tilted Sticker: -3deg */}
            <View style={styles.emptyStickerWrapper}>
              <View style={styles.emptySticker}>
                <Text style={styles.emptyStickerText} maxFontSizeMultiplier={1.3}>★ EMPTY LEDGER ★</Text>
              </View>
            </View>

            {/* Penny Mascot Shrug pose inside bordered frame matching transactions-empty.png */}
            <View style={styles.pennyBox}>
              <Penny pose="shrug" width={140} height={112} />
            </View>

            {/* Title & Line */}
            <Text style={styles.emptyTitle}>No expenses yet.</Text>
            <Text style={styles.emptySubtitle}>
              Suspiciously quiet... Did you really spend {currencyInfo.symbol}0, or are crumpled receipts hiding in your pocket?
            </Text>

            {/* Yellow "Add your first one" button */}
            <Button
              variant="primary"
              size="md"
              title="Add your first one"
              onPress={() => router.push('/add')}
              style={styles.emptyAddBtn}
            />
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <FlashList
        data={groups}
        renderItem={renderDateGroup}
        keyExtractor={(item) => item.date}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={renderEmptyComponent}
        onEndReached={handleEndReached}
        onEndReachedThreshold={0.5}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={handlePullToRefresh}
            tintColor={colors.border}
            colors={[colors.accent]}
          />
        }
      />

      {/* Filter Bottom Sheet */}
      <TransactionsFilterSheet
        visible={isFilterSheetVisible}
        onClose={() => setIsFilterSheetVisible(false)}
        activeFilters={activeFilters}
        onApply={(newFilters) => setActiveFilters(newFilters)}
        currencyCode={currencyInfo.code}
        currencyDecimals={currencyInfo.decimals}
        categories={allCategories}
        currentMonth={selectedMonth}
        db={db}
        search={debouncedSearch}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  listContent: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.xxl,
  },
  headerSection: {
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    gap: spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.xs,
  },
  titleRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  titleText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes['2xl'], // 24px
    lineHeight: lineHeights['2xl'],
    color: colors.text,
    flexShrink: 1,
  },
  monthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.full,
    minHeight: 48,
    maxWidth: '100%',
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm + 2,
  },
  monthPillText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.text,
    letterSpacing: 0.5,
    flexShrink: 1,
  },
  monthArrowBtn: {
    minWidth: 44,
    minHeight: 44,
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthArrowDisabled: {
    opacity: 0.3,
  },
  monthPillClose: {
    marginLeft: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
  },
  searchRowStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  searchFieldWrapper: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    minHeight: 48,
    gap: spacing.xs,
  },
  searchFieldWrapperStacked: {
    flex: 0,
    width: '100%',
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    color: colors.text,
    paddingVertical: spacing.xs,
  },
  filtersBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    minHeight: 48,
    paddingHorizontal: spacing.sm + 2,
    gap: spacing.xs,
  },
  filtersBtnStacked: {
    alignSelf: 'flex-start',
  },
  filtersBtnText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    color: colors.text,
  },
  filterBadge: {
    width: 20,
    height: 20,
    borderRadius: radii.full,
    backgroundColor: colors.accent,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 2,
  },
  filterBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.text,
  },
  chipsRow: {
    flexGrow: 0,
  },
  chipsRowStacked: {
    flexGrow: 1,
  },
  chipsRowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  chipsRowContentWrapped: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.accent,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.full,
    paddingVertical: spacing.xs - 2,
    paddingHorizontal: spacing.sm,
    minHeight: 32,
  },
  activeChipText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.text,
    flexShrink: 1,
  },
  chipRemoveBtn: {
    minWidth: 28,
    minHeight: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addFilterChip: {
    minHeight: 36,
    justifyContent: 'center',
    borderWidth: borderWidths.regular,
    borderStyle: 'dashed',
    borderColor: colors.border,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
    paddingVertical: spacing.xs - 2,
    paddingHorizontal: spacing.sm,
  },
  addFilterChipText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.text,
  },
  clearAllBtn: {
    minHeight: 36,
    justifyContent: 'center',
    paddingVertical: spacing.xs - 2,
    paddingHorizontal: spacing.xs,
  },
  clearAllBtnText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.negative,
    textDecorationLine: 'underline',
  },
  totalsCard: {
    marginRight: shadowOffsets.default.width,
    marginBottom: spacing.xs,
  },
  totalsCardTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  totalsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  totalsRowStacked: {
    flexDirection: 'column',
    gap: spacing.sm,
    alignItems: 'stretch',
  },
  totalsCol: {
    flex: 1,
    alignItems: 'center',
  },
  totalsColStacked: {
    flex: 0,
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
    minHeight: 28,
    gap: spacing.xs,
  },
  totalsColLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    letterSpacing: 0.8,
    color: colors.textSecondary,
    marginBottom: 4,
    flexShrink: 1,
  },
  totalsColValue: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
  },
  incomeValue: {
    color: colors.positive,
  },
  spentValue: {
    color: colors.negative,
  },
  netPositive: {
    color: colors.positive,
  },
  netNegative: {
    color: colors.negative,
  },
  totalsDivider: {
    width: 1,
    height: 36,
    backgroundColor: '#E5E5E5',
  },
  totalsDividerHorizontal: {
    width: '100%',
    height: 1,
    backgroundColor: '#E5E5E5',
    marginVertical: 2,
  },
  deficitLineContainer: {
    marginTop: spacing.sm,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: '#FEE2E2',
    alignItems: 'center',
  },
  deficitLineText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.negative,
    flexShrink: 1,
    textAlign: 'center',
  },
  totalsErrorText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    color: colors.negative,
    textAlign: 'center',
    paddingVertical: spacing.sm,
  },
  groupContainer: {
    marginBottom: spacing.md,
  },
  groupHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
    paddingHorizontal: 2,
  },
  groupHeaderRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  groupTag: {
    borderRadius: radii.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  groupTagToday: {
    backgroundColor: colors.text,
  },
  groupTagOther: {
    backgroundColor: '#E4E4E7',
  },
  groupTagText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    letterSpacing: 0.5,
    flexShrink: 1,
  },
  groupTagTextToday: {
    color: colors.white,
  },
  groupTagTextOther: {
    color: colors.text,
  },
  groupSummaryText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    color: colors.textSecondary,
    letterSpacing: 0.5,
    flexShrink: 1,
  },
  groupSummaryPositive: {
    color: colors.positive,
  },
  groupSummaryNegative: {
    color: colors.negative,
  },
  groupCardWrapper: {
    position: 'relative',
    marginRight: shadowOffsets.default.width,
    marginBottom: shadowOffsets.default.height,
  },
  groupCardShadow: {
    position: 'absolute',
    top: shadowOffsets.default.height,
    left: shadowOffsets.default.width,
    width: '100%',
    height: '100%',
    backgroundColor: colors.border,
    borderRadius: radii.md,
  },
  groupCardSurface: {
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  emptyContainer: {
    paddingVertical: spacing.lg,
  },
  emptyCardWrapper: {
    position: 'relative',
    marginRight: shadowOffsets.default.width,
    marginBottom: shadowOffsets.default.height,
  },
  emptyCardShadow: {
    position: 'absolute',
    top: shadowOffsets.default.height,
    left: shadowOffsets.default.width,
    width: '100%',
    height: '100%',
    backgroundColor: colors.border,
    borderRadius: radii.md,
  },
  emptyCardSurface: {
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  emptyStickerWrapper: {
    transform: [{ rotate: '-3deg' }],
    marginBottom: spacing.md,
  },
  emptySticker: {
    backgroundColor: colors.accent,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    paddingVertical: 4,
    paddingHorizontal: spacing.md,
    borderRadius: radii.sm,
  },
  emptyStickerText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.text,
    letterSpacing: 1.2,
  },
  pennyBox: {
    width: 150,
    height: 130,
    backgroundColor: '#F5F2EB',
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: spacing.sm,
  },
  emptyTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xl,
    lineHeight: lineHeights.xl,
    color: colors.text,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  emptySubtitle: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: spacing.xs,
    marginBottom: spacing.lg,
    maxWidth: '100%',
  },
  emptyAddBtn: {
    minWidth: 200,
  },
  noMatchContainer: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    marginVertical: spacing.md,
    marginRight: shadowOffsets.default.width,
  },
  noMatchTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.lg,
    color: colors.text,
  },
  noMatchMessage: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.sm,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  clearFiltersBtn: {
    marginTop: spacing.md,
  },
  skeletonContainer: {
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: '#E4E4E7',
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.md,
  },
  skeletonIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: '#E4E4E7',
  },
  skeletonDetails: {
    flex: 1,
    gap: 6,
  },
  skeletonLineTitle: {
    height: 14,
    width: '60%',
    backgroundColor: '#E4E4E7',
    borderRadius: 4,
  },
  skeletonLineSubtitle: {
    height: 10,
    width: '35%',
    backgroundColor: '#E4E4E7',
    borderRadius: 4,
  },
  skeletonAmount: {
    width: 60,
    height: 16,
    backgroundColor: '#E4E4E7',
    borderRadius: 4,
  },
  errorContainer: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.negative,
    borderRadius: radii.md,
    padding: spacing.lg,
    alignItems: 'center',
    margin: spacing.md,
  },
  errorTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.lg,
    color: colors.negative,
  },
  errorMessage: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.sm,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: spacing.md,
  },
});
