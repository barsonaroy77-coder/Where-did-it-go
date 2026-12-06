import React, { useCallback, useMemo } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Href, Stack, router } from 'expo-router';
import {
  Button,
  CategoryIconBox,
  MonthSelectorPill,
  Penny,
  ScreenHeader,
  SegmentedProgress,
} from '@/components';
import { useDatabase } from '@/db';
import { useLiveQuery } from '@/db/live';
import { BudgetRow, CategoryRow, DbLike } from '@/db/types';
import { listBudgets, spentByCategory } from '@/db/repositories/budgets';
import { listCategories } from '@/db/repositories/categories';
import { getProfile } from '@/db/repositories/profile';
import { useAuth } from '@/hooks/useAuth';
import { buildSortedBudgetList } from '@/lib/budgetForm';
import { useLayoutMode } from '@/lib/fontScale';
import { formatMonthYearLabel } from '@/lib/goalForm';
import { MAX_AMOUNT } from '@/lib/money';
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

interface BudgetsListData {
  budgets: BudgetRow[];
  categories: CategoryRow[];
  spentMap: Record<string, number>;
  currencyCode: string;
  currencyDecimals: number;
}

export default function BudgetsListRoute() {
  const { width: windowWidth } = useWindowDimensions();
  const layoutMode = useLayoutMode();
  const { profile: authProfile } = useAuth();
  const { selectedMonth } = useMonth();
  const { isReady } = useDatabase();

  const queryFn = useCallback(
    async (database: DbLike): Promise<BudgetsListData> => {
      const [budgets, categories, spentMap, localProfile] = await Promise.all([
        listBudgets(database),
        listCategories(database, { includeArchived: true }),
        spentByCategory(database, selectedMonth),
        getProfile(database),
      ]);

      return {
        budgets,
        categories,
        spentMap,
        currencyCode: localProfile?.currency || authProfile?.currency || 'USD',
        currencyDecimals:
          localProfile?.currency_decimals ?? authProfile?.currency_decimals ?? 2,
      };
    },
    [selectedMonth, authProfile]
  );

  const { data, loading, error, refresh } = useLiveQuery<BudgetsListData>(
    ['budgets', 'categories', 'transactions', 'profiles'],
    queryFn,
    [selectedMonth]
  );

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings' as Href);
    }
  };

  const currencyCode = data?.currencyCode ?? authProfile?.currency ?? 'USD';
  const currencyDecimals =
    data?.currencyDecimals ?? authProfile?.currency_decimals ?? 2;

  const sortedResult = useMemo(() => {
    if (!data) {
      return { items: [], exceedsMax: false };
    }
    return buildSortedBudgetList({
      budgets: data.budgets,
      categories: data.categories,
      spentByCategoryMap: data.spentMap,
      currencyCode,
      currencyDecimals,
    });
  }, [data, currencyCode, currencyDecimals]);

  const monthLabel = useMemo(() => formatMonthYearLabel(selectedMonth), [selectedMonth]);
  const pennyWidth = Math.min(180, Math.max(120, Math.round(windowWidth * 0.42)));
  const pennyHeight = Math.round(pennyWidth * (165 / 220));

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          title: 'Budgets',
        }}
      />
      <View style={styles.screen}>
        <ScreenHeader title="Budgets" onBack={handleBack} />

        {(loading || !isReady) && !data ? (
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            <View style={styles.skeletonPill} />
            <View style={styles.skeletonButton} />
            <View style={styles.skeletonCard} />
            <View style={styles.skeletonCard} />
          </ScrollView>
        ) : error || sortedResult.exceedsMax ? (
          <View style={styles.centerState}>
            <View style={styles.cardWrapper}>
              <View pointerEvents="none" style={styles.cardShadow} />
              <View style={styles.stateCardFace}>
                <Text style={styles.stateTitle}>Unable to load budgets</Text>
                <Text style={styles.stateMessage}>
                  {sortedResult.exceedsMax
                    ? `A spending total exceeds the maximum supported safe amount (${MAX_AMOUNT}).`
                    : error?.message || 'An error occurred while loading your budgets.'}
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
        ) : (
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            <MonthSelectorPill />

            <Text style={styles.repeatHint}>
              Budgets repeat every month. Showing spending for {monthLabel}.
            </Text>

            <Button
              variant="primary"
              size="md"
              fullWidth
              title="New budget"
              onPress={() => router.push('/settings/budgets/new' as Href)}
            />

            {sortedResult.items.length === 0 ? (
              <View style={styles.cardWrapper}>
                <View pointerEvents="none" style={styles.cardShadow} />
                <View style={styles.emptyCardFace}>
                  <Penny pose="wallet" width={pennyWidth} height={pennyHeight} />
                  <Text style={styles.emptyTitle}>No budgets yet</Text>
                  <Text style={styles.emptyMessage}>
                    Set monthly spending limits for your expense categories.
                  </Text>
                  <Button
                    variant="primary"
                    size="md"
                    title="Create a budget"
                    onPress={() => router.push('/settings/budgets/new' as Href)}
                  />
                </View>
              </View>
            ) : (
              <View style={styles.list}>
                {sortedResult.items.map((item) => {
                  const {
                    budget,
                    categoryName,
                    categoryIcon,
                    categoryColor,
                    isArchived,
                    display,
                  } = item;

                  const fillColor =
                    display.health === 'over'
                      ? colors.negative
                      : display.health === 'warning'
                      ? colors.accent
                      : colors.positive;

                  return (
                    <Pressable
                      key={budget.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${categoryName}${isArchived ? ', archived' : ''}, ${display.chipText}, spent ${display.spentFormatted} of ${display.limitFormatted}`}
                      accessibilityHint="Edit budget"
                      onPress={() =>
                        router.push(`/settings/budgets/${encodeURIComponent(budget.id)}` as Href)
                      }
                      style={styles.cardWrapper}
                    >
                      <View pointerEvents="none" style={styles.cardShadow} />
                      <View style={styles.budgetCardFace}>
                        <View
                          style={[
                            styles.budgetHeaderRow,
                            layoutMode !== 'normal' && styles.budgetHeaderRowStacked,
                          ]}
                        >
                          <View style={styles.catGroup}>
                            <CategoryIconBox
                              iconName={categoryIcon}
                              color={categoryColor}
                              categoryName={categoryName}
                            />
                            <View style={styles.catTextCol}>
                              <Text style={styles.catName}>{categoryName}</Text>
                              {isArchived ? (
                                <View style={styles.archivedTagBadge}>
                                  <Text
                                    style={styles.archivedTagText}
                                    maxFontSizeMultiplier={1.3}
                                  >
                                    archived
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                          </View>

                          <View
                            style={[
                              styles.statusChip,
                              display.health === 'warning' && styles.statusChipWarning,
                              display.health === 'over' && styles.statusChipOver,
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusChipText,
                                display.health === 'over' && styles.statusChipTextOver,
                              ]}
                              maxFontSizeMultiplier={1.3}
                            >
                              {display.chipText}
                            </Text>
                          </View>
                        </View>

                        <SegmentedProgress
                          progress={display.progress}
                          fillColor={fillColor}
                          accessibilityLabel={display.progressAccessibilityLabel}
                        />

                        <Text style={styles.spentText}>
                          Spent {display.spentFormatted} of {display.limitFormatted}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </ScrollView>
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
  scroll: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  repeatHint: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    flexShrink: 1,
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
  emptyTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.lg,
    lineHeight: lineHeights.lg,
    color: colors.text,
    textAlign: 'center',
    flexShrink: 1,
  },
  emptyMessage: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    flexShrink: 1,
  },
  list: {
    gap: spacing.xs,
  },
  budgetCardFace: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
    minHeight: 48,
  },
  budgetHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  budgetHeaderRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  catGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 1,
  },
  catTextCol: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
    flexShrink: 1,
  },
  catName: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  archivedTagBadge: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.full,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 1,
  },
  archivedTagText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
  },
  statusChip: {
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  statusChipWarning: {
    backgroundColor: colors.accent,
  },
  statusChipOver: {
    backgroundColor: colors.negative,
  },
  statusChipText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.text,
  },
  statusChipTextOver: {
    color: colors.white,
  },
  spentText: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    flexShrink: 1,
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
    minHeight: 120,
    backgroundColor: '#E5E0D5',
    borderRadius: radii.md,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
  },
});
