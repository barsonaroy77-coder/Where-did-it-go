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
  Penny,
  ScreenHeader,
} from '@/components';
import { useDatabase } from '@/db';
import { useLiveQuery } from '@/db/live';
import { CategoryRow, DbLike, RecurringRow } from '@/db/types';
import { listCategories } from '@/db/repositories/categories';
import { getProfile } from '@/db/repositories/profile';
import { listRecurring } from '@/db/repositories/recurring';
import { useAuth } from '@/hooks/useAuth';
import { useLayoutMode } from '@/lib/fontScale';
import { formatMoneyDisplay } from '@/lib/money';
import {
  formatRecurringScheduleSentence,
  sortRecurringRules,
} from '@/lib/recurringForm';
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

interface RecurringListData {
  rules: RecurringRow[];
  categories: CategoryRow[];
  currencyCode: string;
  currencyDecimals: number;
}

export default function RecurringListRoute() {
  const { width: windowWidth } = useWindowDimensions();
  const layoutMode = useLayoutMode();
  const { profile: authProfile } = useAuth();
  const { isReady } = useDatabase();

  const queryFn = useCallback(
    async (database: DbLike): Promise<RecurringListData> => {
      const [rules, categories, localProfile] = await Promise.all([
        listRecurring(database),
        listCategories(database, { includeArchived: true }),
        getProfile(database),
      ]);

      return {
        rules,
        categories,
        currencyCode: localProfile?.currency || authProfile?.currency || 'USD',
        currencyDecimals:
          localProfile?.currency_decimals ?? authProfile?.currency_decimals ?? 2,
      };
    },
    [authProfile]
  );

  const { data, loading, error, refresh } = useLiveQuery<RecurringListData>(
    ['recurring', 'categories', 'profiles'],
    queryFn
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

  const categoryMap = useMemo(() => {
    const map = new Map<string, CategoryRow>();
    for (const cat of data?.categories ?? []) {
      map.set(cat.id, cat);
    }
    return map;
  }, [data?.categories]);

  const sortedRules = useMemo(
    () => sortRecurringRules(data?.rules ?? []),
    [data?.rules]
  );

  const pennyWidth = Math.min(180, Math.max(120, Math.round(windowWidth * 0.42)));
  const pennyHeight = Math.round(pennyWidth * (165 / 220));

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          title: 'Recurring rules',
        }}
      />
      <View style={styles.screen}>
        <ScreenHeader title="Recurring rules" onBack={handleBack} />

        {(loading || !isReady) && !data ? (
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            <View style={styles.skeletonButton} />
            <View style={styles.skeletonCard} />
            <View style={styles.skeletonCard} />
          </ScrollView>
        ) : error && !data ? (
          <View style={styles.centerState}>
            <View style={styles.cardWrapper}>
              <View pointerEvents="none" style={styles.cardShadow} />
              <View style={styles.stateCardFace}>
                <Text style={styles.stateTitle}>Unable to load recurring rules</Text>
                <Text style={styles.stateMessage}>
                  {error.message || 'An error occurred while loading your recurring rules.'}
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
            <Text style={styles.infoLine}>
              Recurring entries are created by the server, so a new rule starts creating entries after it syncs.
            </Text>

            <Button
              variant="primary"
              size="md"
              fullWidth
              title="New recurring rule"
              onPress={() => router.push('/settings/recurring/new' as Href)}
            />

            {sortedRules.length === 0 ? (
              <View style={styles.cardWrapper}>
                <View pointerEvents="none" style={styles.cardShadow} />
                <View style={styles.emptyCardFace}>
                  <Penny pose="wallet" width={pennyWidth} height={pennyHeight} />
                  <Text style={styles.emptyTitle}>No recurring rules yet</Text>
                  <Text style={styles.emptyMessage}>
                    Automate repeating income and bills by adding a recurring rule.
                  </Text>
                  <Button
                    variant="primary"
                    size="md"
                    title="New recurring rule"
                    onPress={() => router.push('/settings/recurring/new' as Href)}
                  />
                </View>
              </View>
            ) : (
              <View style={styles.cardWrapper}>
                <View pointerEvents="none" style={styles.cardShadow} />
                <View style={styles.listCardFace}>
                  {sortedRules.map((rule, idx) => {
                    const cat = categoryMap.get(rule.category_id);
                    const categoryName = cat?.name ?? 'Category';
                    const categoryIcon = cat?.icon ?? '';
                    const categoryColor = cat?.color ?? colors.accent;
                    const primaryTitle = rule.note?.trim() ? rule.note.trim() : categoryName;
                    const scheduleSentence = formatRecurringScheduleSentence(rule);
                    const isIncome = rule.type === 'income';
                    const isPaused = rule.is_active === 0;
                    const isLast = idx === sortedRules.length - 1;

                    const amountStr = formatMoneyDisplay(
                      rule.amount,
                      currencyDecimals,
                      currencyCode,
                      { sign: 'never' }
                    );
                    const displayAmount = `${isIncome ? '+' : '-'}${amountStr}`;

                    return (
                      <Pressable
                        key={rule.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${primaryTitle}, ${displayAmount}, ${scheduleSentence}${isPaused ? ', Paused' : ''}`}
                        accessibilityHint="Edit recurring rule"
                        onPress={() =>
                          router.push(`/settings/recurring/${encodeURIComponent(rule.id)}` as Href)
                        }
                        style={({ pressed }) => [
                          styles.ruleRow,
                          layoutMode !== 'normal' && styles.ruleRowStacked,
                          !isLast && styles.rowDivider,
                          pressed && styles.rowPressed,
                        ]}
                      >
                        <View style={styles.rowLeft}>
                          <CategoryIconBox
                            iconName={categoryIcon}
                            color={categoryColor}
                            categoryName={categoryName}
                          />
                          <View style={styles.rowTextCol}>
                            <View style={styles.titleLine}>
                              <Text style={styles.rowTitle}>{primaryTitle}</Text>
                              {isPaused ? (
                                <View style={styles.pausedBadge}>
                                  <Text
                                    style={styles.pausedBadgeText}
                                    maxFontSizeMultiplier={1.3}
                                  >
                                    Paused
                                  </Text>
                                </View>
                              ) : null}
                            </View>
                            <Text style={styles.rowSchedule}>{scheduleSentence}</Text>
                          </View>
                        </View>

                        <View
                          style={[
                            styles.amountWrap,
                            layoutMode !== 'normal' && styles.amountWrapStacked,
                          ]}
                        >
                          <Text
                            style={[
                              styles.amountText,
                              isIncome ? styles.amountIncome : styles.amountExpense,
                            ]}
                          >
                            {displayAmount}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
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
  infoLine: {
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
  listCardFace: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    overflow: 'hidden',
  },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 64,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
  ruleRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#EAEAEA',
  },
  rowPressed: {
    backgroundColor: colors.background,
  },
  rowLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    flexShrink: 1,
  },
  rowTextCol: {
    flex: 1,
    gap: 2,
    flexShrink: 1,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  rowTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  pausedBadge: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.full,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 1,
  },
  pausedBadgeText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
  },
  rowSchedule: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  amountWrap: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    flexShrink: 0,
  },
  amountWrapStacked: {
    alignItems: 'flex-start',
    paddingLeft: 40 + spacing.sm + 2,
  },
  amountText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
  },
  amountIncome: {
    color: colors.positive,
  },
  amountExpense: {
    color: colors.negative,
  },
  skeletonButton: {
    minHeight: 48,
    backgroundColor: '#E5E0D5',
    borderRadius: radii.md,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
  },
  skeletonCard: {
    minHeight: 96,
    backgroundColor: '#E5E0D5',
    borderRadius: radii.md,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
  },
});
