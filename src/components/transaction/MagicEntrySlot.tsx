import React, { useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { TransactionType } from '@/db/types';
import { Button } from '@/components/Button';
import { Chip } from '@/components/Chip';
import { useLayoutMode } from '@/lib/fontScale';
import {
  AmountCandidate,
  CategoryCandidate,
  ParseEntryResult,
  ParseFieldKey,
  canConfirmWithLooksRight,
  getFlagMessage,
} from '@/lib/nlp';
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

export interface MagicEntrySlotProps {
  visible: boolean;
  amount: string;
  type: TransactionType;
  categoryName: string | null;
  date: string;
  note: string;
  currencySymbol: string;
  parseResult: ParseEntryResult | null;
  unconfirmedFields: ReadonlySet<ParseFieldKey>;
  parseError: string | null;
  onParse: (text: string) => void;
  onClear: () => void;
  onInputFocusChange: (focused: boolean) => void;
  onFocusField: (field: ParseFieldKey) => void;
  onConfirmField: (field: ParseFieldKey) => void;
  onSelectAmountCandidate: (candidate: AmountCandidate) => void;
  onSelectCategoryCandidate: (candidate: CategoryCandidate) => void;
}

const ORDERED_FIELDS: readonly ParseFieldKey[] = [
  'amount',
  'type',
  'category',
  'date',
  'note',
];

export const MagicEntrySlot: React.FC<MagicEntrySlotProps> = ({
  visible,
  amount,
  type,
  categoryName,
  date,
  note,
  currencySymbol,
  parseResult,
  unconfirmedFields,
  parseError,
  onParse,
  onClear,
  onInputFocusChange,
  onFocusField,
  onConfirmField,
  onSelectAmountCandidate,
  onSelectCategoryCandidate,
}) => {
  const layoutMode = useLayoutMode();
  const [inputText, setInputText] = useState('');

  if (!visible) {
    return null;
  }

  const trimmed = inputText.trim();
  const isParseDisabled = trimmed.length === 0;

  const handleParsePress = () => {
    if (isParseDisabled) return;
    Keyboard.dismiss();
    onInputFocusChange(false);
    onParse(inputText);
  };

  const handleClearPress = () => {
    setInputText('');
    onClear();
  };

  const amountLabel = amount.length > 0 ? `${currencySymbol}${amount}` : 'Missing';
  const typeLabel = type === 'income' ? 'Income' : 'Expense';
  const categoryLabel = categoryName ?? 'Pick one';
  const dateLabel = date;
  const trimmedNote = note.trim();
  const noteLabel = trimmedNote.length > 0 ? trimmedNote : 'None';

  const chipItems: readonly {
    field: ParseFieldKey;
    title: string;
    value: string;
    accessibilityLabel: string;
  }[] = [
    {
      field: 'amount',
      title: 'Amount',
      value: amountLabel,
      accessibilityLabel: `Amount: ${amountLabel}. Tap to edit.`,
    },
    {
      field: 'type',
      title: 'Type',
      value: typeLabel,
      accessibilityLabel: `Type: ${typeLabel}. Tap to edit.`,
    },
    {
      field: 'category',
      title: 'Category',
      value: categoryLabel,
      accessibilityLabel: `Category: ${categoryLabel}. Tap to edit.`,
    },
    {
      field: 'date',
      title: 'Date',
      value: dateLabel,
      accessibilityLabel: `Date: ${dateLabel}. Tap to edit.`,
    },
    {
      field: 'note',
      title: 'Note',
      value: noteLabel,
      accessibilityLabel: `Note: ${noteLabel}. Tap to edit.`,
    },
  ];

  const highlightedFields = ORDERED_FIELDS.filter((f) => unconfirmedFields.has(f));

  return (
    <View style={styles.container}>
      {/* Input Card */}
      <View style={styles.cardWrapper}>
        <View style={styles.cardShadow} />
        <View style={styles.cardFace}>
          <Text style={styles.sectionLabel}>QUICK ENTRY</Text>

          <View
            style={[
              styles.inputRow,
              layoutMode !== 'normal' && styles.inputRowStacked,
            ]}
          >
            <View style={styles.inputBox}>
              <TextInput
                value={inputText}
                onChangeText={setInputText}
                placeholder="Try: coffee 4.50 yesterday"
                placeholderTextColor={colors.textMuted}
                accessibilityLabel="Quick entry text"
                accessibilityHint="Type a transaction like coffee 4.50 yesterday, then tap Parse"
                returnKeyType="done"
                onSubmitEditing={handleParsePress}
                onFocus={() => onInputFocusChange(true)}
                onBlur={() => onInputFocusChange(false)}
                maxLength={600}
                style={styles.textInput}
              />
              {inputText.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear quick entry text"
                  onPress={handleClearPress}
                  hitSlop={8}
                  style={styles.clearBtn}
                >
                  <Text style={styles.clearBtnText}>✕</Text>
                </Pressable>
              )}
            </View>

            <Button
              variant="primary"
              size="sm"
              title="Parse"
              disabled={isParseDisabled}
              fullWidth={layoutMode !== 'normal'}
              accessibilityLabel="Parse transaction"
              onPress={handleParsePress}
            />
          </View>

          <Text style={styles.helperText}>Works offline.</Text>

          {parseError ? (
            <View
              style={styles.errorBox}
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
            >
              <Text style={styles.errorText}>{parseError}</Text>
            </View>
          ) : null}
        </View>
      </View>

      {/* Preview Card */}
      {parseResult && (
        <View style={styles.cardWrapper}>
          <View style={styles.cardShadow} />
          <View style={styles.cardFace}>
            <Text style={styles.previewTitle}>Check it, then save</Text>

            <View style={styles.previewChipsWrap}>
              {chipItems.map((item) => {
                const isFlagged = unconfirmedFields.has(item.field);
                return (
                  <Pressable
                    key={item.field}
                    accessibilityRole="button"
                    accessibilityLabel={item.accessibilityLabel}
                    accessibilityState={{ selected: isFlagged }}
                    onPress={() => onFocusField(item.field)}
                    style={[
                      styles.previewChip,
                      isFlagged && styles.previewChipFlagged,
                    ]}
                  >
                    <Text
                      style={styles.previewChipLabel}
                      maxFontSizeMultiplier={1.3}
                    >
                      {item.title}:{' '}
                    </Text>
                    <Text
                      style={styles.previewChipValue}
                      maxFontSizeMultiplier={1.3}
                    >
                      {item.value}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Flagged field prompts & candidate pickers */}
            {highlightedFields.length > 0 && (
              <View
                style={styles.alertsContainer}
                accessibilityLiveRegion="polite"
              >
                {highlightedFields.map((field) => {
                  const flag = parseResult.flags[field];
                  const message = getFlagMessage(field, flag);
                  const showLooksRight = canConfirmWithLooksRight(field, flag);
                  const showAmountCandidates =
                    field === 'amount' &&
                    flag.reason === 'several_numbers' &&
                    parseResult.amountCandidates.length > 0;
                  const showCategoryCandidates =
                    field === 'category' &&
                    flag.reason === 'several_categories' &&
                    parseResult.categoryCandidates.length > 0;

                  return (
                    <View
                      key={field}
                      style={styles.alertRow}
                      accessibilityRole="alert"
                    >
                      <View style={styles.alertHeaderRow}>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${message}. Tap to edit ${field}.`}
                          onPress={() => onFocusField(field)}
                          style={styles.alertMessageBtn}
                        >
                          <Text style={styles.alertMessageText}>{message}</Text>
                        </Pressable>

                        {showLooksRight && (
                          <Pressable
                            accessibilityRole="button"
                            accessibilityLabel={`Confirm ${field} looks right`}
                            onPress={() => onConfirmField(field)}
                            style={styles.looksRightBtn}
                          >
                            <Text style={styles.looksRightText}>Looks right</Text>
                          </Pressable>
                        )}
                      </View>

                      {showAmountCandidates && (
                        <View style={styles.candidatesWrap}>
                          {parseResult.amountCandidates.map((cand, idx) => (
                            <Chip
                              key={`${cand.amountStr}-${idx}`}
                              label={`${currencySymbol}${cand.amountStr}`}
                              accessibilityLabel={`Use amount ${currencySymbol}${cand.amountStr}`}
                              onPress={() => onSelectAmountCandidate(cand)}
                            />
                          ))}
                        </View>
                      )}

                      {showCategoryCandidates && (
                        <View style={styles.candidatesWrap}>
                          {parseResult.categoryCandidates.map((cand) => (
                            <Chip
                              key={cand.id}
                              label={cand.name}
                              accessibilityLabel={`Use category ${cand.name}`}
                              onPress={() => onSelectCategoryCandidate(cand)}
                            />
                          ))}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    gap: spacing.md,
  },
  cardWrapper: {
    width: '100%',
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
    borderRadius: radii.lg,
  },
  cardFace: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    letterSpacing: 0.8,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  inputRowStacked: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    minHeight: 48,
  },
  textInput: {
    flex: 1,
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.text,
    paddingVertical: spacing.xs,
    minHeight: 44,
  },
  clearBtn: {
    minWidth: 36,
    minHeight: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: spacing.xs,
  },
  clearBtnText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    color: colors.textSecondary,
  },
  helperText: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
  },
  errorBox: {
    borderWidth: borderWidths.regular,
    borderColor: colors.negative,
    borderRadius: radii.sm,
    padding: spacing.sm,
    backgroundColor: colors.background,
  },
  errorText: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.negative,
  },
  previewTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
  },
  previewChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  previewChip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    minHeight: 44,
    flexShrink: 1,
  },
  previewChipFlagged: {
    borderWidth: borderWidths.thick,
    borderColor: colors.accent,
    backgroundColor: colors.surface,
  },
  previewChipLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
  },
  previewChipValue: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.text,
    flexShrink: 1,
  },
  alertsContainer: {
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  alertRow: {
    borderWidth: borderWidths.thick,
    borderColor: colors.accent,
    backgroundColor: colors.background,
    borderRadius: radii.md,
    padding: spacing.sm,
    gap: spacing.xs,
  },
  alertHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  alertMessageBtn: {
    flexShrink: 1,
    minHeight: 36,
    justifyContent: 'center',
  },
  alertMessageText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.text,
    flexShrink: 1,
  },
  looksRightBtn: {
    backgroundColor: colors.accent,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    minHeight: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  looksRightText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.text,
  },
  candidatesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
});
