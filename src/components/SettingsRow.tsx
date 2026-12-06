import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, fontSizes, lineHeights, spacing } from '@/theme';
import { useLayoutMode } from '@/lib/fontScale';
import { ChevronRightIcon } from './icons';

export interface SettingsRowProps {
  label: string;
  value?: string;
  onPress: () => void;
  showChevron?: boolean;
  isLast?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}

/**
 * Reusable row for grouped Settings cards.
 * Displays a label, optional trailing value, and optional chevron.
 */
export const SettingsRow: React.FC<SettingsRowProps> = ({
  label,
  value,
  onPress,
  showChevron = true,
  isLast = false,
  destructive = false,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
  testID,
}) => {
  const layoutMode = useLayoutMode();
  const resolvedLabel = accessibilityLabel ?? (value ? `${label}, ${value}` : label);

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={resolvedLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        !isLast && styles.rowDivider,
        pressed && !disabled && styles.rowPressed,
        disabled && styles.rowDisabled,
      ]}
    >
      <View
        style={[
          styles.textGroup,
          layoutMode === 'xlarge' && styles.textGroupStacked,
        ]}
      >
        <Text style={[styles.label, destructive && styles.labelDestructive]}>{label}</Text>
        {value ? <Text style={styles.value}>{value}</Text> : null}
      </View>

      {showChevron ? (
        <ChevronRightIcon size={18} color={colors.text} strokeWidth={2.2} />
      ) : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 52,
    paddingVertical: spacing.sm + 4,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.surface,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#EAEAEA',
  },
  rowPressed: {
    backgroundColor: colors.background,
  },
  rowDisabled: {
    opacity: 0.6,
  },
  textGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  textGroupStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  labelDestructive: {
    color: colors.negative,
  },
  value: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    flexShrink: 1,
  },
});

export default SettingsRow;
