import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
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
import { CategoryRow, DbLike, TransactionType } from '@/db/types';
import { useLayoutMode } from '@/lib/fontScale';
import { CheckIcon, XIcon, CalendarIcon } from '@/components/icons';
import { parseAmountToMinorUnits, formatMinorUnits } from '@/lib/money';
import {
  ActiveFilters,
  TransactionFilterOptions,
} from '@/lib/transactionsFilters';
import { countTransactionsFiltered } from '@/db/repositories/transactions';
import { DatePickerSheet } from './DatePickerSheet';

export interface TransactionsFilterSheetProps {
  visible: boolean;
  onClose: () => void;
  activeFilters: ActiveFilters;
  onApply: (newFilters: ActiveFilters) => void;
  currencyCode: string;
  currencyDecimals: number;
  categories: CategoryRow[];
  currentMonth: string;
  db: DbLike | null;
  search?: string;
}

export const TransactionsFilterSheet: React.FC<TransactionsFilterSheetProps> = ({
  visible,
  onClose,
  activeFilters,
  onApply,
  currencyCode,
  currencyDecimals,
  categories,
  currentMonth,
  db,
  search,
}) => {
  const insets = useSafeAreaInsets();
  const layoutMode = useLayoutMode();

  // Local draft state initialized when sheet opens
  const [draftType, setDraftType] = useState<TransactionType | 'all'>(activeFilters.type);
  const [draftCategoryIds, setDraftCategoryIds] = useState<string[]>(activeFilters.categoryIds);
  const [draftFrom, setDraftFrom] = useState<string | undefined>(
    activeFilters.customDateRange?.from
  );
  const [draftTo, setDraftTo] = useState<string | undefined>(
    activeFilters.customDateRange?.to
  );
  const [draftMinStr, setDraftMinStr] = useState<string>(() =>
    activeFilters.minAmount !== undefined
      ? formatMinorUnits(activeFilters.minAmount, currencyDecimals)
      : ''
  );
  const [draftMaxStr, setDraftMaxStr] = useState<string>(() =>
    activeFilters.maxAmount !== undefined
      ? formatMinorUnits(activeFilters.maxAmount, currencyDecimals)
      : ''
  );

  const [datePickerField, setDatePickerField] = useState<'from' | 'to' | null>(null);
  const [matchCount, setMatchCount] = useState<number>(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sync draft state with props when opened
  useEffect(() => {
    if (visible) {
      setDraftType(activeFilters.type);
      setDraftCategoryIds(activeFilters.categoryIds);
      setDraftFrom(activeFilters.customDateRange?.from);
      setDraftTo(activeFilters.customDateRange?.to);
      setDraftMinStr(
        activeFilters.minAmount !== undefined
          ? formatMinorUnits(activeFilters.minAmount, currencyDecimals)
          : ''
      );
      setDraftMaxStr(
        activeFilters.maxAmount !== undefined
          ? formatMinorUnits(activeFilters.maxAmount, currencyDecimals)
          : ''
      );
    }
  }, [visible, activeFilters, currencyDecimals]);

  // Amount parsing and validation
  const amountValidation = useMemo(() => {
    let minUnits: number | undefined;
    let maxUnits: number | undefined;

    const trimmedMin = draftMinStr.trim();
    if (trimmedMin.length > 0) {
      const parsed = parseAmountToMinorUnits(trimmedMin, currencyDecimals);
      if (!parsed.ok) {
        return {
          error: 'Invalid minimum amount format.',
          minUnits: undefined,
          maxUnits: undefined,
        };
      }
      minUnits = parsed.value;
    }

    const trimmedMax = draftMaxStr.trim();
    if (trimmedMax.length > 0) {
      const parsed = parseAmountToMinorUnits(trimmedMax, currencyDecimals);
      if (!parsed.ok) {
        return {
          error: 'Invalid maximum amount format.',
          minUnits: undefined,
          maxUnits: undefined,
        };
      }
      maxUnits = parsed.value;
    }

    if (minUnits !== undefined && maxUnits !== undefined && minUnits > maxUnits) {
      return {
        error: 'Minimum amount cannot exceed maximum amount.',
        minUnits,
        maxUnits,
      };
    }

    return { error: null, minUnits, maxUnits };
  }, [draftMinStr, draftMaxStr, currencyDecimals]);

  // Date range validation
  const dateError = useMemo(() => {
    if (draftFrom && draftTo && draftFrom > draftTo) {
      return '"From" date cannot be after "To" date.';
    }
    return null;
  }, [draftFrom, draftTo]);

  // Compute live matching count with debounce
  useEffect(() => {
    if (!visible || !db) return;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(async () => {
      try {
        const filterOptions: TransactionFilterOptions = {
          type: draftType,
          categoryIds: draftCategoryIds,
          minAmount: amountValidation.minUnits,
          maxAmount: amountValidation.maxUnits,
          customDateRange:
            draftFrom || draftTo ? { from: draftFrom, to: draftTo } : null,
          month: currentMonth,
          search,
        };
        const count = await countTransactionsFiltered(db, filterOptions);
        setMatchCount(count);
      } catch {
        // Keep previous count on query failure
      }
    }, 200);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [
    visible,
    db,
    draftType,
    draftCategoryIds,
    amountValidation.minUnits,
    amountValidation.maxUnits,
    draftFrom,
    draftTo,
    currentMonth,
    search,
  ]);

  const handleToggleCategory = (catId: string) => {
    setDraftCategoryIds((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  const handleReset = () => {
    setDraftType('all');
    setDraftCategoryIds([]);
    setDraftFrom(undefined);
    setDraftTo(undefined);
    setDraftMinStr('');
    setDraftMaxStr('');
  };

  const handleApply = () => {
    if (amountValidation.error || dateError) return;

    onApply({
      type: draftType,
      categoryIds: draftCategoryIds,
      minAmount: amountValidation.minUnits,
      maxAmount: amountValidation.maxUnits,
      customDateRange:
        draftFrom || draftTo ? { from: draftFrom, to: draftTo } : null,
    });
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        {/* Backdrop press dismiss */}
        <Pressable
          style={styles.backdrop}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Dismiss filters sheet"
        />

        {/* Bottom Sheet Card */}
        <View
          style={[
            styles.sheetContainer,
            { paddingBottom: Math.max(insets.bottom, spacing.md) },
          ]}
        >
          {/* Top handle and header */}
          <View style={styles.handleBar} />
          <View style={styles.headerRow}>
            <Text style={styles.headerTitle}>FILTERS</Text>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close filters"
              hitSlop={8}
              style={styles.closeBtn}
            >
              <XIcon size={20} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* 1. Date Range Section */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>DATE RANGE</Text>
              <View style={[styles.datePickerRow, layoutMode !== 'normal' && styles.datePickerRowStacked]}>
                <Pressable
                  style={styles.dateBox}
                  accessibilityRole="button"
                  accessibilityLabel={`From date: ${draftFrom ?? 'Not set'}`}
                  onPress={() => setDatePickerField('from')}
                >
                  <Text style={styles.dateBoxLabel}>FROM</Text>
                  <View style={styles.dateBoxValueRow}>
                    <CalendarIcon size={16} color={colors.textSecondary} />
                    <Text style={styles.dateBoxValue}>
                      {draftFrom ?? 'Start date'}
                    </Text>
                  </View>
                </Pressable>

                <Pressable
                  style={styles.dateBox}
                  accessibilityRole="button"
                  accessibilityLabel={`To date: ${draftTo ?? 'Not set'}`}
                  onPress={() => setDatePickerField('to')}
                >
                  <Text style={styles.dateBoxLabel}>TO</Text>
                  <View style={styles.dateBoxValueRow}>
                    <CalendarIcon size={16} color={colors.textSecondary} />
                    <Text style={styles.dateBoxValue}>
                      {draftTo ?? 'End date'}
                    </Text>
                  </View>
                </Pressable>
              </View>

              {dateError ? (
                <Text style={styles.inlineError}>{dateError}</Text>
              ) : null}

              {(draftFrom || draftTo) ? (
                <Pressable
                  onPress={() => {
                    setDraftFrom(undefined);
                    setDraftTo(undefined);
                  }}
                  style={styles.clearDateBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Clear custom date range"
                >
                  <Text style={styles.clearDateText}>Clear date range</Text>
                </Pressable>
              ) : null}
            </View>

            {/* 2. Type Section */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>TYPE</Text>
              <View style={[styles.segmentedRow, layoutMode !== 'normal' && styles.segmentedRowStacked]}>
                {(['all', 'expense', 'income'] as const).map((typeOption) => {
                  const isSelected = draftType === typeOption;
                  const label =
                    typeOption === 'all'
                      ? 'All'
                      : typeOption === 'expense'
                      ? 'Expense'
                      : 'Income';
                  return (
                    <Pressable
                      key={typeOption}
                      accessibilityRole="button"
                      accessibilityLabel={`Filter by ${label}`}
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => setDraftType(typeOption)}
                      style={[
                        styles.segmentBtn,
                        isSelected && styles.segmentBtnSelected,
                      ]}
                    >
                      {isSelected ? (
                        <CheckIcon size={16} color={colors.text} strokeWidth={2.5} />
                      ) : null}
                      <Text
                        style={[
                          styles.segmentText,
                          isSelected && styles.segmentTextSelected,
                        ]}
                      >
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 3. Categories Section */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>CATEGORIES</Text>
              <View style={styles.chipsContainer}>
                {categories.map((cat) => {
                  const isSelected = draftCategoryIds.includes(cat.id);
                  const isArchived = Boolean(cat.archived_at);
                  const displayName = isArchived
                    ? `${cat.name} (archived)`
                    : cat.name;

                  return (
                    <Pressable
                      key={cat.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Category ${displayName}`}
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => handleToggleCategory(cat.id)}
                      style={[
                        styles.categoryChip,
                        isSelected && styles.categoryChipSelected,
                      ]}
                    >
                      {isSelected ? (
                        <CheckIcon size={14} color={colors.text} strokeWidth={2.5} />
                      ) : (
                        <View
                          style={[
                            styles.categoryDot,
                            { backgroundColor: cat.color || colors.accent },
                          ]}
                        />
                      )}
                      <Text
                        style={[
                          styles.categoryChipText,
                          isSelected && styles.categoryChipTextSelected,
                        ]}
                        maxFontSizeMultiplier={1.3}
                        numberOfLines={1}
                      >
                        {displayName}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 4. Amount Range Section */}
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                AMOUNT RANGE ({currencyCode})
              </Text>
              <View style={[styles.amountRow, layoutMode !== 'normal' && styles.amountRowStacked]}>
                <View style={styles.amountBox}>
                  <Text style={styles.amountBoxLabel}>MINIMUM</Text>
                  <TextInput
                    style={styles.amountInput}
                    value={draftMinStr}
                    onChangeText={setDraftMinStr}
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="numeric"
                    accessibilityLabel="Minimum amount"
                  />
                </View>

                <View style={styles.amountBox}>
                  <Text style={styles.amountBoxLabel}>MAXIMUM</Text>
                  <TextInput
                    style={styles.amountInput}
                    value={draftMaxStr}
                    onChangeText={setDraftMaxStr}
                    placeholder="Any"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="numeric"
                    accessibilityLabel="Maximum amount"
                  />
                </View>
              </View>

              {amountValidation.error ? (
                <Text style={styles.inlineError}>{amountValidation.error}</Text>
              ) : null}
            </View>
          </ScrollView>

          {/* Bottom Action Buttons */}
          <View style={[styles.actionsRow, layoutMode !== 'normal' && styles.actionsRowStacked]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Reset all filters"
              onPress={handleReset}
              style={[styles.resetButton, layoutMode !== 'normal' && styles.actionButtonFull]}
            >
              <Text style={styles.resetButtonText}>↺ RESET</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Apply filters, ${matchCount} matching transactions`}
              disabled={Boolean(amountValidation.error || dateError)}
              onPress={handleApply}
              style={[
                styles.applyButton,
                layoutMode !== 'normal' && styles.actionButtonFull,
                Boolean(amountValidation.error || dateError) &&
                  styles.applyButtonDisabled,
              ]}
            >
              <Text style={styles.applyButtonText}>
                APPLY FILTERS ({matchCount}) →
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Date picker sub-sheet */}
        {datePickerField ? (
          <DatePickerSheet
            visible={Boolean(datePickerField)}
            selectedDate={
              (datePickerField === 'from' ? draftFrom : draftTo) ?? currentMonth
            }
            onSelectDate={(date) => {
              if (datePickerField === 'from') {
                setDraftFrom(date);
              } else {
                setDraftTo(date);
              }
              setDatePickerField(null);
            }}
            onClose={() => setDatePickerField(null)}
          />
        ) : null}
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
  },
  backdrop: {
    flex: 1,
  },
  sheetContainer: {
    backgroundColor: colors.background,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderTopWidth: borderWidths.thick,
    borderLeftWidth: borderWidths.thick,
    borderRightWidth: borderWidths.thick,
    borderColor: colors.border,
    maxHeight: '85%',
  },
  handleBar: {
    width: 44,
    height: 5,
    borderRadius: radii.full,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: borderWidths.regular,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.lg,
    lineHeight: lineHeights.lg,
    color: colors.text,
    letterSpacing: 0.5,
  },
  closeBtn: {
    padding: spacing.xs,
    minWidth: 44,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollArea: {
    flexGrow: 0,
    maxHeight: 420,
  },
  scrollContent: {
    padding: spacing.md,
    gap: spacing.lg,
  },
  section: {
    gap: spacing.xs,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.textSecondary,
    letterSpacing: 1,
    marginBottom: spacing.xs,
  },
  datePickerRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  datePickerRowStacked: {
    flexDirection: 'column',
    gap: spacing.sm,
  },
  dateBox: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    minHeight: 52,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  dateBoxLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.textSecondary,
    marginBottom: 2,
  },
  dateBoxValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  dateBoxValue: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    color: colors.text,
  },
  clearDateBtn: {
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
  },
  clearDateText: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.xs,
    color: colors.negative,
    textDecorationLine: 'underline',
  },
  segmentedRow: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  segmentedRowStacked: {
    flexDirection: 'column',
    gap: spacing.xs,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    minHeight: 48,
    paddingVertical: spacing.sm,
  },
  segmentBtnSelected: {
    backgroundColor: colors.accent,
  },
  segmentText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    color: colors.text,
  },
  segmentTextSelected: {
    color: colors.text,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.full,
    minHeight: 36,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  categoryChipSelected: {
    backgroundColor: colors.accent,
  },
  categoryDot: {
    width: 8,
    height: 8,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  categoryChipText: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.xs,
    color: colors.text,
  },
  categoryChipTextSelected: {
    fontFamily: fonts.bold,
  },
  amountRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  amountRowStacked: {
    flexDirection: 'column',
    gap: spacing.sm,
  },
  amountBox: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    minHeight: 52,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
  },
  amountBoxLabel: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.textSecondary,
    letterSpacing: 0.5,
  },
  amountInput: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    color: colors.text,
    paddingVertical: spacing.xs,
  },
  inlineError: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.negative,
    marginTop: spacing.xs,
  },
  actionsRow: {
    flexDirection: 'row',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    gap: spacing.sm,
    borderTopWidth: borderWidths.regular,
    borderTopColor: colors.border,
  },
  actionsRowStacked: {
    flexDirection: 'column',
    gap: spacing.sm,
  },
  actionButtonFull: {
    width: '100%',
    flex: 0,
  },
  resetButton: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    minHeight: 48,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetButtonText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    color: colors.text,
  },
  applyButton: {
    flex: 2,
    backgroundColor: colors.accent,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    minHeight: 48,
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyButtonDisabled: {
    opacity: 0.5,
  },
  applyButtonText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    color: colors.text,
  },
});
