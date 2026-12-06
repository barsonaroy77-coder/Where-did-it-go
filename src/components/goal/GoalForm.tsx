import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { usePreventRemove } from 'expo-router';
import { useDatabase } from '@/db';
import { useLiveQuery } from '@/db/live';
import { DbLike, GoalRow } from '@/db/types';
import { createGoal, softDeleteGoal, updateGoal } from '@/db/repositories/goals';
import { monthTotals, MonthTotalsResult } from '@/db/repositories/transactions';
import { getProfile } from '@/db/repositories/profile';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SegmentedProgress } from '@/components/SegmentedProgress';
import { useToast } from '@/components/Toast';
import { ChevronLeftIcon, ChevronRightIcon } from '@/components/icons';
import { getGoalCardState } from '@/lib/calculations';
import { firstOfMonth, todayLocal } from '@/lib/dates';
import { useLayoutMode } from '@/lib/fontScale';
import {
  GOAL_MAX_NAME_LENGTH,
  formatMonthYearLabel,
  formatShortMonthYear,
  getGoalMonthBounds,
  getGoalPickerMonths,
  getInitialGoalPickerStart,
  isGoalMonthInRange,
  sanitizeAmountTextInput,
  shiftGoalPickerWindow,
  validateGoalForm,
} from '@/lib/goalForm';
import { formatMinorUnits, formatMoneyDisplay } from '@/lib/money';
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

export interface GoalFormProps {
  mode: 'create' | 'edit';
  initialGoal?: GoalRow;
  defaultMonth: string;
  onLeavingChange?: (isLeaving: boolean) => void;
  onSuccess: () => void;
  onCancel: () => void;
}

interface PreviewMonthData {
  totals: MonthTotalsResult;
  currencyCode: string;
  currencyDecimals: number;
}

export const GoalForm: React.FC<GoalFormProps> = ({
  mode,
  initialGoal,
  defaultMonth,
  onLeavingChange,
  onSuccess,
  onCancel,
}) => {
  const { db } = useDatabase();
  const { profile: authProfile } = useAuth();
  const toast = useToast();
  const layoutMode = useLayoutMode();

  const today = useMemo(() => todayLocal(), []);
  const bounds = useMemo(() => getGoalMonthBounds(today), [today]);

  const initialCurrencyCode = authProfile?.currency ?? 'USD';
  const initialDecimals = authProfile?.currency_decimals ?? 2;

  const resolvedDefaultMonth = useMemo(() => {
    if (initialGoal) {
      return initialGoal.month;
    }
    try {
      const normalized = firstOfMonth(defaultMonth);
      return isGoalMonthInRange(normalized, today) ? normalized : bounds.currentMonth;
    } catch {
      return bounds.currentMonth;
    }
  }, [initialGoal, defaultMonth, today, bounds.currentMonth]);

  const [name, setName] = useState<string>(initialGoal?.name ?? '');
  const [targetAmountText, setTargetAmountText] = useState<string>(() =>
    initialGoal ? formatMinorUnits(initialGoal.target_amount, initialDecimals) : ''
  );
  const [month, setMonth] = useState<string>(resolvedDefaultMonth);
  const [windowStart, setWindowStart] = useState<string>(() =>
    getInitialGoalPickerStart(resolvedDefaultMonth, today)
  );

  const [nameTouched, setNameTouched] = useState(false);
  const [targetTouched, setTargetTouched] = useState(false);
  const [hasAttemptedSave, setHasAttemptedSave] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<(() => void) | null>(null);

  const isEditing = mode === 'edit' && Boolean(initialGoal);

  // Live preview data for the selected goal month
  const previewQuery = useCallback(
    async (database: DbLike): Promise<PreviewMonthData> => {
      const [totals, localProfile] = await Promise.all([
        monthTotals(database, month),
        getProfile(database),
      ]);
      return {
        totals,
        currencyCode: localProfile?.currency || authProfile?.currency || 'USD',
        currencyDecimals: localProfile?.currency_decimals ?? authProfile?.currency_decimals ?? 2,
      };
    },
    [month, authProfile]
  );

  const { data: previewData } = useLiveQuery<PreviewMonthData>(
    ['transactions', 'profiles'],
    previewQuery,
    [month]
  );

  const currencyCode = previewData?.currencyCode ?? initialCurrencyCode;
  const decimals = previewData?.currencyDecimals ?? initialDecimals;

  const hasUnsavedChanges = useMemo(() => {
    if (mode === 'create') {
      return (
        name.trim() !== '' ||
        targetAmountText.trim() !== '' ||
        month !== resolvedDefaultMonth
      );
    }
    if (!initialGoal) return false;
    const initialTargetStr = formatMinorUnits(initialGoal.target_amount, decimals);
    return (
      name.trim() !== initialGoal.name.trim() ||
      targetAmountText.trim() !== initialTargetStr ||
      month !== initialGoal.month
    );
  }, [mode, name, targetAmountText, month, resolvedDefaultMonth, initialGoal, decimals]);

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
      validateGoalForm(
        {
          name,
          targetAmountText,
          month,
          decimals,
        },
        {
          referenceDate: today,
          allowedExistingMonth: isEditing ? initialGoal?.month : undefined,
        }
      ),
    [name, targetAmountText, month, decimals, today, isEditing, initialGoal?.month]
  );

  const showNameError =
    Boolean(validation.errors.name) &&
    (name.trim().length > GOAL_MAX_NAME_LENGTH || nameTouched || hasAttemptedSave);
  const nameErrorMessage = showNameError ? validation.errors.name : undefined;

  const showTargetError =
    Boolean(validation.errors.targetAmount) && (targetTouched || hasAttemptedSave);
  const targetErrorMessage = showTargetError ? validation.errors.targetAmount : undefined;

  const isBusy = isSubmitting || isDeleting;
  const isSaveDisabled = !validation.isValid || isBusy;

  const pickerMonths = useMemo(() => getGoalPickerMonths(windowStart), [windowStart]);
  const maxWindowStart = useMemo(
    () => shiftGoalPickerWindow(bounds.maxMonth, 1, today),
    [bounds.maxMonth, today]
  );
  const canGoPrevYear = windowStart > bounds.minMonth;
  const canGoNextYear = windowStart < maxWindowStart;

  const handlePrevYear = () => {
    if (!canGoPrevYear) return;
    setWindowStart((prev) => shiftGoalPickerWindow(prev, -1, today));
  };

  const handleNextYear = () => {
    if (!canGoNextYear) return;
    setWindowStart((prev) => shiftGoalPickerWindow(prev, 1, today));
  };

  const handleTargetAmountChange = (nextText: string) => {
    const sanitized = sanitizeAmountTextInput(targetAmountText, nextText, decimals);
    setTargetAmountText(sanitized);
    if (!targetTouched) setTargetTouched(true);
  };

  const handleSave = async () => {
    if (isBusy || !db) return;
    setHasAttemptedSave(true);
    setNameTouched(true);
    setTargetTouched(true);

    if (!validation.isValid || validation.targetAmountMinor === null) {
      return;
    }

    setIsSubmitting(true);
    try {
      const trimmedName = name.trim();
      if (mode === 'create') {
        const res = await createGoal(db, {
          name: trimmedName,
          target_amount: validation.targetAmountMinor,
          month,
        });

        if (res.ok) {
          onLeavingChange?.(true);
          toast.showToast({ message: 'Saved', variant: 'success' });
          setPendingLeaveAction(() => onSuccess);
        } else {
          setIsSubmitting(false);
          toast.showToast({ message: res.error || 'Failed to save goal', variant: 'error' });
        }
      } else if (initialGoal) {
        onLeavingChange?.(true);
        const res = await updateGoal(db, initialGoal.id, {
          name: trimmedName,
          target_amount: validation.targetAmountMinor,
          month,
        });

        if (res.ok) {
          toast.showToast({ message: 'Saved', variant: 'success' });
          setPendingLeaveAction(() => onSuccess);
        } else {
          onLeavingChange?.(false);
          setIsSubmitting(false);
          toast.showToast({ message: res.error || 'Failed to save goal', variant: 'error' });
        }
      }
    } catch (err: unknown) {
      onLeavingChange?.(false);
      setIsSubmitting(false);
      const msg = err instanceof Error ? err.message : 'Failed to save goal';
      toast.showToast({ message: msg, variant: 'error' });
    }
  };

  const handleDeletePress = () => {
    if (!db || !initialGoal || isBusy) return;
    Alert.alert(
      'Delete goal',
      `Delete ${initialGoal.name}? This can't be undone.`,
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
              const res = await softDeleteGoal(db, initialGoal.id);
              if (res.ok) {
                toast.showToast({ message: 'Goal deleted', variant: 'success' });
                setPendingLeaveAction(() => onSuccess);
              } else {
                onLeavingChange?.(false);
                setIsDeleting(false);
                toast.showToast({
                  message: res.error || 'Failed to delete goal',
                  variant: 'error',
                });
              }
            } catch {
              onLeavingChange?.(false);
              setIsDeleting(false);
              toast.showToast({ message: 'Failed to delete goal', variant: 'error' });
            }
          },
        },
      ]
    );
  };

  // Live preview metrics
  const previewSaved = previewData?.totals.saved ?? 0;
  const previewExceedsMax = previewData?.totals.exceedsMax ?? false;
  const previewName = name.trim() || 'Goal name';
  const previewTargetMinor = validation.targetAmountMinor ?? 0;
  const previewState = getGoalCardState(previewSaved, previewTargetMinor, previewName);
  const previewTargetFormatted =
    previewTargetMinor > 0
      ? formatMoneyDisplay(previewTargetMinor, decimals, currencyCode, { sign: 'never' })
      : formatMoneyDisplay(0, decimals, currencyCode, { sign: 'never' });
  const previewSavedFormatted = formatMoneyDisplay(previewSaved, decimals, currencyCode, {
    sign: previewSaved < 0 ? 'always' : 'never',
  });
  const isNegativeMonth = previewSaved < 0;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <ScreenHeader
        title={isEditing ? 'Edit goal' : 'New goal'}
        onBack={handleClose}
        backVariant="close"
        backAccessibilityLabel="Close goal form"
      />

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Live Preview Card */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>LIVE PREVIEW ({formatMonthYearLabel(month).toUpperCase()})</Text>
          <View style={styles.previewWrapper}>
            <View pointerEvents="none" style={styles.previewShadow} />
            <View style={styles.previewSurface}>
              <View
                style={[
                  styles.previewHeaderRow,
                  layoutMode !== 'normal' && styles.previewHeaderRowStacked,
                ]}
              >
                <View style={styles.previewTitleGroup}>
                  <Text style={styles.previewGoalName}>{previewName}</Text>
                  <Text style={styles.previewTarget}>Target: {previewTargetFormatted}</Text>
                </View>

                <View
                  style={[
                    styles.previewChip,
                    previewState.isGoalReached && previewTargetMinor > 0 && styles.previewChipSuccess,
                  ]}
                >
                  <Text
                    style={[
                      styles.previewChipText,
                      previewState.isGoalReached &&
                        previewTargetMinor > 0 &&
                        styles.previewChipTextSuccess,
                    ]}
                    maxFontSizeMultiplier={1.3}
                  >
                    {previewTargetMinor > 0 ? previewState.statusChipText : '0% reached'}
                  </Text>
                </View>
              </View>

              <SegmentedProgress
                progress={previewTargetMinor > 0 ? previewState.progress : 0}
                accessibilityLabel={previewState.accessibilityLabel}
              />

              {previewExceedsMax ? (
                <Text accessibilityRole="alert" style={styles.inlineError}>
                  Monthly totals exceed the maximum supported amount.
                </Text>
              ) : (
                <Text style={styles.previewSavedLine}>
                  Saved{' '}
                  <Text style={[styles.previewSavedAmount, isNegativeMonth && styles.negativeAmount]}>
                    {previewSavedFormatted}
                  </Text>{' '}
                  of {previewTargetFormatted}
                </Text>
              )}
            </View>
          </View>
        </View>

        {/* Goal Name Input */}
        <Input
          label="Name"
          value={name}
          onChangeText={(text) => {
            setName(text);
            if (!nameTouched) setNameTouched(true);
          }}
          onBlur={() => setNameTouched(true)}
          placeholder="e.g. Emergency Fund"
          returnKeyType="next"
          error={nameErrorMessage}
          labelRight={
            <Text
              style={[
                styles.charCount,
                name.trim().length > GOAL_MAX_NAME_LENGTH && styles.charCountOver,
              ]}
            >
              {name.trim().length}/{GOAL_MAX_NAME_LENGTH}
            </Text>
          }
          containerStyle={styles.fieldContainer}
        />

        {/* Target Amount Input */}
        <Input
          label="Target amount"
          value={targetAmountText}
          onChangeText={handleTargetAmountChange}
          onBlur={() => setTargetTouched(true)}
          placeholder={decimals > 0 ? '0.00' : '0'}
          keyboardType={decimals > 0 ? 'decimal-pad' : 'number-pad'}
          returnKeyType="done"
          error={targetErrorMessage}
          rightAccessory={
            <Text style={styles.currencyBadge} maxFontSizeMultiplier={1.3}>
              {currencyCode}
            </Text>
          }
          containerStyle={styles.fieldContainer}
        />

        {/* Month Picker (next 12 months + prev/next year arrows) */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>MONTH</Text>

          <View style={styles.yearNavWrapper}>
            <View pointerEvents="none" style={styles.yearNavShadow} />
            <View style={styles.yearNavFace}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Previous year"
                accessibilityState={{ disabled: !canGoPrevYear }}
                disabled={!canGoPrevYear}
                onPress={handlePrevYear}
                hitSlop={8}
                style={({ pressed }) => [
                  styles.yearArrowBtn,
                  !canGoPrevYear && styles.yearArrowDisabled,
                  pressed && canGoPrevYear && styles.yearArrowPressed,
                ]}
              >
                <ChevronLeftIcon
                  size={18}
                  color={canGoPrevYear ? colors.text : colors.textMuted}
                  strokeWidth={2.5}
                />
              </Pressable>

              <Text style={styles.yearRangeLabel}>
                {formatShortMonthYear(pickerMonths[0])} – {formatShortMonthYear(pickerMonths[11])}
              </Text>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Next year"
                accessibilityState={{ disabled: !canGoNextYear }}
                disabled={!canGoNextYear}
                onPress={handleNextYear}
                hitSlop={8}
                style={({ pressed }) => [
                  styles.yearArrowBtn,
                  !canGoNextYear && styles.yearArrowDisabled,
                  pressed && canGoNextYear && styles.yearArrowPressed,
                ]}
              >
                <ChevronRightIcon
                  size={18}
                  color={canGoNextYear ? colors.text : colors.textMuted}
                  strokeWidth={2.5}
                />
              </Pressable>
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.monthChipsRow}
            keyboardShouldPersistTaps="handled"
          >
            {pickerMonths.map((m) => {
              const isSelected = m === month;
              const isAllowed =
                isGoalMonthInRange(m, today) || (isEditing && m === initialGoal?.month);
              return (
                <Chip
                  key={m}
                  label={formatShortMonthYear(m)}
                  selected={isSelected}
                  disabled={!isAllowed}
                  accessibilityLabel={formatMonthYearLabel(m)}
                  contentStyle={styles.monthChipFace}
                  onPress={() => setMonth(m)}
                />
              );
            })}
          </ScrollView>

          <Text style={styles.monthSelectedHint}>
            Selected: {formatMonthYearLabel(month)}
          </Text>

          {validation.errors.month ? (
            <Text accessibilityRole="alert" style={styles.inlineError}>
              {validation.errors.month}
            </Text>
          ) : null}
        </View>

        {/* Save Button */}
        <View style={styles.actionsSection}>
          <Button
            variant="primary"
            size="lg"
            fullWidth
            title={isSubmitting ? 'Saving...' : 'Save'}
            disabled={isSaveDisabled}
            loading={isSubmitting}
            accessibilityLabel={isSubmitting ? 'Saving goal' : 'Save goal'}
            onPress={handleSave}
          />
        </View>

        {/* Edit-mode Delete Button */}
        {isEditing && initialGoal ? (
          <View style={styles.deleteSection}>
            <Button
              variant="danger"
              size="md"
              fullWidth
              title="Delete goal"
              disabled={isBusy}
              loading={isDeleting}
              accessibilityLabel={`Delete ${initialGoal.name}`}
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
  charCount: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
  },
  charCountOver: {
    color: colors.negative,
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
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  previewHeaderRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  previewTitleGroup: {
    flex: 1,
    gap: 2,
    flexShrink: 1,
  },
  previewGoalName: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  previewTarget: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  previewChip: {
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.full,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
  },
  previewChipSuccess: {
    backgroundColor: colors.positive,
  },
  previewChipText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.text,
  },
  previewChipTextSuccess: {
    color: colors.white,
  },
  previewSavedLine: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  previewSavedAmount: {
    fontFamily: fonts.bold,
    color: colors.text,
  },
  negativeAmount: {
    color: colors.negative,
  },
  yearNavWrapper: {
    position: 'relative',
    marginRight: shadowOffsets.sm.width,
    marginBottom: shadowOffsets.sm.height,
  },
  yearNavShadow: {
    position: 'absolute',
    top: shadowOffsets.sm.height,
    left: shadowOffsets.sm.width,
    width: '100%',
    height: '100%',
    backgroundColor: colors.border,
    borderRadius: radii.md,
  },
  yearNavFace: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    minHeight: 48,
    paddingHorizontal: spacing.xs,
  },
  yearArrowBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.sm,
  },
  yearArrowPressed: {
    backgroundColor: colors.background,
  },
  yearArrowDisabled: {
    opacity: 0.35,
  },
  yearRangeLabel: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.text,
    flexShrink: 1,
  },
  monthChipsRow: {
    paddingVertical: spacing.xs,
    gap: spacing.xs,
    alignItems: 'center',
  },
  monthChipFace: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  monthSelectedHint: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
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

export default GoalForm;
