import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { usePreventRemove } from 'expo-router';
import { useDatabase } from '@/db';
import { useLiveQuery } from '@/db/live';
import { BudgetRow, CategoryRow, DbLike } from '@/db/types';
import {
  createBudget,
  softDeleteBudget,
  spentByCategory,
  updateBudget,
} from '@/db/repositories/budgets';
import { getProfile } from '@/db/repositories/profile';
import { useAuth } from '@/hooks/useAuth';
import { useMonth } from '@/lib/MonthProvider';
import { Button } from '@/components/Button';
import { CategoryIconBox } from '@/components/CategoryIconBox';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SegmentedProgress } from '@/components/SegmentedProgress';
import { useToast } from '@/components/Toast';
import {
  buildBudgetCategoryChips,
  getBudgetDisplayState,
  validateBudgetForm,
} from '@/lib/budgetForm';
import { useLayoutMode } from '@/lib/fontScale';
import { formatMonthYearLabel, sanitizeAmountTextInput } from '@/lib/goalForm';
import { formatMinorUnits } from '@/lib/money';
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

export interface BudgetFormProps {
  mode: 'create' | 'edit';
  initialBudget?: BudgetRow;
  categories: readonly CategoryRow[];
  activeBudgets: readonly BudgetRow[];
  onLeavingChange?: (isLeaving: boolean) => void;
  onSuccess: () => void;
  onCancel: () => void;
}

interface BudgetPreviewContext {
  spentMap: Record<string, number>;
  currencyCode: string;
  currencyDecimals: number;
}

export const BudgetForm: React.FC<BudgetFormProps> = ({
  mode,
  initialBudget,
  categories,
  activeBudgets,
  onLeavingChange,
  onSuccess,
  onCancel,
}) => {
  const { db } = useDatabase();
  const { profile: authProfile } = useAuth();
  const { selectedMonth } = useMonth();
  const toast = useToast();
  const layoutMode = useLayoutMode();

  const initialCurrencyCode = authProfile?.currency ?? 'USD';
  const initialDecimals = authProfile?.currency_decimals ?? 2;

  const categoryChips = useMemo(
    () =>
      buildBudgetCategoryChips({
        mode,
        categories,
        activeBudgets,
        currentBudgetId: initialBudget?.id,
        currentCategoryId: initialBudget?.category_id,
      }),
    [mode, categories, activeBudgets, initialBudget?.id, initialBudget?.category_id]
  );

  const selectableCategoryIds = useMemo(
    () => new Set(categoryChips.map((item) => item.category.id)),
    [categoryChips]
  );

  const [selectedCategoryId, setSelectedCategoryId] = useState<string | undefined>(
    initialBudget?.category_id ?? categoryChips[0]?.category.id
  );
  const categoryId =
    selectedCategoryId && selectableCategoryIds.has(selectedCategoryId)
      ? selectedCategoryId
      : mode === 'create'
      ? categoryChips[0]?.category.id
      : selectedCategoryId;

  const [monthlyLimitText, setMonthlyLimitText] = useState<string>(() =>
    initialBudget ? formatMinorUnits(initialBudget.monthly_limit, initialDecimals) : ''
  );

  const [categoryTouched, setCategoryTouched] = useState(false);
  const [limitTouched, setLimitTouched] = useState(false);
  const [hasAttemptedSave, setHasAttemptedSave] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<(() => void) | null>(null);

  const isEditing = mode === 'edit' && Boolean(initialBudget);

  const previewQuery = useCallback(
    async (database: DbLike): Promise<BudgetPreviewContext> => {
      const [spentMap, localProfile] = await Promise.all([
        spentByCategory(database, selectedMonth),
        getProfile(database),
      ]);
      return {
        spentMap,
        currencyCode: localProfile?.currency || authProfile?.currency || 'USD',
        currencyDecimals: localProfile?.currency_decimals ?? authProfile?.currency_decimals ?? 2,
      };
    },
    [selectedMonth, authProfile]
  );

  const { data: previewContext } = useLiveQuery<BudgetPreviewContext>(
    ['transactions', 'profiles'],
    previewQuery,
    [selectedMonth]
  );

  const currencyCode = previewContext?.currencyCode ?? initialCurrencyCode;
  const decimals = previewContext?.currencyDecimals ?? initialDecimals;

  const hasUnsavedChanges = useMemo(() => {
    if (mode === 'create') {
      return monthlyLimitText.trim() !== '';
    }
    if (!initialBudget) return false;
    const initialLimitStr = formatMinorUnits(initialBudget.monthly_limit, decimals);
    return (
      categoryId !== initialBudget.category_id ||
      monthlyLimitText.trim() !== initialLimitStr
    );
  }, [mode, categoryId, monthlyLimitText, initialBudget, decimals]);

  const confirmDiscard = (proceed: () => void) => {
    Alert.alert(
      'Discard changes?',
      'You have unsaved changes. Are you sure you want to discard them?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Discard',
          style: 'destructive',
          onPress: () => setPendingLeaveAction(() => proceed),
        },
      ]
    );
  };

  usePreventRemove(hasUnsavedChanges && pendingLeaveAction === null, ({ repeat }) => {
    confirmDiscard(repeat);
  });

  useEffect(() => {
    if (pendingLeaveAction) {
      pendingLeaveAction();
    }
  }, [pendingLeaveAction]);

  const handleClose = () => {
    if (hasUnsavedChanges) {
      confirmDiscard(onCancel);
    } else {
      setPendingLeaveAction(() => onCancel);
    }
  };

  const validation = useMemo(
    () =>
      validateBudgetForm(
        {
          categoryId,
          monthlyLimitText,
          decimals,
        },
        selectableCategoryIds
      ),
    [categoryId, monthlyLimitText, decimals, selectableCategoryIds]
  );

  const showCategoryError =
    Boolean(validation.errors.category) && (categoryTouched || hasAttemptedSave);
  const showLimitError =
    Boolean(validation.errors.monthlyLimit) && (limitTouched || hasAttemptedSave);

  const isBusy = isSubmitting || isDeleting;
  const isSaveDisabled = !validation.isValid || isBusy || categoryChips.length === 0;

  const handleLimitChange = (nextText: string) => {
    const sanitized = sanitizeAmountTextInput(monthlyLimitText, nextText, decimals);
    setMonthlyLimitText(sanitized);
    if (!limitTouched) setLimitTouched(true);
  };

  const handleSave = async () => {
    if (isBusy || !db) return;
    setHasAttemptedSave(true);
    setCategoryTouched(true);
    setLimitTouched(true);

    if (!validation.isValid || !categoryId || validation.monthlyLimitMinor === null) {
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'create') {
        const res = await createBudget(db, {
          category_id: categoryId,
          monthly_limit: validation.monthlyLimitMinor,
        });

        if (res.ok) {
          onLeavingChange?.(true);
          toast.showToast({ message: 'Saved', variant: 'success' });
          setPendingLeaveAction(() => onSuccess);
        } else {
          setIsSubmitting(false);
          toast.showToast({ message: res.error || 'Failed to save budget', variant: 'error' });
        }
      } else if (initialBudget) {
        onLeavingChange?.(true);
        const res = await updateBudget(db, initialBudget.id, {
          category_id: categoryId,
          monthly_limit: validation.monthlyLimitMinor,
        });

        if (res.ok) {
          toast.showToast({ message: 'Saved', variant: 'success' });
          setPendingLeaveAction(() => onSuccess);
        } else {
          onLeavingChange?.(false);
          setIsSubmitting(false);
          toast.showToast({ message: res.error || 'Failed to save budget', variant: 'error' });
        }
      }
    } catch (err: unknown) {
      onLeavingChange?.(false);
      setIsSubmitting(false);
      const msg = err instanceof Error ? err.message : 'Failed to save budget';
      toast.showToast({ message: msg, variant: 'error' });
    }
  };

  const selectedChipItem = categoryChips.find((item) => item.category.id === categoryId) ?? null;
  const selectedCategoryName = selectedChipItem?.category.name ?? 'Category';

  const handleDeletePress = () => {
    if (!db || !initialBudget || isBusy) return;
    Alert.alert(
      'Delete budget',
      `Delete ${selectedCategoryName} budget? This can't be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            if (isBusy) return;
            setIsDeleting(true);
            onLeavingChange?.(true);
            try {
              const res = await softDeleteBudget(db, initialBudget.id);
              if (res.ok) {
                toast.showToast({ message: 'Budget deleted', variant: 'success' });
                setPendingLeaveAction(() => onSuccess);
              } else {
                onLeavingChange?.(false);
                setIsDeleting(false);
                toast.showToast({
                  message: res.error || 'Failed to delete budget',
                  variant: 'error',
                });
              }
            } catch {
              onLeavingChange?.(false);
              setIsDeleting(false);
              toast.showToast({ message: 'Failed to delete budget', variant: 'error' });
            }
          },
        },
      ]
    );
  };

  const previewSpent = categoryId ? previewContext?.spentMap[categoryId] ?? 0 : 0;
  const previewLimit = validation.monthlyLimitMinor ?? 0;
  const previewDisplay =
    previewLimit > 0
      ? getBudgetDisplayState(previewSpent, previewLimit, selectedCategoryName, currencyCode, decimals)
      : null;

  const progressFillColor =
    previewDisplay?.health === 'over'
      ? colors.negative
      : previewDisplay?.health === 'warning'
      ? colors.accent
      : colors.positive;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <ScreenHeader
        title={isEditing ? 'Edit budget' : 'New budget'}
        onBack={handleClose}
        backVariant="close"
        backAccessibilityLabel="Close budget form"
      />

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Live Preview Card */}
        {selectedChipItem ? (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>
              PREVIEW ({formatMonthYearLabel(selectedMonth).toUpperCase()})
            </Text>
            <View style={styles.previewWrapper}>
              <View pointerEvents="none" style={styles.previewShadow} />
              <View style={styles.previewSurface}>
                <View
                  style={[
                    styles.previewHeaderRow,
                    layoutMode !== 'normal' && styles.previewHeaderRowStacked,
                  ]}
                >
                  <View style={styles.previewCatGroup}>
                    <CategoryIconBox
                      iconName={selectedChipItem.category.icon}
                      color={selectedChipItem.category.color}
                      categoryName={selectedCategoryName}
                      size={36}
                      iconSize={18}
                    />
                    <View style={styles.previewTitleCol}>
                      <Text style={styles.previewCatName}>{selectedCategoryName}</Text>
                      {selectedChipItem.isArchived ? (
                        <Text style={styles.archivedTag} maxFontSizeMultiplier={1.3}>
                          archived
                        </Text>
                      ) : null}
                    </View>
                  </View>

                  {previewDisplay ? (
                    <View
                      style={[
                        styles.statusChip,
                        previewDisplay.health === 'warning' && styles.statusChipWarning,
                        previewDisplay.health === 'over' && styles.statusChipOver,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusChipText,
                          previewDisplay.health === 'over' && styles.statusChipTextOver,
                        ]}
                        maxFontSizeMultiplier={1.3}
                      >
                        {previewDisplay.chipText}
                      </Text>
                    </View>
                  ) : null}
                </View>

                <SegmentedProgress
                  progress={previewDisplay?.progress ?? 0}
                  fillColor={progressFillColor}
                  accessibilityLabel={
                    previewDisplay?.progressAccessibilityLabel ??
                    `${selectedCategoryName} budget preview`
                  }
                />

                {previewDisplay ? (
                  <Text style={styles.spentLine}>
                    Spent {previewDisplay.spentFormatted} of {previewDisplay.limitFormatted}
                  </Text>
                ) : (
                  <Text style={styles.spentLine}>Enter a monthly limit to preview</Text>
                )}
              </View>
            </View>
          </View>
        ) : null}

        {/* Expense Category Selector */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>EXPENSE CATEGORY</Text>
          {categoryChips.length === 0 ? (
            <View style={styles.emptyNotice}>
              <Text style={styles.emptyNoticeText}>
                All active expense categories already have a budget, or no active expense categories exist.
              </Text>
            </View>
          ) : (
            <View style={styles.chipsWrap}>
              {categoryChips.map(({ category: cat, isArchived }) => {
                const isSelected = categoryId === cat.id;
                return (
                  <Chip
                    key={cat.id}
                    label={isArchived ? `${cat.name} (archived)` : cat.name}
                    selected={isSelected}
                    color={cat.color}
                    contentStyle={styles.categoryChipFace}
                    accessibilityLabel={
                      isArchived ? `${cat.name} category, archived` : `${cat.name} category`
                    }
                    onPress={() => {
                      setSelectedCategoryId(cat.id);
                      if (!categoryTouched) setCategoryTouched(true);
                    }}
                  />
                );
              })}
            </View>
          )}
          {showCategoryError ? (
            <Text accessibilityRole="alert" style={styles.inlineError}>
              {validation.errors.category}
            </Text>
          ) : null}
        </View>

        {/* Monthly Limit Input */}
        <Input
          label="Monthly limit"
          hint="Repeats automatically every month."
          value={monthlyLimitText}
          onChangeText={handleLimitChange}
          onBlur={() => setLimitTouched(true)}
          placeholder={decimals > 0 ? '0.00' : '0'}
          keyboardType={decimals > 0 ? 'decimal-pad' : 'number-pad'}
          returnKeyType="done"
          error={showLimitError ? validation.errors.monthlyLimit : undefined}
          rightAccessory={
            <Text style={styles.currencyBadge} maxFontSizeMultiplier={1.3}>
              {currencyCode}
            </Text>
          }
          containerStyle={styles.fieldContainer}
        />

        {/* Save Button */}
        <View style={styles.actionsSection}>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            title={isSubmitting ? 'Saving...' : 'Save'}
            disabled={isSaveDisabled}
            loading={isSubmitting}
            accessibilityLabel={isSubmitting ? 'Saving budget' : 'Save budget'}
            onPress={handleSave}
          />
        </View>

        {/* Edit-mode Delete Button */}
        {isEditing && initialBudget ? (
          <View style={styles.deleteSection}>
            <Button
              variant="danger"
              size="md"
              fullWidth
              title="Delete budget"
              disabled={isBusy}
              loading={isDeleting}
              accessibilityLabel={`Delete ${selectedCategoryName} budget`}
              onPress={handleDeletePress}
            />
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollArea: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.md,
    paddingBottom: spacing.xxl,
    gap: spacing.md,
  },
  section: {
    gap: spacing.xs,
  },
  sectionLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    letterSpacing: 0.8,
  },
  fieldContainer: {
    marginBottom: 0,
  },
  currencyBadge: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
  },
  previewWrapper: {
    position: 'relative',
    marginRight: shadowOffsets.default.width,
    marginBottom: shadowOffsets.default.height,
  },
  previewShadow: {
    position: 'absolute',
    top: shadowOffsets.default.height,
    left: shadowOffsets.default.width,
    width: '100%',
    height: '100%',
    backgroundColor: colors.border,
    borderRadius: radii.md,
  },
  previewSurface: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  previewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  previewHeaderRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  previewCatGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 1,
  },
  previewTitleCol: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.xs,
  },
  previewCatName: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  archivedTag: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.full,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 1,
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
  spentLine: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  categoryChipFace: {
    minHeight: 48,
  },
  emptyNotice: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  emptyNoticeText: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  inlineError: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.negative,
    marginTop: 2,
    flexShrink: 1,
  },
  actionsSection: {
    marginTop: spacing.sm,
  },
  deleteSection: {
    marginTop: spacing.xs,
  },
});

export default BudgetForm;
