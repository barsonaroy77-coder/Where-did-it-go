import React, { useEffect, useMemo, useState } from 'react';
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
import { CategoryRow, TransactionType } from '@/db/types';
import {
  archiveCategory,
  createCategory,
  softDeleteCategory,
  unarchiveCategory,
  updateCategory,
} from '@/db/repositories/categories';
import { Button } from '@/components/Button';
import { Input } from '@/components/Input';
import { CategoryIconBox } from '@/components/CategoryIconBox';
import { ScreenHeader } from '@/components/ScreenHeader';
import { useToast } from '@/components/Toast';
import { CategoryIcon, CheckIcon, getCategoryIconComponent } from '@/components/icons';
import { CATEGORY_PICKER_ICONS, DEFAULT_CATEGORY_ICON } from '@/lib/categoryIcons';
import { buildArchiveCategoryMessage, validateCategoryForm } from '@/lib/categoryForm';
import { useLayoutMode } from '@/lib/fontScale';
import { MAX_CATEGORY_NAME_LENGTH } from '@/lib/validation';
import {
  borderWidths,
  categoryPalette,
  colors,
  fonts,
  fontSizes,
  lineHeights,
  radii,
  shadowOffsets,
  spacing,
} from '@/theme';

export interface CategoryUsageCounts {
  transactionCount: number;
  budgetCount: number;
  recurringCount: number;
  activeRecurringCount: number;
}

export interface CategoryFormProps {
  mode: 'create' | 'edit';
  initialCategory?: CategoryRow;
  existingCategories: readonly CategoryRow[];
  usageCounts?: CategoryUsageCounts;
  onLeavingChange?: (isLeaving: boolean) => void;
  onSuccess: () => void;
  onCancel: () => void;
}

const DEFAULT_CATEGORY_COLOR = categoryPalette[0].hex;

export const CategoryForm: React.FC<CategoryFormProps> = ({
  mode,
  initialCategory,
  existingCategories,
  usageCounts,
  onLeavingChange,
  onSuccess,
  onCancel,
}) => {
  const { db } = useDatabase();
  const toast = useToast();
  const layoutMode = useLayoutMode();

  const [name, setName] = useState<string>(initialCategory?.name ?? '');
  const [type, setType] = useState<TransactionType>(initialCategory?.type ?? 'expense');
  const [icon, setIcon] = useState<string>(initialCategory?.icon ?? DEFAULT_CATEGORY_ICON);
  const [color, setColor] = useState<string>(initialCategory?.color ?? DEFAULT_CATEGORY_COLOR);

  const [nameTouched, setNameTouched] = useState<boolean>(false);
  const [hasAttemptedSave, setHasAttemptedSave] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isMutating, setIsMutating] = useState<boolean>(false);
  const [pendingLeaveAction, setPendingLeaveAction] = useState<(() => void) | null>(null);

  const isEditing = mode === 'edit' && Boolean(initialCategory);

  const hasUnsavedChanges = useMemo(() => {
    if (mode === 'create') {
      return (
        name.trim() !== '' ||
        type !== 'expense' ||
        icon !== DEFAULT_CATEGORY_ICON ||
        color.toUpperCase() !== DEFAULT_CATEGORY_COLOR.toUpperCase()
      );
    }
    if (!initialCategory) return false;
    return (
      name.trim() !== initialCategory.name.trim() ||
      icon.trim().toLowerCase() !== initialCategory.icon.trim().toLowerCase() ||
      color.toUpperCase() !== initialCategory.color.toUpperCase()
    );
  }, [mode, name, type, icon, color, initialCategory]);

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

  // Guard hardware back / swipe back when there are unsaved changes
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
      validateCategoryForm(
        { name, type, icon, color },
        existingCategories,
        initialCategory?.id
      ),
    [name, type, icon, color, existingCategories, initialCategory?.id]
  );

  // Show duplicate/length error immediately; show empty name error once touched or save attempted
  const showNameError =
    Boolean(validation.errors.name) &&
    (name.trim().length > 0 || nameTouched || hasAttemptedSave);
  const nameErrorMessage = showNameError ? validation.errors.name : undefined;

  const isBusy = isSubmitting || isMutating;
  const isSaveDisabled = !validation.isValid || isBusy;

  const handleSave = async () => {
    if (isBusy || !db) return;
    setHasAttemptedSave(true);
    setNameTouched(true);

    if (!validation.isValid) {
      return;
    }

    setIsSubmitting(true);
    try {
      const trimmedName = name.trim();
      const normalizedIcon = icon.trim();
      const normalizedColor = color.trim().toUpperCase();

      if (mode === 'create') {
        const res = await createCategory(db, {
          name: trimmedName,
          type,
          icon: normalizedIcon,
          color: normalizedColor,
        });

        if (res.ok) {
          onLeavingChange?.(true);
          toast.showToast({ message: 'Saved', variant: 'success' });
          setPendingLeaveAction(() => onSuccess);
        } else {
          setIsSubmitting(false);
          toast.showToast({ message: res.error || 'Failed to save category', variant: 'error' });
        }
      } else if (initialCategory) {
        onLeavingChange?.(true);
        const res = await updateCategory(db, initialCategory.id, {
          name: trimmedName,
          icon: normalizedIcon,
          color: normalizedColor,
        });

        if (res.ok) {
          toast.showToast({ message: 'Saved', variant: 'success' });
          setPendingLeaveAction(() => onSuccess);
        } else {
          onLeavingChange?.(false);
          setIsSubmitting(false);
          toast.showToast({ message: res.error || 'Failed to save category', variant: 'error' });
        }
      }
    } catch (err: unknown) {
      onLeavingChange?.(false);
      setIsSubmitting(false);
      const msg = err instanceof Error ? err.message : 'Failed to save category';
      toast.showToast({ message: msg, variant: 'error' });
    }
  };

  const handleArchivePress = () => {
    if (!db || !initialCategory || isBusy) return;
    const message = buildArchiveCategoryMessage({
      transactionCount: usageCounts?.transactionCount ?? 0,
      activeRecurringCount: usageCounts?.activeRecurringCount ?? 0,
      budgetCount: usageCounts?.budgetCount ?? 0,
    });

    Alert.alert('Archive category?', message, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Archive',
        style: 'destructive',
        onPress: async () => {
          if (isBusy) return;
          setIsMutating(true);
          onLeavingChange?.(true);
          try {
            const res = await archiveCategory(db, initialCategory.id);
            if (res.ok) {
              toast.showToast({ message: 'Category archived', variant: 'success' });
              setPendingLeaveAction(() => onSuccess);
            } else {
              onLeavingChange?.(false);
              setIsMutating(false);
              toast.showToast({ message: res.error || 'Failed to archive category', variant: 'error' });
            }
          } catch {
            onLeavingChange?.(false);
            setIsMutating(false);
            toast.showToast({ message: 'Failed to archive category', variant: 'error' });
          }
        },
      },
    ]);
  };

  const handleRestorePress = async () => {
    if (!db || !initialCategory || isBusy) return;
    setIsMutating(true);
    onLeavingChange?.(true);
    try {
      const res = await unarchiveCategory(db, initialCategory.id);
      if (res.ok) {
        toast.showToast({ message: 'Category restored', variant: 'success' });
        setPendingLeaveAction(() => onSuccess);
      } else {
        onLeavingChange?.(false);
        setIsMutating(false);
        toast.showToast({ message: res.error || 'Failed to restore category', variant: 'error' });
      }
    } catch {
      onLeavingChange?.(false);
      setIsMutating(false);
      toast.showToast({ message: 'Failed to restore category', variant: 'error' });
    }
  };

  const handleDeletePress = () => {
    if (!db || !initialCategory || isBusy) return;
    Alert.alert(
      'Delete category',
      `Delete ${initialCategory.name}? This can't be undone.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            if (isBusy) return;
            setIsMutating(true);
            onLeavingChange?.(true);
            try {
              const res = await softDeleteCategory(db, initialCategory.id);
              if (res.ok) {
                toast.showToast({ message: 'Category deleted', variant: 'success' });
                setPendingLeaveAction(() => onSuccess);
              } else {
                onLeavingChange?.(false);
                setIsMutating(false);
                toast.showToast({
                  message: res.error || 'Failed to delete category',
                  variant: 'error',
                });
              }
            } catch {
              onLeavingChange?.(false);
              setIsMutating(false);
              toast.showToast({ message: 'Failed to delete category', variant: 'error' });
            }
          },
        },
      ]
    );
  };

  const canDelete =
    isEditing &&
    (usageCounts?.transactionCount ?? 0) === 0 &&
    (usageCounts?.budgetCount ?? 0) === 0 &&
    (usageCounts?.recurringCount ?? 0) === 0;

  const previewName = name.trim() || 'Category name';
  const previewColor = validation.errors.color ? colors.accent : color;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.container}
    >
      <ScreenHeader
        title={isEditing ? 'Edit category' : 'New category'}
        onBack={handleClose}
        backVariant="close"
        backAccessibilityLabel="Close category form"
      />

      <ScrollView
        style={styles.scrollArea}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* Live Preview Chip */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>PREVIEW</Text>
          <View style={styles.previewWrapper}>
            <View pointerEvents="none" style={styles.previewShadow} />
            <View
              accessible
              accessibilityRole="text"
              accessibilityLabel={`Preview: ${previewName}, ${type}`}
              style={styles.previewChip}
            >
              <CategoryIconBox
                iconName={icon}
                color={previewColor}
                categoryName={previewName}
                size={36}
                iconSize={18}
              />
              <Text style={styles.previewName}>{previewName}</Text>
              <View style={styles.previewTypeBadge}>
                <Text style={styles.previewTypeText} maxFontSizeMultiplier={1.3}>
                  {type === 'expense' ? 'Expense' : 'Income'}
                </Text>
              </View>
            </View>
          </View>
        </View>

        {/* Name Input */}
        <Input
          label="Name"
          value={name}
          onChangeText={(text) => {
            setName(text);
            if (!nameTouched) setNameTouched(true);
          }}
          onBlur={() => setNameTouched(true)}
          placeholder="e.g. Groceries"
          returnKeyType="done"
          error={nameErrorMessage}
          labelRight={
            <Text
              style={[
                styles.charCount,
                name.trim().length > MAX_CATEGORY_NAME_LENGTH && styles.charCountOver,
              ]}
            >
              {name.trim().length}/{MAX_CATEGORY_NAME_LENGTH}
            </Text>
          }
          containerStyle={styles.nameContainer}
        />

        {/* Type Segmented Control */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>TYPE</Text>
          <View style={styles.typeSelectorWrapper}>
            <View pointerEvents="none" style={styles.typeSelectorShadow} />
            <View
              style={[
                styles.typeSelectorFace,
                layoutMode === 'xlarge' && styles.typeSelectorFaceStacked,
                isEditing && styles.typeSelectorLocked,
              ]}
            >
              <Pressable
                accessibilityRole="tab"
                accessibilityLabel="Expense"
                accessibilityState={{ selected: type === 'expense', disabled: isEditing }}
                disabled={isEditing}
                onPress={() => setType('expense')}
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
                onPress={() => setType('income')}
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
          {isEditing ? (
            <Text style={styles.lockedHint}>Type can&apos;t be changed</Text>
          ) : null}
        </View>

        {/* Icon Picker Grid */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>ICON</Text>
          <View style={styles.iconGrid}>
            {CATEGORY_PICKER_ICONS.map((item) => {
              const hasIcon = getCategoryIconComponent(item.name) !== null;
              const isSelected = icon.trim().toLowerCase() === item.name;
              return (
                <Pressable
                  key={item.name}
                  accessibilityRole="button"
                  accessibilityLabel={`Icon ${item.label}${isSelected ? ', selected' : ''}`}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setIcon(item.name)}
                  style={[
                    styles.iconCell,
                    isSelected && { backgroundColor: previewColor, borderWidth: borderWidths.thick },
                  ]}
                >
                  {hasIcon ? (
                    <CategoryIcon iconName={item.name} size={22} color={colors.black} strokeWidth={2} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          {validation.errors.icon ? (
            <Text accessibilityRole="alert" style={styles.inlineError}>
              {validation.errors.icon}
            </Text>
          ) : null}
        </View>

        {/* Color Swatch Grid */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>COLOR</Text>
          <View style={styles.colorGrid}>
            {categoryPalette.map((swatch) => {
              const isSelected = color.trim().toUpperCase() === swatch.hex.toUpperCase();
              return (
                <Pressable
                  key={swatch.hex}
                  accessibilityRole="button"
                  accessibilityLabel={`Color ${swatch.name}${isSelected ? ', selected' : ''}`}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => setColor(swatch.hex)}
                  style={[
                    styles.colorSwatch,
                    { backgroundColor: swatch.hex },
                    isSelected && styles.colorSwatchSelected,
                  ]}
                >
                  {isSelected ? (
                    <CheckIcon size={20} color={colors.black} strokeWidth={2.8} />
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          {validation.errors.color ? (
            <Text accessibilityRole="alert" style={styles.inlineError}>
              {validation.errors.color}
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
            accessibilityLabel={isSubmitting ? 'Saving category' : 'Save category'}
            onPress={handleSave}
          />
        </View>

        {/* Edit-mode Lifecycle Actions (Archive / Restore / Delete) */}
        {isEditing && initialCategory ? (
          <View style={styles.lifecycleSection}>
            {initialCategory.archived_at === null ? (
              <Button
                variant="secondary"
                size="md"
                fullWidth
                title="Archive category"
                disabled={isBusy}
                accessibilityLabel={`Archive ${initialCategory.name}`}
                onPress={handleArchivePress}
              />
            ) : (
              <Button
                variant="secondary"
                size="md"
                fullWidth
                title="Restore category"
                disabled={isBusy}
                loading={isMutating}
                accessibilityLabel={`Restore ${initialCategory.name}`}
                onPress={handleRestorePress}
              />
            )}

            {canDelete ? (
              <Button
                variant="danger"
                size="md"
                fullWidth
                title="Delete category"
                disabled={isBusy}
                accessibilityLabel={`Delete ${initialCategory.name}`}
                onPress={handleDeletePress}
              />
            ) : (
              <View style={styles.inUseNotice}>
                <Text style={styles.inUseText}>
                  In use, so you can only archive it.
                </Text>
              </View>
            )}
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
  previewWrapper: {
    position: 'relative',
    alignSelf: 'flex-start',
    marginRight: shadowOffsets.sm.width,
    marginBottom: shadowOffsets.sm.height,
    maxWidth: '100%',
  },
  previewShadow: {
    position: 'absolute',
    top: shadowOffsets.sm.height,
    left: shadowOffsets.sm.width,
    right: -shadowOffsets.sm.width,
    bottom: -shadowOffsets.sm.height,
    backgroundColor: colors.border,
    borderRadius: radii.md,
  },
  previewChip: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.sm + 2,
    minHeight: 48,
  },
  previewName: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  previewTypeBadge: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    backgroundColor: colors.background,
  },
  previewTypeText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
  },
  nameContainer: {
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
  typeSelectorLocked: {
    opacity: 0.85,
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
    marginTop: 2,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  iconCell: {
    width: 52,
    height: 52,
    minWidth: 48,
    minHeight: 48,
    borderRadius: radii.md,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  colorGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  colorSwatch: {
    width: 52,
    height: 52,
    minWidth: 48,
    minHeight: 48,
    borderRadius: radii.md,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  colorSwatchSelected: {
    borderWidth: borderWidths.thick,
  },
  inlineError: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.negative,
    marginTop: 2,
  },
  actionsSection: {
    marginTop: spacing.sm,
  },
  lifecycleSection: {
    marginTop: spacing.xs,
    gap: spacing.sm,
  },
  inUseNotice: {
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    padding: spacing.md,
  },
  inUseText: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
  },
});

export default CategoryForm;
