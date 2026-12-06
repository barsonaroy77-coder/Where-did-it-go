import React, { useMemo, useState } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import {
  borderWidths,
  colors,
  fonts,
  fontSizes,
  lineHeights,
  radii,
  spacing,
} from '@/theme';
import { CategoryIconBox } from '@/components/CategoryIconBox';
import { useLayoutMode } from '@/lib/fontScale';
import { formatMoneyDisplay } from '@/lib/money';
import {
  CategoryChartItem,
  buildCategoryBreakdownAccessibilityLabel,
  buildCategoryBreakdownCaption,
  buildCategoryTableRows,
} from './chartText';

export interface HorizontalBarListProps {
  items: readonly CategoryChartItem[];
  currencyCode: string;
  currencyDecimals: number;
  monthName: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Reusable neobrutalist HorizontalBarList for category spending breakdown:
 * - Colored CategoryIconBox, name, formatted amount, and integer percent
 * - Horizontal bar in the category's own color with black outline
 * - Visible caption, accessibilityLabel listing all values, and "Show numbers" table
 * - Responsive to large / xlarge system font scales
 */
export const HorizontalBarList: React.FC<HorizontalBarListProps> = React.memo(
  ({ items, currencyCode, currencyDecimals, monthName, style, testID }) => {
    const layoutMode = useLayoutMode();
    const [showNumbers, setShowNumbers] = useState(false);

    const isStacked = layoutMode !== 'normal';
    const barMinHeight =
      layoutMode === 'xlarge' ? 14 : layoutMode === 'large' ? 12 : 10;

    const maxAmount = useMemo(() => {
      let max = 0;
      for (const item of items) {
        if (item.amount > max) {
          max = item.amount;
        }
      }
      return max;
    }, [items]);

    const caption = useMemo(
      () =>
        buildCategoryBreakdownCaption(
          items,
          currencyCode,
          currencyDecimals,
          monthName
        ),
      [items, currencyCode, currencyDecimals, monthName]
    );

    const accessibilityLabel = useMemo(
      () =>
        buildCategoryBreakdownAccessibilityLabel(
          items,
          currencyCode,
          currencyDecimals,
          monthName
        ),
      [items, currencyCode, currencyDecimals, monthName]
    );

    const tableRows = useMemo(
      () => buildCategoryTableRows(items, currencyCode, currencyDecimals),
      [items, currencyCode, currencyDecimals]
    );

    return (
      <View style={[styles.wrapper, style]} testID={testID}>
        <View
          accessible={true}
          accessibilityRole="list"
          accessibilityLabel={accessibilityLabel}
          style={styles.listContainer}
        >
          {items.map((item) => {
            const amountFormatted = formatMoneyDisplay(
              item.amount,
              currencyDecimals,
              currencyCode,
              { sign: 'never' }
            );
            const widthRatio =
              maxAmount > 0 && item.amount > 0
                ? Math.max(4, Math.min(100, (item.amount / maxAmount) * 100))
                : 0;

            return (
              <View key={item.categoryId} style={styles.row}>
                <CategoryIconBox
                  iconName={item.icon}
                  color={item.color}
                  categoryName={item.name}
                  size={36}
                  iconSize={18}
                  strokeWidth={2.2}
                />

                <View style={styles.rowBody}>
                  <View
                    style={[
                      styles.labelLine,
                      isStacked && styles.labelLineStacked,
                    ]}
                  >
                    <Text style={styles.categoryName}>{item.name}</Text>
                    <Text style={styles.amountPercentText}>
                      {amountFormatted}{' '}
                      <Text style={styles.percentText}>({item.percent}%)</Text>
                    </Text>
                  </View>

                  <View
                    style={[
                      styles.barTrack,
                      { minHeight: barMinHeight },
                    ]}
                  >
                    {widthRatio > 0 ? (
                      <View
                        style={[
                          styles.barFill,
                          {
                            width: `${widthRatio}%`,
                            minHeight: barMinHeight - 3,
                            backgroundColor: item.color || colors.accent,
                          },
                        ]}
                      />
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })}
        </View>

        <View
          style={[
            styles.footerRow,
            isStacked && styles.footerRowStacked,
          ]}
        >
          <Text style={[styles.captionText, isStacked && styles.captionTextStacked]}>
            {caption}
          </Text>

          {items.length > 0 ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                showNumbers ? 'Hide numbers table' : 'Show numbers table'
              }
              accessibilityState={{ expanded: showNumbers }}
              onPress={() => setShowNumbers((prev) => !prev)}
              hitSlop={8}
              testID={testID ? `${testID}-toggle` : undefined}
              style={({ pressed }) => [
                styles.toggleBtn,
                pressed && styles.toggleBtnPressed,
              ]}
            >
              <Text style={styles.toggleText}>
                {showNumbers ? 'Hide numbers' : 'Show numbers'}
              </Text>
            </Pressable>
          ) : null}
        </View>

        {showNumbers && tableRows.length > 0 ? (
          <View
            style={styles.tableContainer}
            testID={testID ? `${testID}-table` : undefined}
            accessibilityLabel="Category breakdown numbers table"
          >
            {!isStacked ? (
              <View style={[styles.tableRow, styles.tableHeaderRow]}>
                <Text style={[styles.headerCell, styles.catCol]}>Category</Text>
                <Text style={[styles.headerCell, styles.numCol]}>Spent</Text>
                <Text style={[styles.headerCell, styles.pctCol]}>Share</Text>
              </View>
            ) : null}

            {tableRows.map((row, idx) => {
              const isLast = idx === tableRows.length - 1;
              if (isStacked) {
                return (
                  <View
                    key={row.key}
                    style={[styles.stackedTableRow, !isLast && styles.rowDivider]}
                  >
                    <Text style={styles.stackedCatName}>{row.name}</Text>
                    <Text style={styles.stackedCatValues}>
                      {row.amount} • {row.percent}
                    </Text>
                  </View>
                );
              }
              return (
                <View
                  key={row.key}
                  style={[styles.tableRow, !isLast && styles.rowDivider]}
                >
                  <Text style={[styles.cellText, styles.catCol]}>
                    {row.name}
                  </Text>
                  <Text style={[styles.cellText, styles.numCol]}>
                    {row.amount}
                  </Text>
                  <Text style={[styles.cellText, styles.pctCol]}>
                    {row.percent}
                  </Text>
                </View>
              );
            })}
          </View>
        ) : null}
      </View>
    );
  }
);

HorizontalBarList.displayName = 'HorizontalBarList';

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  listContainer: {
    gap: spacing.sm + 2,
    marginTop: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    gap: spacing.xs,
  },
  labelLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  labelLineStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: 2,
  },
  categoryName: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.text,
    flexShrink: 1,
  },
  amountPercentText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.text,
    flexShrink: 1,
  },
  percentText: {
    fontFamily: fonts.medium,
    color: colors.textSecondary,
  },
  barTrack: {
    width: '100%',
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radii.sm,
    overflow: 'hidden',
    justifyContent: 'center',
  },
  barFill: {
    borderRightWidth: 1.5,
    borderRightColor: colors.border,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  footerRowStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
  },
  captionText: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    flexShrink: 1,
    flex: 1,
  },
  captionTextStacked: {
    flex: 0,
    width: '100%',
  },
  toggleBtn: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.sm,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBtnPressed: {
    backgroundColor: colors.accent,
  },
  toggleText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.text,
  },
  tableContainer: {
    marginTop: spacing.sm,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    borderRadius: radii.sm,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
  },
  tableHeaderRow: {
    backgroundColor: colors.surface,
    borderBottomWidth: borderWidths.regular,
    borderBottomColor: colors.border,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#D4D0C5',
  },
  headerCell: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.text,
  },
  cellText: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.text,
    flexShrink: 1,
  },
  catCol: {
    flex: 1.5,
  },
  numCol: {
    flex: 1,
    textAlign: 'right',
  },
  pctCol: {
    flex: 0.7,
    textAlign: 'right',
  },
  stackedTableRow: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    gap: 2,
  },
  stackedCatName: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.text,
  },
  stackedCatValues: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
  },
});

export default HorizontalBarList;
