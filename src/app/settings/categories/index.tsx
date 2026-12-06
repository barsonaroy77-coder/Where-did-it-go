import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Href, Stack, router } from 'expo-router';
import {
  Button,
  CategoryIconBox,
  ChevronRightIcon,
  ScreenHeader,
  useToast,
} from '@/components';
import { useDatabase } from '@/db';
import { useLiveQuery } from '@/db/live';
import { CategoryRow, DbLike } from '@/db/types';
import {
  getTransactionCountsByCategory,
  listCategories,
  unarchiveCategory,
} from '@/db/repositories/categories';
import { useAuth } from '@/hooks/useAuth';
import { partitionAndSortCategories } from '@/lib/categoryForm';
import { useLayoutMode } from '@/lib/fontScale';
import { runSync } from '@/sync/engine';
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

interface CategoriesListData {
  categories: CategoryRow[];
  txCounts: Record<string, number>;
}

function formatTransactionCount(count: number): string {
  return count === 1 ? '1 transaction' : `${count} transactions`;
}

export default function CategoriesListScreen() {
  const { db } = useDatabase();
  const { user } = useAuth();
  const { showToast } = useToast();
  const layoutMode = useLayoutMode();

  const [isArchivedExpanded, setIsArchivedExpanded] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const queryFn = useCallback(async (database: DbLike): Promise<CategoriesListData> => {
    const [categories, txCounts] = await Promise.all([
      listCategories(database, { includeArchived: true }),
      getTransactionCountsByCategory(database),
    ]);
    return { categories, txCounts };
  }, []);

  const { data, loading, error, refresh } = useLiveQuery<CategoriesListData>(
    ['categories', 'transactions'],
    queryFn
  );

  const partitioned = useMemo(
    () => partitionAndSortCategories(data?.categories ?? []),
    [data?.categories]
  );

  const txCounts = data?.txCounts ?? {};
  const totalCount =
    partitioned.expense.length + partitioned.income.length + partitioned.archived.length;

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings');
    }
  };

  const handleSyncNow = async () => {
    if (!db || !user?.id || isSyncing) return;
    setIsSyncing(true);
    try {
      const summary = await runSync(db, user.id);
      if (summary.stoppedBecause) {
        showToast({ message: 'Sync could not complete', variant: 'error' });
      } else {
        showToast({ message: 'Sync complete', variant: 'success' });
      }
    } catch {
      showToast({ message: 'Sync failed', variant: 'error' });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRestore = async (cat: CategoryRow) => {
    if (!db || restoringId) return;
    setRestoringId(cat.id);
    try {
      const res = await unarchiveCategory(db, cat.id);
      if (res.ok) {
        showToast({ message: 'Category restored', variant: 'success' });
      } else {
        showToast({ message: res.error || 'Failed to restore category', variant: 'error' });
      }
    } catch {
      showToast({ message: 'Failed to restore category', variant: 'error' });
    } finally {
      setRestoringId(null);
    }
  };

  const handleOpenEdit = (catId: string) => {
    router.push(`/settings/categories/${encodeURIComponent(catId)}` as Href);
  };

  const renderCategorySection = (title: string, items: CategoryRow[], emptyText: string) => {
    return (
      <View style={styles.section}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {title}
        </Text>

        <View style={styles.cardWrapper}>
          <View pointerEvents="none" style={styles.cardShadow} />
          <View style={styles.cardFace}>
            {items.length === 0 ? (
              <View style={styles.emptySectionRow}>
                <Text style={styles.emptySectionText}>{emptyText}</Text>
              </View>
            ) : (
              items.map((cat, idx) => {
                const count = txCounts[cat.id] ?? 0;
                const countLabel = formatTransactionCount(count);
                const isLast = idx === items.length - 1;

                return (
                  <Pressable
                    key={cat.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${cat.name}, ${countLabel}`}
                    accessibilityHint="Edit category"
                    onPress={() => handleOpenEdit(cat.id)}
                    style={({ pressed }) => [
                      styles.row,
                      !isLast && styles.rowDivider,
                      pressed && styles.rowPressed,
                    ]}
                  >
                    <CategoryIconBox
                      iconName={cat.icon}
                      color={cat.color}
                      categoryName={cat.name}
                    />
                    <View style={styles.rowTextCol}>
                      <Text style={styles.rowName}>{cat.name}</Text>
                      <Text style={styles.rowCount}>{countLabel}</Text>
                    </View>
                    <ChevronRightIcon size={18} color={colors.text} strokeWidth={2.2} />
                  </Pressable>
                );
              })
            )}
          </View>
        </View>
      </View>
    );
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          title: 'Categories',
        }}
      />
      <View style={styles.screen}>
        <ScreenHeader title="Categories" onBack={handleBack} />

        {loading && !data ? (
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            <View style={styles.skeletonSection}>
              <View style={styles.skeletonTitle} />
              <View style={styles.cardWrapper}>
                <View pointerEvents="none" style={styles.cardShadow} />
                <View style={styles.cardFace}>
                  {[1, 2, 3, 4].map((i) => (
                    <View
                      key={i}
                      style={[styles.skeletonRow, i < 4 && styles.rowDivider]}
                    >
                      <View style={styles.skeletonIcon} />
                      <View style={styles.skeletonLines}>
                        <View style={styles.skeletonLinePrimary} />
                        <View style={styles.skeletonLineSecondary} />
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            </View>
          </ScrollView>
        ) : error && !data ? (
          <View style={styles.centerState}>
            <View style={styles.cardWrapper}>
              <View pointerEvents="none" style={styles.cardShadow} />
              <View style={styles.stateCardFace}>
                <Text style={styles.stateTitle}>Something went wrong</Text>
                <Text style={styles.stateMessage}>{error.message}</Text>
                <Button
                  variant="secondary"
                  size="md"
                  title="Retry"
                  onPress={() => void refresh()}
                />
              </View>
            </View>
          </View>
        ) : (
          <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
            <Button
              variant="primary"
              size="md"
              fullWidth
              title="New category"
              onPress={() => router.push('/settings/categories/new' as Href)}
            />

            {totalCount === 0 ? (
              <View style={styles.cardWrapper}>
                <View pointerEvents="none" style={styles.cardShadow} />
                <View style={styles.stateCardFace}>
                  <Text style={styles.stateMessage}>
                    Categories appear after your first sync.
                  </Text>
                  <Button
                    variant="secondary"
                    size="md"
                    title="Sync now"
                    loading={isSyncing}
                    disabled={isSyncing}
                    onPress={handleSyncNow}
                  />
                </View>
              </View>
            ) : (
              <>
                {renderCategorySection(
                  'Expense',
                  partitioned.expense,
                  'No active expense categories.'
                )}

                {renderCategorySection(
                  'Income',
                  partitioned.income,
                  'No active income categories.'
                )}

                {partitioned.archived.length > 0 ? (
                  <View style={styles.section}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Archived (${partitioned.archived.length})`}
                      accessibilityState={{ expanded: isArchivedExpanded }}
                      onPress={() => setIsArchivedExpanded((prev) => !prev)}
                      style={({ pressed }) => [
                        styles.archivedToggle,
                        pressed && styles.rowPressed,
                      ]}
                    >
                      <Text style={styles.sectionTitle}>
                        Archived ({partitioned.archived.length})
                      </Text>
                      <View
                        style={{
                          transform: [{ rotate: isArchivedExpanded ? '90deg' : '0deg' }],
                        }}
                      >
                        <ChevronRightIcon size={18} color={colors.text} strokeWidth={2.5} />
                      </View>
                    </Pressable>

                    {isArchivedExpanded ? (
                      <View style={styles.cardWrapper}>
                        <View pointerEvents="none" style={styles.cardShadow} />
                        <View style={styles.cardFace}>
                          {partitioned.archived.map((cat, idx) => {
                            const count = txCounts[cat.id] ?? 0;
                            const countLabel = formatTransactionCount(count);
                            const isLast = idx === partitioned.archived.length - 1;
                            const isRestoringThis = restoringId === cat.id;

                            return (
                              <View
                                key={cat.id}
                                style={[
                                  styles.archivedRow,
                                  layoutMode !== 'normal' && styles.archivedRowStacked,
                                  !isLast && styles.rowDivider,
                                ]}
                              >
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={`${cat.name}, archived, ${countLabel}`}
                                  accessibilityHint="Edit archived category"
                                  onPress={() => handleOpenEdit(cat.id)}
                                  style={({ pressed }) => [
                                    styles.archivedInfoPress,
                                    layoutMode !== 'normal' && styles.archivedInfoPressStacked,
                                    pressed && styles.rowPressed,
                                  ]}
                                >
                                  <CategoryIconBox
                                    iconName={cat.icon}
                                    color={cat.color}
                                    categoryName={cat.name}
                                  />
                                  <View style={styles.rowTextCol}>
                                    <Text style={styles.rowName}>{cat.name}</Text>
                                    <Text style={styles.rowCount}>{countLabel}</Text>
                                  </View>
                                </Pressable>

                                <View
                                  style={
                                    layoutMode !== 'normal'
                                      ? styles.restoreActionStacked
                                      : undefined
                                  }
                                >
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    title="Restore"
                                    loading={isRestoringThis}
                                    disabled={Boolean(restoringId)}
                                    accessibilityLabel={`Restore ${cat.name}`}
                                    onPress={() => void handleRestore(cat)}
                                  />
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </>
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
    gap: spacing.lg,
  },
  section: {
    gap: spacing.sm,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.lg,
    lineHeight: lineHeights.lg,
    color: colors.text,
    flexShrink: 1,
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
    right: -shadowOffsets.default.width,
    bottom: -shadowOffsets.default.height,
    backgroundColor: colors.border,
    borderRadius: radii.md,
  },
  cardFace: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    gap: spacing.sm + 2,
    backgroundColor: colors.surface,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#EAEAEA',
  },
  rowPressed: {
    backgroundColor: colors.background,
  },
  rowTextCol: {
    flex: 1,
    justifyContent: 'center',
    gap: 2,
  },
  rowName: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  rowCount: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  emptySectionRow: {
    padding: spacing.md,
    minHeight: 52,
    justifyContent: 'center',
  },
  emptySectionText: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  archivedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingVertical: spacing.xs,
  },
  archivedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
  archivedRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    paddingRight: 0,
    paddingBottom: spacing.sm + 2,
  },
  archivedInfoPress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingVertical: spacing.sm + 2,
    paddingLeft: spacing.md,
    paddingRight: spacing.sm,
    gap: spacing.sm + 2,
    alignSelf: 'stretch',
  },
  archivedInfoPressStacked: {
    flex: 0,
    width: '100%',
    paddingRight: spacing.md,
  },
  restoreActionStacked: {
    paddingHorizontal: spacing.md,
  },
  centerState: {
    flex: 1,
    padding: spacing.md,
    justifyContent: 'center',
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
  skeletonSection: {
    gap: spacing.sm,
  },
  skeletonTitle: {
    width: 100,
    height: 20,
    borderRadius: radii.sm,
    backgroundColor: '#E5E0D5',
  },
  skeletonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    gap: spacing.sm + 2,
    minHeight: 60,
  },
  skeletonIcon: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: '#E5E0D5',
  },
  skeletonLines: {
    flex: 1,
    gap: 6,
  },
  skeletonLinePrimary: {
    width: '55%',
    height: 16,
    borderRadius: radii.sm,
    backgroundColor: '#E5E0D5',
  },
  skeletonLineSecondary: {
    width: '35%',
    height: 12,
    borderRadius: radii.sm,
    backgroundColor: '#EFECE4',
  },
});
