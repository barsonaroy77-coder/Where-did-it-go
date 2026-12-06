import React from 'react';
import { View, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { colors, borderWidths, radii } from '@/theme';

export interface SegmentedProgressProps {
  /**
   * Progress between 0 and 1 (clamped).
   * Filled segments = Math.floor(clamped * 10).
   */
  progress: number;
  /**
   * Accessibility label for screen readers (e.g. "Savings goal 80 percent reached").
   */
  accessibilityLabel: string;
  /**
   * Color for filled segments (defaults to colors.accent = #FFE600).
   */
  fillColor?: string;
  /**
   * Color for unfilled segments (defaults to #FAF7EE).
   */
  unfilledColor?: string;
  /**
   * Height of the progress bar (defaults to 16).
   */
  height?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Calculates number of filled segments (out of 10) for a given progress.
 * Formula: floor(clamp(0, progress, 1) * 10).
 */
export function calculateFilledSegments(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  const clamped = Math.min(1, Math.max(0, progress));
  return Math.floor(clamped * 10);
}

/**
 * Reusable 10-Segment Progress Bar in Neobrutalist style.
 */
export const SegmentedProgress: React.FC<SegmentedProgressProps> = ({
  progress,
  accessibilityLabel,
  fillColor = colors.accent,
  unfilledColor = colors.background,
  height = 16,
  style,
  testID,
}) => {
  const clampedProgress = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  const filledCount = calculateFilledSegments(clampedProgress);

  return (
    <View
      testID={testID}
      accessible={true}
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{
        min: 0,
        max: 100,
        now: Math.round(clampedProgress * 100),
      }}
      style={[
        styles.container,
        { height },
        style,
      ]}
    >
      {Array.from({ length: 10 }).map((_, index) => {
        const isFilled = index < filledCount;
        return (
          <View
            key={index}
            testID={testID ? `${testID}-segment-${index}` : undefined}
            style={[
              styles.segment,
              {
                backgroundColor: isFilled ? fillColor : unfilledColor,
              },
              index < 9 && styles.segmentDivider,
              index === 0 && styles.firstSegment,
              index === 9 && styles.lastSegment,
            ]}
          />
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    width: '100%',
    backgroundColor: colors.surface,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  segment: {
    flex: 1,
    height: '100%',
  },
  segmentDivider: {
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  firstSegment: {
    borderTopLeftRadius: radii.full,
    borderBottomLeftRadius: radii.full,
  },
  lastSegment: {
    borderTopRightRadius: radii.full,
    borderBottomRightRadius: radii.full,
  },
});

export default SegmentedProgress;
