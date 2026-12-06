import React, { useCallback, useMemo, useState } from 'react';
import {
  LayoutChangeEvent,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import Svg, {
  Circle,
  Line,
  Polyline,
  Text as SvgText,
} from 'react-native-svg';
import { colors, fonts, spacing } from '@/theme';
import { useLayoutMode } from '@/lib/fontScale';
import { computeLineChartGeometry } from './chartGeometry';
import {
  MonthlyChartPoint,
  buildSavingsTrendAccessibilityLabel,
  buildSavingsTrendCaption,
  getMonthInitial,
} from './chartText';
import { MonthlyNumbersSection } from './MonthlyNumbersSection';

export interface LineChartProps {
  items: readonly MonthlyChartPoint[];
  currencyCode: string;
  currencyDecimals: number;
  height?: number;
  width?: number;
  caption?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Reusable neobrutalist LineChart built with react-native-svg:
 * - Width measured from onLayout (or optional width prop)
 * - Horizontal baseline at 0 when any value is negative
 * - Flat black polyline with round dots
 * - Negative points red, positive/zero points black
 * - Last point highlighted yellow with black outline
 * - Month initials under points
 * - Accessible label, visible caption, and "Show numbers" table toggle
 */
export const LineChart: React.FC<LineChartProps> = React.memo(
  ({
    items,
    currencyCode,
    currencyDecimals,
    height = 140,
    width,
    caption: captionOverride,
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

    const values = useMemo(() => items.map((i) => i.saved), [items]);

    const geometry = useMemo(
      () =>
        computeLineChartGeometry(values, chartWidth, scaledHeight, {
          top: 14,
          right: 16,
          bottom: bottomPadding,
          left: 16,
        }),
      [values, chartWidth, scaledHeight, bottomPadding]
    );

    const caption = useMemo(
      () => captionOverride ?? buildSavingsTrendCaption(items),
      [captionOverride, items]
    );

    const accessibilityLabel = useMemo(
      () =>
        buildSavingsTrendAccessibilityLabel(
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
        <View
          onLayout={handleLayout}
          style={[styles.chartBox, { minHeight: scaledHeight }]}
          accessible={true}
          accessibilityRole="image"
          accessibilityLabel={accessibilityLabel}
        >
          {chartWidth > 0 && geometry.points.length > 0 ? (
            <Svg
              width={chartWidth}
              height={scaledHeight}
              viewBox={`0 0 ${chartWidth} ${scaledHeight}`}
              style={styles.svg}
            >
              {/* Horizontal baseline at 0 when any value is negative */}
              {geometry.zeroY !== null ? (
                <Line
                  x1={geometry.plotLeft}
                  y1={geometry.zeroY}
                  x2={geometry.plotRight}
                  y2={geometry.zeroY}
                  stroke={colors.border}
                  strokeWidth={1.25}
                  strokeDasharray="4 3"
                />
              ) : null}

              {/* Flat black connecting line */}
              {geometry.points.length > 1 ? (
                <Polyline
                  points={geometry.polylinePoints}
                  fill="none"
                  stroke={colors.border}
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : null}

              {/* Data dots and month initials */}
              {geometry.points.map((pt, idx) => {
                const dotFill = pt.isLast
                  ? colors.accent
                  : pt.isNegative
                  ? colors.negative
                  : colors.text;
                const dotRadius = pt.isLast ? 6 : 4.5;
                const dotStroke = pt.isLast ? colors.border : 'none';
                const dotStrokeWidth = pt.isLast ? 2.5 : 0;

                return (
                  <React.Fragment key={items[idx]?.month ?? idx}>
                    <Circle
                      cx={pt.x}
                      cy={pt.y}
                      r={dotRadius}
                      fill={dotFill}
                      stroke={dotStroke}
                      strokeWidth={dotStrokeWidth}
                    />
                    <SvgText
                      x={pt.x}
                      y={scaledHeight - 6}
                      textAnchor="middle"
                      fontFamily={fonts.bold}
                      fontSize={String(labelFontSize)}
                      fontWeight="bold"
                      fill={colors.text}
                    >
                      {monthInitials[idx]}
                    </SvgText>
                  </React.Fragment>
                );
              })}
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

LineChart.displayName = 'LineChart';

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  chartBox: {
    width: '100%',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  svg: {
    overflow: 'visible',
  },
});

export default LineChart;
