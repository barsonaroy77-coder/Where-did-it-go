import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { usePreventRemove } from 'expo-router';
import { useDatabase } from '@/db';
import { useLiveQuery } from '@/db/live';
import { CategoryRow, DbLike, RecurringFrequency, RecurringRow, TransactionType } from '@/db/types';
import { getProfile } from '@/db/repositories/profile';
import {
  createRecurring,
  softDeleteRecurring,
  updateRecurring,
} from '@/db/repositories/recurring';
import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { Input } from '@/components/Input';
import { ScreenHeader } from '@/components/ScreenHeader';
import { DatePickerSheet } from '@/components/transaction/DatePickerSheet';
import { useToast } from '@/components/Toast';
import { todayLocal } from '@/lib/dates';
import { useLayoutMode } from '@/lib/fontScale';
import { sanitizeAmountTextInput } from '@/lib/goalForm';
import { formatMinorUnits } from '@/lib/money';
import {
  RECURRING_FREQUENCY_OPTIONS,
  buildRecurringCategoryChips,
  computeAnchorDay,
  countPastStartOccurrences,
  getDeviceTimezone,
  getRecurringStartDateBounds,
  toCanonicalFrequencyChip,
  validateRecurringForm,
} from '@/lib/recurringForm';
import { MAX_NOTE_LENGTH } from '@/lib/validation';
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

export interface RecurringFormProps {
  mode: 'create' | 'edit';
  initialRule?: RecurringRow;
  categories: readonly CategoryRow[];
  onLeavingChange?: (isLeaving: boolean) => void;
  onSuccess: () => void;
  onCancel: () => void;
}

interface ProfileCurrencyContext {
  currencyCode: string;
  currencyDecimals: number;
}

export const RecurringForm: React.FC<RecurringFormProps> = ({
  mode,
  initialRule,
  categories,
  onLeavingChange,
  onSuccess,
  onCancel,
}) => {
  const { db } = useDatabase();
  const { profile: authProfile } = useAuth();
  const toast = useToast();
  const layoutMode = useLayoutMode();

  const isEditing = mode === 'edit' && Boolean(initialRule);
  const today = useMemo(() => todayLocal(), []);
  const startDateBounds = useMemo(() => getRecurringStartDateBounds(today), [today]);

  const initialCurrencyCode = authProfile?.currency ?? 'USD';
  const initialDecimals = authProfile?.currency_decimals ?? 2;

  const profileQuery = useCallback(
    async (database: DbLike): Promise<ProfileCurrencyContext> => {
      const localProfile = await getProfile(database);
      return {
        currencyCode: localProfile?.currency || authProfile?.currency || 'USD',
        currencyDecimals: localProfile?.currency_decimals ?? authProfile?.currency_decimals ?? 2,
      };
    },
    [authProfile]
  );

  const { data: profileCtx } = useLiveQuery<ProfileCurrencyContext>(
    ['profiles'],
    profileQuery
  );

  const currencyCode = profileCtx?.currencyCode ?? initialCurrencyCode;
  const decimals = profileCtx?.currencyDecimals ?? initialDecimals;

  const [type, setType] = useState<TransactionType>(initialRule?.type ?? 'expense');
  const [amountText, setAmountText] = useState<string>(() =>
    initialRule ? formatMinorUnits(initialRule.amount, initialDecimals) : ''
  );

  const categoryChips = useMemo(
    () =>
      buildRecurringCategoryChips({
        mode,
        type,
        categories,
        currentCategoryId: initialRule?.category_id,
      }),
    [mode, type, categories, initialRule?.category_id]
  );

  const [selectedCategoryId, setSelectedCategoryId] = useState<string | undefined>(
    initialRule?.category_id ?? categoryChips[0]?.category.id
  );

  const categoryId = useMemo(() => {
    if (selectedCategoryId && categoryChips.some((c) => c.category.id === selectedCategoryId)) {
      return selectedCategoryId;
    }
    return mode === 'create' ? categoryChips[0]?.category.id : selectedCategoryId;
  }, [selectedCategoryId, categoryChips, mode]);

  const [note, setNote] = useState<string>(initialRule?.note ?? '');
  const [frequency, setFrequency] = useState<RecurringFrequency>(() =>
    initialRule ? toCanonicalFrequencyChip(initialRule.frequency) : 'monthly'
  );
  const [startDate, setStartDate] = useState<string>(initialRule?.start_date ?? today);
  const [isActive, setIsActive] = useState<boolean>(
    initialRule ? initialRule.is_active === 1 : true
  );
  const [scheduleTimezone] = useState<string>(
    () => initialRule?.schedule_timezone || getDeviceTimezone()
  );

  const [showDatePicker, setShowDatePicker] = useState(false);
  const [amountTouched, setAmountTouched] = useState(false);
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [noteTouched, setNoteTouched] = useState(false);
  const [hasAttemptedSave, setHasAttemptedSave] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<(() => void) | null>(null);

  const hasUnsavedChanges = useMemo(() => {
    if (mode === 'create') {
      return (
        amountText.trim() !== '' ||
        note.trim() !== '' ||
        type !== 'expense' ||
        frequency !== 'monthly' ||
        startDate !== today ||
        !isActive
      );
    }
    if (!initialRule) return false;
    const initialAmountStr = formatMinorUnits(initialRule.amount, decimals);
    return (
      amountText.trim() !== initialAmountStr ||
      categoryId !== initialRule.category_id ||
      note.trim() !== (initialRule.note ?? '').trim() ||
      frequency !== toCanonicalFrequencyChip(initialRule.frequency) ||
      isActive !== (initialRule.is_active === 1)
    );
  }, [
    mode,
    amountText,
    note,
    type,
    frequency,
    startDate,
    today,
    isActive,
    initialRule,
    decimals,
    categoryId,
  ]);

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
      validateRecurringForm(
        {
          type,
          amountText,
          categoryId,
          note,
          frequency,
          startDate,
          decimals,
        },
        categories,
        {
          mode,
          today,
          allowedExistingCategoryId: initialRule?.category_id,
          allowedExistingStartDate: initialRule?.start_date,
        }
      ),
    [
      type,
      amountText,
      categoryId,
      note,
      frequency,
      startDate,
      decimals,
      categories,
      mode,
      today,
      initialRule?.category_id,
      initialRule?.start_date,
    ]
  );

  const showAmountError =
    Boolean(validation.errors.amount) && (amountTouched || hasAttemptedSave);
  const showCategoryError =
    Boolean(validation.errors.category) && (categoryTouched || hasAttemptedSave);
  const showNoteError =
    Boolean(validation.errors.note) && (noteTouched || hasAttemptedSave);

  const isBusy = isSubmitting || isDeleting;
  const isSaveDisabled = !validation.isValid || isBusy;

  const isPastStart = !isEditing && startDate < today;
  const pastOccurrences = useMemo(() => {
    if (!isPastStart || !validation.normalizedFrequency || validation.anchorDay === null) {
      return null;
    }
    return countPastStartOccurrences(
      startDate,
      validation.normalizedFrequency,
      validation.anchorDay,
      today
    );
  }, [isPastStart, startDate, validation.normalizedFrequency, validation.anchorDay, today]);

  const handleAmountChange = (nextText: string) => {
    const sanitized = sanitizeAmountTextInput(amountText, nextText, decimals);
    setAmountText(sanitized);
    if (!amountTouched) setAmountTouched(true);
  };

  const handleTypeSelect = (nextType: TransactionType) => {
    if (isEditing || nextType === type) return;
    setType(nextType);
    const nextCats = buildRecurringCategoryChips({
      mode: 'create',
      type: nextType,
      categories,
    });
    setSelectedCategoryId(nextCats[0]?.category.id);
  };

  const handleSave = async () => {
    if (isBusy || !db) return;
    setHasAttemptedSave(true);
    setAmountTouched(true);
    setCategoryTouched(true);
    setNoteTouched(true);

    if (
      !validation.isValid ||
      validation.amountMinor === null ||
      !categoryId ||
      !validation.normalizedFrequency ||
      validation.anchorDay === null
    ) {
      return;
    }

    setIsSubmitting(true);
    try {
      const normalizedFreq = validation.normalizedFrequency;
      const anchorDay = computeAnchorDay(normalizedFreq, startDate);
      const trimmedNote = note.trim() || null;

      if (mode === 'create') {
        const res = await createRecurring(db, {
          type,
          amount: validation.amountMinor,
          category_id: categoryId,
          note: trimmedNote,
          frequency: normalizedFreq,
          start_date: startDate,
          next_date: startDate,
          schedule_timezone: scheduleTimezone,
          anchor_day: anchorDay,
          is_active: isActive,
        });

        if (res.ok) {
          onLeavingChange?.(true);
          toast.showToast({ message: 'Saved', variant: 'success' });
          setPendingLeaveAction(() => onSuccess);
        } else {
          setIsSubmitting(false);
          toast.showToast({ message: res.error || 'Failed to save rule', variant: 'error' });
        }
      } else if (initialRule) {
        onLeavingChange?.(true);
        const res = await updateRecurring(db, initialRule.id, {
          amount: validation.amountMinor,
          category_id: categoryId,
          note: trimmedNote,
          frequency: normalizedFreq,
          anchor_day: computeAnchorDay(normalizedFreq, initialRule.start_date),
          is_active: isActive,
        });

        if (res.ok) {
          toast.showToast({ message: 'Saved', variant: 'success' });
          setPendingLeaveAction(() => onSuccess);
        } else {
          onLeavingChange?.(false);
          setIsSubmitting(false);
          toast.showToast({ message: res.error || 'Failed to save rule', variant: 'error' });
        }
      }
    } catch (err: unknown) {
      onLeavingChange?.(false);
      setIsSubmitting(false);
      const msg = err instanceof Error ? err.message : 'Failed to save rule';
      toast.showToast({ message: msg, variant: 'error' });
    }
  };

  const handleDeletePress = () => {
    if (!db || !initialRule || isBusy) return;
    Alert.alert(
      'Delete rule',
      'Delete this rule? Entries already created stay.',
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
              const res = await softDeleteRecurring(db, initialRule.id);
              if (res.ok) {
                toast.showToast({ message: 'Rule deleted', variant: 'success' });
                setPendingLeaveAction(() => onSuccess);
              } else {
                onLeavingChange?.(false);
                setIsDeleting(false);
                toast.showToast({
                  message: res.error || 'Failed to delete rule',
                  variant: 'error',
                });
              }
            } catch {
              onLeavingChange?.(false);
              setIsDeleting(false);
              toast.showToast({ message: 'Failed to delete rule', variant: 'error' });
            }
          },
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <ScreenHeader
        title={isEditing ? 'Edit recurring rule' : 'New recurring rule'}
        onBack={handleClose}
        backVariant="close"
        backAccessibilityLabel="Close recurring rule form"
      />

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Type Segmented Control */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>TYPE</Text>
          <View style={styles.typeSelectorWrapper}>
            <View pointerEvents="none" style={styles.typeSelectorShadow} />
            <View
              style={[
                styles.typeSelectorFace,
                layoutMode === 'xlarge' && styles.typeSelectorFaceStacked,
                isEditing && styles.lockedOpacity,
              ]}
            >
              <Pressable
                accessibilityRole="tab"
                accessibilityLabel="Expense"
                accessibilityState={{ selected: type === 'expense', disabled: isEditing }}
                disabled={isEditing}
                onPress={() => handleTypeSelect('expense')}
                style={[
                  styles.typeOption,
                  type === 'expense' && styles.typeOptionExpenseSelected,
                ]}
              >
                <Text
                  style={[
                    styles.typeOptionText,
                    type === 'expense' && styles.typeOptionExpenseTextSelected,
                  ]}
                >
                  Expense
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="tab"
                accessibilityLabel="Income"
                accessibilityState={{ selected: type === 'income', disabled: isEditing }}
                disabled={isEditing}
                onPress={() => handleTypeSelect('income')}
                style={[
                  styles.typeOption,
                  type === 'income' && styles.typeOptionIncomeSelected,
                ]}
              >
                <Text
                  style={[
                    styles.typeOptionText,
                    type === 'income' && styles.typeOptionIncomeTextSelected,
                  ]}
                >
                  Income
                </Text>
              </Pressable>
            </View>
          </View>
          {isEditing ? <Text style={styles.lockedHint}>Locked after creation</Text> : null}
        </View>

        {/* Amount Input */}
        <Input
          label="Amount"
          value={amountText}
          onChangeText={handleAmountChange}
          onBlur={() => setAmountTouched(true)}
          placeholder={decimals > 0 ? '0.00' : '0'}
          keyboardType={decimals > 0 ? 'decimal-pad' : 'number-pad'}
          returnKeyType="done"
          error={showAmountError ? validation.errors.amount : undefined}
          rightAccessory={
            <Text style={styles.currencyBadge} maxFontSizeMultiplier={1.3}>
              {currencyCode}
            </Text>
          }
          containerStyle={styles.fieldContainer}
        />

        {/* Category Selector */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>CATEGORY</Text>
          {categoryChips.length === 0 ? (
            <View style={styles.emptyNotice}>
              <Text style={styles.emptyNoticeText}>
                No active {type} categories available. Create one in Categories first.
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
                    contentStyle={styles.chipFace}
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

        {/* Note Input */}
        <Input
          label="Note (optional)"
          value={note}
          onChangeText={(text) => {
            setNote(text);
            if (!noteTouched) setNoteTouched(true);
          }}
          onBlur={() => setNoteTouched(true)}
          placeholder="e.g. Monthly rent"
          returnKeyType="done"
          error={showNoteError ? validation.errors.note : undefined}
          labelRight={
            <Text
              style={[
                styles.charCount,
                note.length > MAX_NOTE_LENGTH && styles.charCountOver,
              ]}
            >
              {note.length}/{MAX_NOTE_LENGTH}
            </Text>
          }
          containerStyle={styles.fieldContainer}
        />

        {/* Frequency Chips */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>FREQUENCY</Text>
          <View style={styles.chipsWrap}>
            {RECURRING_FREQUENCY_OPTIONS.map((opt) => {
              const isSelected = frequency === opt.value;
              return (
                <Chip
                  key={opt.value}
                  label={opt.label}
                  selected={isSelected}
                  contentStyle={styles.chipFace}
                  accessibilityLabel={opt.label}
                  onPress={() => setFrequency(opt.value)}
                />
              );
            })}
          </View>
          {frequency === 'monthly' ? (
            <Text style={styles.helperHint}>
              On the 29th, 30th or 31st it uses the last day of shorter months.
            </Text>
          ) : null}
          {validation.errors.frequency ? (
            <Text accessibilityRole="alert" style={styles.inlineError}>
              {validation.errors.frequency}
            </Text>
          ) : null}
        </View>

        {/* Start Date */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>START DATE</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Start date, ${startDate}${isEditing ? ', locked after creation' : ''}`}
            accessibilityState={{ disabled: isEditing }}
            disabled={isEditing}
            onPress={() => setShowDatePicker(true)}
            style={({ pressed }) => [
              styles.dateButton,
              isEditing && styles.lockedDateButton,
              pressed && !isEditing && styles.dateButtonPressed,
            ]}
          >
            <Text style={[styles.dateText, isEditing && styles.dateTextLocked]}>
              {startDate}
            </Text>
            {!isEditing ? <Text style={styles.dateAction}>Change</Text> : null}
          </Pressable>
          {isEditing ? (
            <Text style={styles.lockedHint}>Locked after creation</Text>
          ) : null}
          {validation.errors.startDate ? (
            <Text accessibilityRole="alert" style={styles.inlineError}>
              {validation.errors.startDate}
            </Text>
          ) : null}

          {isPastStart && pastOccurrences !== null ? (
            <View style={styles.yellowNoteCard} accessibilityRole="text">
              <Text style={styles.yellowNoteText}>
                Past dates: entries for each missed date are created after this rule syncs.
              </Text>
              <Text style={styles.yellowNoteCount}>
                {pastOccurrences.capped
                  ? '400+ occurrences due (up to 400 created per sync run).'
                  : `${pastOccurrences.count} ${
                      pastOccurrences.count === 1 ? 'occurrence' : 'occurrences'
                    } will be created after sync.`}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Schedule Timezone (Read-only) */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>TIME ZONE</Text>
          <View style={styles.readonlyBox} accessible accessibilityRole="text">
            <Text style={styles.readonlyText}>{scheduleTimezone}</Text>
          </View>
        </View>

        {/* Active Toggle */}
        <View style={styles.section}>
          <View style={styles.switchRow}>
            <View style={styles.switchTextCol}>
              <Text style={styles.switchLabel}>Active</Text>
              <Text style={styles.switchHint}>
                {isActive
                  ? 'Rule creates new entries on schedule after sync.'
                  : 'Paused. Existing entries stay.'}
              </Text>
            </View>
            <Switch
              value={isActive}
              onValueChange={setIsActive}
              accessibilityLabel="Active recurring rule"
              accessibilityRole="switch"
              accessibilityState={{ checked: isActive }}
              trackColor={{ false: '#D4D4D8', true: colors.positive }}
              thumbColor={colors.surface}
            />
          </View>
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
            accessibilityLabel={isSubmitting ? 'Saving recurring rule' : 'Save recurring rule'}
            onPress={handleSave}
          />
        </View>

        {/* Delete Button in Edit Mode */}
        {isEditing && initialRule ? (
          <View style={styles.deleteSection}>
            <Button
              variant="danger"
              size="md"
              fullWidth
              title="Delete rule"
              disabled={isBusy}
              loading={isDeleting}
              accessibilityLabel="Delete recurring rule"
              onPress={handleDeletePress}
            />
          </View>
        ) : null}
      </ScrollView>

      <DatePickerSheet
        visible={showDatePicker}
        selectedDate={startDate}
        onSelectDate={(nextDate) => {
          setStartDate(nextDate);
          setShowDatePicker(false);
        }}
        onClose={() => setShowDatePicker(false)}
        today={today}
        minDate={startDateBounds.minDate}
        maxDate={startDateBounds.maxDate}
      />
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
  charCount: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
  },
  charCountOver: {
    color: colors.negative,
  },
  typeSelectorWrapper: {
    width: '100%',
    position: 'relative',
    marginRight: shadowOffsets.default.width,
    marginBottom: shadowOffsets.default.height,
  },
  typeSelectorShadow: {
    position: 'absolute',
    top: shadowOffsets.default.height,
    left: shadowOffsets.default.width,
    right: -shadowOffsets.default.width,
    bottom: -shadowOffsets.default.height,
    backgroundColor: colors.border,
    borderRadius: radii.lg,
  },
  typeSelectorFace: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: 4,
    gap: 6,
  },
  typeSelectorFaceStacked: {
    flexDirection: 'column',
  },
  lockedOpacity: {
    opacity: 0.75,
  },
  typeOption: {
    flex: 1,
    minHeight: 48,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
  },
  typeOptionExpenseSelected: {
    backgroundColor: '#FEE2E2',
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
  },
  typeOptionIncomeSelected: {
    backgroundColor: colors.positive,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
  },
  typeOptionText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
  },
  typeOptionExpenseTextSelected: {
    color: colors.negative,
  },
  typeOptionIncomeTextSelected: {
    color: colors.white,
  },
  lockedHint: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chipFace: {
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
  helperHint: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  dateButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
    minHeight: 48,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
  },
  lockedDateButton: {
    backgroundColor: colors.background,
    opacity: 0.75,
  },
  dateButtonPressed: {
    backgroundColor: colors.background,
  },
  dateText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  dateTextLocked: {
    color: colors.textMuted,
  },
  dateAction: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
  },
  yellowNoteCard: {
    backgroundColor: colors.accent,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  yellowNoteText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.text,
    flexShrink: 1,
  },
  yellowNoteCount: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.text,
    flexShrink: 1,
  },
  readonlyBox: {
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.background,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
  },
  readonlyText: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    minHeight: 56,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
  },
  switchTextCol: {
    flex: 1,
    gap: 2,
    flexShrink: 1,
  },
  switchLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  switchHint: {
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
    flexShrink: 1,
  },
  actionsSection: {
    marginTop: spacing.sm,
  },
  deleteSection: {
    marginTop: spacing.xs,
  },
});

export default RecurringForm;
