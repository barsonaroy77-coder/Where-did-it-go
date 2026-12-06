import React from 'react';
import { View, StyleSheet, StyleProp, ViewStyle, Text } from 'react-native';
import Svg, { Rect, Text as SvgText, G } from 'react-native-svg';
import { colors, fonts, fontSizes, lineHeights, spacing, borderWidths } from '@/theme';
import { formatMoneyDisplay } from '@/lib/money';

export interface BarChartItem {
  date: string; // 'YYYY-MM-DD'
  dayInitial: string; // 'M', 'T', 'W', etc.
  dayName: string; // 'Monday', 'Tuesday', etc.
  amount: number; // minor units
}

export interface BarChartProps {
  items: BarChartItem[];
  currencyCode: string;
  currencyDecimals: number;
  height?: number;
  width?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export interface BarValueLabelLayout {
  text: string;
  x: number;
  textAnchor: 'start' | 'middle' | 'end';
}

/**
 * Calculates the positioning and text content for the highest bar's value label:
 * - Keeps label fully inside chart bounds [padding, chartWidth - padding].
 * - Clamps x position to chart bounds.
 * - Right-aligns ('end') when near the right edge.
 * - Left-aligns ('start') when near the left edge.
 * - Middle-aligns ('middle') otherwise.
 * - At narrow widths (or when full text does not fit), drops decimals only if it still does not fit.
 */
export function resolveBarValueLabel(
  amount: number,
  currencyDecimals: number,
  currencyCode: string,
  barX: number,
  barWidth: number,
  chartWidth: number
): BarValueLabelLayout {
  const fullText = formatMoneyDisplay(amount, currencyDecimals, currencyCode, { sign: 'never' });
  const dotIndex = fullText.lastIndexOf('.');
  const withoutDecimalsText = dotIndex !== -1 ? fullText.slice(0, dotIndex) : fullText;

  const charWidth = 7.5;
  const padding = 4;
  const maxAvailableWidth = chartWidth - padding * 2;

  const fullEstimatedWidth = fullText.length * charWidth;
  const noDecimalsEstimatedWidth = withoutDecimalsText.length * charWidth;

  let text = fullText;
  let estimatedWidth = fullEstimatedWidth;

  // Decide if decimals should be dropped:
  // Drop decimals if full text exceeds maximum allowed width, or at narrow widths (< 280) when it doesn't fit
  if (currencyDecimals > 0) {
    if (fullEstimatedWidth > maxAvailableWidth) {
      text = withoutDecimalsText;
      estimatedWidth = noDecimalsEstimatedWidth;
    } else if (chartWidth < 280) {
      const slotWidth = chartWidth / 7;
      if (fullEstimatedWidth > slotWidth * 1.5 || fullEstimatedWidth > maxAvailableWidth * 0.25) {
        text = withoutDecimalsText;
        estimatedWidth = noDecimalsEstimatedWidth;
      }
    }
  }

  const centerX = barX + barWidth / 2;
  const halfWidth = estimatedWidth / 2;

  let textAnchor: 'start' | 'middle' | 'end';
  let x: number;

  if (centerX + halfWidth > chartWidth - padding) {
    // Near right edge: right-align and clamp to right bound
    textAnchor = 'end';
    x = Math.min(barX + barWidth, chartWidth - padding);
  } else if (centerX - halfWidth < padding) {
    // Near left edge: left-align and clamp to left bound
    textAnchor = 'start';
    x = Math.max(barX, padding);
  } else {
    // Centered over bar, clamped within bounds
    textAnchor = 'middle';
    x = Math.max(padding + halfWidth, Math.min(chartWidth - padding - halfWidth, centerX));
  }

  return { text, x, textAnchor };
}

/**
 * Builds the visible one-line caption:
 * "Total <X>, highest day <Day> <Y>"
 * (or "No spending in these days" if all 7 days are 0)
 */
export function buildChartCaption(
  items: readonly BarChartItem[],
  currencyCode: string,
  decimals: number
): string {
  if (items.length === 0) {
    return 'No spending in these days';
  }

  let total = 0;
  let highestItem = items[0];

  for (const item of items) {
    total += item.amount;
    if (item.amount > highestItem.amount) {
      highestItem = item;
    }
  }

  if (total === 0) {
    return 'No spending in these days';
  }

  const totalFormatted = formatMoneyDisplay(total, decimals, currencyCode, { sign: 'never' });
  const highestFormatted = formatMoneyDisplay(highestItem.amount, decimals, currencyCode, { sign: 'never' });

  return `Total ${totalFormatted}, highest day ${highestItem.dayName} ${highestFormatted}`;
}

/**
 * Builds accessibilityLabel on the chart listing all 7 days and amounts.
 */
export function buildChartAccessibilityLabel(
  items: readonly BarChartItem[],
  currencyCode: string,
  decimals: number
): string {
  if (items.length === 0) {
    return 'No spending in these days';
  }

  const allZero = items.every((i) => i.amount === 0);
  if (allZero) {
    return 'Spending last 7 days: no spending in these days';
  }

  const dayParts = items.map((item) => {
    const amtStr = formatMoneyDisplay(item.amount, decimals, currencyCode, { sign: 'never' });
    return `${item.dayName} ${amtStr}`;
  });

  return `Daily spending last 7 days: ${dayParts.join(', ')}`;
}

/**
 * Reusable BarChart component built with react-native-svg:
 * - Flat bars with thin black outline
 * - Highest day in yellow, others cream/grey
 * - Day initials under the bars
 * - Value label ONLY on the highest bar
 * - Accessible with textual equivalent
 */
export const BarChart: React.FC<BarChartProps> = ({
  items,
  currencyCode,
  currencyDecimals,
  height = 140,
  width,
  style,
  testID,
}) => {
  const isAllZero = items.every((i) => i.amount === 0);

  if (isAllZero || items.length === 0) {
    return (
      <View style={[styles.emptyContainer, style]} testID={testID}>
        <Text style={styles.emptyText}>No spending in these days</Text>
      </View>
    );
  }

  // Find the highest day (first occurrence if tied)
  let maxAmount = 0;
  let maxIndex = -1;
  for (let i = 0; i < items.length; i++) {
    if (items[i].amount > maxAmount) {
      maxAmount = items[i].amount;
      maxIndex = i;
    }
  }

  const totalWidth = width ?? 320;
  const totalHeight = height;
  const topMargin = 26; // Room for value label on highest bar
  const bottomMargin = 24; // Room for day initials
  const baselineY = totalHeight - bottomMargin;
  const maxBarHeight = baselineY - topMargin;

  const count = items.length;
  const slotWidth = totalWidth / count;
  const barWidth = Math.min(30, slotWidth - 10);

  const accessibilityLabel = buildChartAccessibilityLabel(items, currencyCode, currencyDecimals);

  return (
    <View
      style={[styles.container, style]}
      testID={testID}
      accessible={true}
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
    >
      <Svg
        width="100%"
        height={totalHeight}
        viewBox={`0 0 ${totalWidth} ${totalHeight}`}
        style={styles.svg}
      >
        {items.map((item, index) => {
          const isHighest = index === maxIndex && maxAmount > 0;
          const barHeight =
            maxAmount > 0
              ? Math.max(item.amount > 0 ? 4 : 0, (item.amount / maxAmount) * maxBarHeight)
              : 0;

          const barX = index * slotWidth + (slotWidth - barWidth) / 2;
          const barY = baselineY - barHeight;
          const centerX = barX + barWidth / 2;

          const fillColor = isHighest ? colors.accent : '#EBE7DF';

          // Format value label for highest bar using resolveBarValueLabel
          const labelLayout = isHighest
            ? resolveBarValueLabel(
                item.amount,
                currencyDecimals,
                currencyCode,
                barX,
                barWidth,
                totalWidth
              )
            : null;

          return (
            <G key={item.date || index}>
              {/* Value label ONLY on the highest bar, clamped and aligned */}
              {labelLayout ? (
                <SvgText
                  x={labelLayout.x}
                  y={barY - 6}
                  textAnchor={labelLayout.textAnchor}
                  fontFamily={fonts.bold}
                  fontSize="12"
                  fontWeight="bold"
                  fill={colors.text}
                >
                  {labelLayout.text}
                </SvgText>
              ) : null}

              {/* Bar Rect */}
              {barHeight > 0 ? (
                <Rect
                  x={barX}
                  y={barY}
                  width={barWidth}
                  height={barHeight}
                  fill={fillColor}
                  stroke={colors.border}
                  strokeWidth="1.5"
                  rx="2"
                />
              ) : (
                /* Flat base dot/line for zero spending */
                <Rect
                  x={barX}
                  y={baselineY - 2}
                  width={barWidth}
                  height={2}
                  fill="#EBE7DF"
                  stroke={colors.border}
                  strokeWidth="1"
                />
              )}

              {/* Day initial under the bar */}
              <SvgText
                x={centerX}
                y={baselineY + 16}
                textAnchor="middle"
                fontFamily={fonts.bold}
                fontSize="12"
                fontWeight="bold"
                fill={colors.text}
              >
                {item.dayInitial}
              </SvgText>
            </G>
          );
        })}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: spacing.xs,
  },
  svg: {
    overflow: 'visible',
  },
  emptyContainer: {
    paddingVertical: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: 8,
    marginVertical: spacing.sm,
  },
  emptyText: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
  },
});

export default BarChart;
