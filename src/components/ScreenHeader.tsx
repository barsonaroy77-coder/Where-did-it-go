import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { borderWidths, colors, fonts, fontSizes, lineHeights, radii, spacing } from '@/theme';
import { ArrowLeftIcon, XIcon } from './icons';

export interface ScreenHeaderProps {
  title: string;
  onBack: () => void;
  backVariant?: 'back' | 'close';
  backAccessibilityLabel?: string;
  rightSlot?: React.ReactNode;
}

/**
 * Shared neobrutalist top header bar with an accessible >= 48dp back/close button
 * and wrapping title that scales cleanly with system font size.
 */
export const ScreenHeader: React.FC<ScreenHeaderProps> = ({
  title,
  onBack,
  backVariant = 'back',
  backAccessibilityLabel,
  rightSlot,
}) => {
  const insets = useSafeAreaInsets();
  const resolvedLabel =
    backAccessibilityLabel ?? (backVariant === 'close' ? 'Close' : 'Go back');

  return (
    <View
      style={[
        styles.header,
        { paddingTop: Math.max(insets?.top ?? 0, spacing.sm) + spacing.xs },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={resolvedLabel}
        onPress={onBack}
        hitSlop={8}
        style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}
      >
        {backVariant === 'close' ? (
          <XIcon size={20} color={colors.text} strokeWidth={2.5} />
        ) : (
          <ArrowLeftIcon size={20} color={colors.text} strokeWidth={2.5} />
        )}
      </Pressable>

      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>

      {rightSlot ? <View style={styles.rightSlot}>{rightSlot}</View> : <View style={styles.spacer} />}
    </View>
  );
};

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    borderBottomWidth: borderWidths.regular,
    borderBottomColor: colors.border,
    backgroundColor: colors.background,
    minHeight: 56,
  },
  backBtn: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: radii.md,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  backBtnPressed: {
    backgroundColor: colors.accent,
  },
  title: {
    flex: 1,
    fontFamily: fonts.bold,
    fontSize: fontSizes.xl,
    lineHeight: lineHeights.xl,
    color: colors.text,
    flexShrink: 1,
  },
  rightSlot: {
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  spacer: {
    width: 48,
  },
});

export default ScreenHeader;
