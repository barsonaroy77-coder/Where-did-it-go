import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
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
import {
  MonthlyChartPoint,
  buildMonthlyChartTableRows,
} from './chartText';

export interface MonthlyNumbersSectionProps {
  items: readonly MonthlyChartPoint[];
  currencyCode: string;
  currencyDecimals: number;
  caption: string;
  tableTestID?: string;
  toggleTestID?: string;
}

/**
 * Shared caption + "Show numbers" toggle + plain monthly table
 * used by LineChart and GroupedBarChart.
 */
export const MonthlyNumbersSection: React.FC<MonthlyNumbersSectionProps> = React.memo(
  ({
    items,
    currencyCode,
    currencyDecimals,
    caption,
    tableTestID,
    toggleTestID,
  }) => {
    const layoutMode = useLayoutMode();
    const [showNumbers, setShowNumbers] = useState(false);

    const tableRows = useMemo(
      () => buildMonthlyChartTableRows(items, currencyCode, currencyDecimals),
      [items, currencyCode, currencyDecimals]
    );

    const isStacked = layoutMode !== 'normal';

    return (
      <View style={styles.wrapper}>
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
              testID={toggleTestID}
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
            testID={tableTestID}
            accessibilityLabel="Monthly chart numbers table"
          >
            {!isStacked ? (
              <View style={[styles.tableRow, styles.tableHeaderRow]}>
                <Text style={[styles.headerCell, styles.monthCol]}>Month</Text>
                <Text style={[styles.headerCell, styles.numCol]}>Income</Text>
                <Text style={[styles.headerCell, styles.numCol]}>Spent</Text>
                <Text style={[styles.headerCell, styles.numCol]}>Saved</Text>
              </View>
            ) : null}

            {tableRows.map((row, idx) => {
              const isLast = idx === tableRows.length - 1;
              if (isStacked) {
                return (
                  <View
                    key={row.key}
                    style={[
                      styles.stackedRow,
                      !isLast && styles.rowDivider,
                    ]}
                  >
                    <Text style={styles.stackedMonth}>{row.monthLabel}</Text>
                    <View style={styles.stackedValues}>
                      <Text style={styles.stackedValueText}>
                        Income: <Text style={styles.incomeText}>{row.income}</Text>
                      </Text>
                      <Text style={styles.stackedValueText}>
                        Spent: <Text style={styles.spentText}>{row.spent}</Text>
                      </Text>
                      <Text style={styles.stackedValueText}>
                        Saved: <Text style={styles.savedText}>{row.saved}</Text>
                      </Text>
                    </View>
                  </View>
                );
              }

              return (
                <View
                  key={row.key}
                  style={[styles.tableRow, !isLast && styles.rowDivider]}
                >
                  <Text style={[styles.cellText, styles.monthCol]}>
                    {row.monthLabel}
                  </Text>
                  <Text style={[styles.cellText, styles.numCol, styles.incomeText]}>
                    {row.income}
                  </Text>
                  <Text style={[styles.cellText, styles.numCol, styles.spentText]}>
                    {row.spent}
                  </Text>
                  <Text style={[styles.cellText, styles.numCol, styles.savedText]}>
                    {row.saved}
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

MonthlyNumbersSection.displayName = 'MonthlyNumbersSection';

const styles = StyleSheet.create({
  wrapper: {
    marginTop: spacing.xs,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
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
  monthCol: {
    flex: 1.1,
  },
  numCol: {
    flex: 1,
    textAlign: 'right',
  },
  incomeText: {
    color: colors.positive,
  },
  spentText: {
    color: colors.negative,
  },
  savedText: {
    color: colors.text,
    fontFamily: fonts.bold,
  },
  stackedRow: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    gap: spacing.xs,
  },
  stackedMonth: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.text,
  },
  stackedValues: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: spacing.md,
    rowGap: spacing.xs,
  },
  stackedValueText: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    flexShrink: 1,
  },
});
