import React, { useCallback, useMemo, useState } from 'react';
import {
  LayoutChangeEvent,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { G, Line, Rect, Text as SvgText } from 'react-native-svg';
import {
  borderWidths,
  colors,
  fonts,
  fontSizes,
  lineHeights,
  radii,
  spacing,
} from '@/theme';
import { useLayoutMode } from '@/lib/fontScale';
import { computeGroupedBarGeometry } from './chartGeometry';
import {
  MonthlyChartPoint,
  buildIncomeSpentAccessibilityLabel,
  buildIncomeSpentCaption,
  getMonthInitial,
} from './chartText';
import { MonthlyNumbersSection } from './MonthlyNumbersSection';

export interface GroupedBarChartProps {
  items: readonly MonthlyChartPoint[];
  currencyCode: string;
  currencyDecimals: number;
  height?: number;
  width?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Reusable neobrutalist GroupedBarChart built with react-native-svg:
 * - Per month two bars: Income (green, left) and Spent (red, right) with thin black outlines
 * - Text legend with "Income" and "Spent" labels
 * - Month initials under the bar pairs
 * - Visible caption, accessibilityLabel listing all values, and "Show numbers" table toggle
 */
export const GroupedBarChart: React.FC<GroupedBarChartProps> = React.memo(
  ({
    items,
    currencyCode,
    currencyDecimals,
    height = 160,
    width,
    style,
    testID,
  }) => {
    const layoutMode = useLayoutMode();
    const [measuredWidth, setMeasuredWidth] = useState<number>(width ?? 0);

    const handleLayout = useCallback(
      (event: LayoutChangeEvent) => {
        if (width !== undefined) return;
        const nextWidth = Math.floor(event.nativeEvent.layout.width);
        if (nextWidth > 0 && nextWidth !== measuredWidth) {
          setMeasuredWidth(nextWidth);
        }
      },
      [width, measuredWidth]
    );

    const chartScale =
      layoutMode === 'xlarge' ? 1.25 : layoutMode === 'large' ? 1.12 : 1;
    const scaledHeight = Math.round(height * chartScale);
    const labelFontSize = layoutMode === 'xlarge' ? 14 : layoutMode === 'large' ? 13 : 12;
    const bottomPadding = Math.round(24 * chartScale);
    const chartWidth = width ?? measuredWidth;

    const entries = useMemo(
      () => items.map((item) => ({ income: item.income, spent: item.spent })),
      [items]
    );

    const geometry = useMemo(
      () =>
        computeGroupedBarGeometry(entries, chartWidth, scaledHeight, {
          top: 12,
          right: 8,
          bottom: bottomPadding,
          left: 8,
        }),
      [entries, chartWidth, scaledHeight, bottomPadding]
    );

    const caption = useMemo(
      () => buildIncomeSpentCaption(items, currencyCode, currencyDecimals),
      [items, currencyCode, currencyDecimals]
    );

    const accessibilityLabel = useMemo(
      () =>
        buildIncomeSpentAccessibilityLabel(
          items,
          currencyCode,
          currencyDecimals
        ),
      [items, currencyCode, currencyDecimals]
    );

    const monthInitials = useMemo(
      () => items.map((item) => getMonthInitial(item.month)),
      [items]
    );

    return (
      <View style={[styles.wrapper, style]} testID={testID}>
        {/* Text + Color Legend (colors are never the only signal) */}
        <View style={styles.legendRow} accessible={false}>
          <View style={styles.legendItem}>
            <View style={[styles.legendSwatch, styles.incomeSwatch]} />
            <Text style={styles.legendText}>Income</Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.legendSwatch, styles.spentSwatch]} />
            <Text style={styles.legendText}>Spent</Text>
          </View>
        </View>

        <View
          onLayout={handleLayout}
          style={[styles.chartBox, { minHeight: scaledHeight }]}
          accessible={true}
          accessibilityRole="image"
          accessibilityLabel={accessibilityLabel}
        >
          {chartWidth > 0 && geometry.items.length > 0 ? (
            <Svg
              width={chartWidth}
              height={scaledHeight}
              viewBox={`0 0 ${chartWidth} ${scaledHeight}`}
              style={styles.svg}
            >
              {/* Baseline */}
              <Line
                x1={8}
                y1={geometry.baselineY}
                x2={Math.max(8, chartWidth - 8)}
                y2={geometry.baselineY}
                stroke={colors.border}
                strokeWidth={1.5}
              />

              {geometry.items.map((bar, idx) => (
                <G key={items[idx]?.month ?? idx}>
                  {/* Income bar (green, left) */}
                  {bar.incomeHeight > 0 ? (
                    <Rect
                      x={bar.incomeX}
                      y={bar.incomeY}
                      width={bar.barWidth}
                      height={bar.incomeHeight}
                      fill={colors.positive}
                      stroke={colors.border}
                      strokeWidth={1.5}
                      rx={2}
                    />
                  ) : (
                    <Rect
                      x={bar.incomeX}
                      y={bar.baselineY - 2}
                      width={bar.barWidth}
                      height={2}
                      fill={colors.positive}
                      stroke={colors.border}
                      strokeWidth={1}
                    />
                  )}

                  {/* Spent bar (red, right) */}
                  {bar.spentHeight > 0 ? (
                    <Rect
                      x={bar.spentX}
                      y={bar.spentY}
                      width={bar.barWidth}
                      height={bar.spentHeight}
                      fill={colors.negative}
                      stroke={colors.border}
                      strokeWidth={1.5}
                      rx={2}
                    />
                  ) : (
                    <Rect
                      x={bar.spentX}
                      y={bar.baselineY - 2}
                      width={bar.barWidth}
                      height={2}
                      fill={colors.negative}
                      stroke={colors.border}
                      strokeWidth={1}
                    />
                  )}

                  {/* Month initial */}
                  <SvgText
                    x={bar.centerX}
                    y={scaledHeight - 6}
                    textAnchor="middle"
                    fontFamily={fonts.bold}
                    fontSize={String(labelFontSize)}
                    fontWeight="bold"
                    fill={colors.text}
                  >
                    {monthInitials[idx]}
                  </SvgText>
                </G>
              ))}
            </Svg>
          ) : null}
        </View>

        <MonthlyNumbersSection
          items={items}
          currencyCode={currencyCode}
          currencyDecimals={currencyDecimals}
          caption={caption}
          toggleTestID={testID ? `${testID}-toggle` : undefined}
          tableTestID={testID ? `${testID}-table` : undefined}
        />
      </View>
    );
  }
);

GroupedBarChart.displayName = 'GroupedBarChart';

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.xs,
    marginBottom: spacing.xs,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    flexShrink: 1,
  },
  legendSwatch: {
    width: 12,
    height: 12,
    borderRadius: radii.sm - 1,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
  },
  incomeSwatch: {
    backgroundColor: colors.positive,
  },
  spentSwatch: {
    backgroundColor: colors.negative,
  },
  legendText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.text,
    flexShrink: 1,
  },
  chartBox: {
    width: '100%',
    justifyContent: 'center',
  },
  svg: {
    overflow: 'visible',
  },
});

export default GroupedBarChart;
