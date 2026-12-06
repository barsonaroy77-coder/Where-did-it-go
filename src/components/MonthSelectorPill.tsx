import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View, StyleProp, ViewStyle } from 'react-native';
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
import { CalendarIcon, ChevronLeftIcon, ChevronRightIcon } from '@/components/icons';
import { useMonth } from '@/lib/MonthProvider';
import { FULL_MONTH_NAMES } from '@/lib/goalForm';

export interface MonthSelectorPillProps {
  selectedMonth?: string;
  canGoNext?: boolean;
  onPrevious?: () => void;
  onNext?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Shared neobrutalist month selector pill wired to MonthProvider by default.
 * Provides >= 48dp touch targets for both navigation arrows.
 */
export const MonthSelectorPill: React.FC<MonthSelectorPillProps> = ({
  selectedMonth: propMonth,
  canGoNext: propCanGoNext,
  onPrevious: propOnPrevious,
  onNext: propOnNext,
  style,
  testID,
}) => {
  const monthCtx = useMonth();
  const selectedMonth = propMonth ?? monthCtx.selectedMonth;
  const canGoNext = propCanGoNext ?? monthCtx.canGoNext;
  const goToPrevious = propOnPrevious ?? monthCtx.goToPrevious;
  const goToNext = propOnNext ?? monthCtx.goToNext;

  const { monthName, year } = useMemo(() => {
    const [y, m] = selectedMonth.split('-');
    const mIndex = parseInt(m, 10) - 1;
    return {
      monthName: FULL_MONTH_NAMES[mIndex] ?? m,
      year: y,
    };
  }, [selectedMonth]);

  return (
    <View style={[styles.wrapper, style]} testID={testID}>
      <View pointerEvents="none" style={styles.shadow} />
      <View style={styles.pill}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          onPress={goToPrevious}
          hitSlop={8}
          style={({ pressed }) => [styles.arrowBtn, pressed && styles.arrowPressed]}
        >
          <ChevronLeftIcon size={18} color={colors.text} strokeWidth={2.5} />
        </Pressable>

        <View style={styles.center}>
          <CalendarIcon size={16} color={colors.text} strokeWidth={2.2} />
          <Text
            style={styles.label}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            {monthName} {year}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Next month"
          accessibilityState={{ disabled: !canGoNext }}
          disabled={!canGoNext}
          onPress={goToNext}
          hitSlop={8}
          style={({ pressed }) => [
            styles.arrowBtn,
            !canGoNext && styles.arrowDisabled,
            pressed && canGoNext && styles.arrowPressed,
          ]}
        >
          <ChevronRightIcon
            size={18}
            color={canGoNext ? colors.text : colors.textMuted}
            strokeWidth={2.5}
          />
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    position: 'relative',
    marginRight: shadowOffsets.sm.width,
    marginBottom: shadowOffsets.sm.height,
  },
  shadow: {
    position: 'absolute',
    top: shadowOffsets.sm.height,
    left: shadowOffsets.sm.width,
    width: '100%',
    height: '100%',
    backgroundColor: colors.border,
    borderRadius: radii.full,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.full,
    paddingHorizontal: spacing.xs,
    minHeight: 48,
  },
  arrowBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.full,
  },
  arrowPressed: {
    backgroundColor: colors.background,
  },
  arrowDisabled: {
    opacity: 0.35,
  },
  center: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs + 2,
    paddingHorizontal: spacing.xs,
    flexShrink: 1,
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
});

export default MonthSelectorPill;
