import React, { useCallback, useRef } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import ReanimatedSwipeable, {
  SwipeableMethods,
} from 'react-native-gesture-handler/ReanimatedSwipeable';
import {
  colors,
  fonts,
  fontSizes,
  lineHeights,
  radii,
  spacing,
} from '@/theme';
import { TransactionWithCategoryRow } from '@/db/repositories/transactions';
import { TrashIcon } from '@/components/icons';
import { CategoryIconBox } from '@/components/CategoryIconBox';
import { formatMinorUnits } from '@/lib/money';
import { resolveTransactionTitles } from '@/lib/transactionsFilters';
import { useLayoutMode } from '@/lib/fontScale';

export interface TransactionRowItemProps {
  transaction: TransactionWithCategoryRow;
  isLast: boolean;
  onEdit: (id: string) => void;
  onDelete: (tx: TransactionWithCategoryRow) => void;
  currencySymbol: string;
  currencyDecimals: number;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function formatDateForVoice(dateStr: string): string {
  const [, mStr, dStr] = dateStr.split('-');
  const mIndex = parseInt(mStr, 10) - 1;
  const monthName = MONTH_NAMES[mIndex] || mStr;
  const dayNum = parseInt(dStr, 10);
  return `${monthName} ${dayNum}`;
}

export const TransactionRowItemComponent: React.FC<TransactionRowItemProps> = ({
  transaction,
  isLast,
  onEdit,
  onDelete,
  currencySymbol,
  currencyDecimals,
}) => {
  const layoutMode = useLayoutMode();
  const isStacked = layoutMode === 'xlarge';
  const swipeableRef = useRef<SwipeableMethods>(null);

  const { title, subtitle } = resolveTransactionTitles(
    transaction.note,
    transaction.category_name
  );

  const formattedAmount = formatMinorUnits(transaction.amount, currencyDecimals);
  const isIncome = transaction.type === 'income';
  const amountStr = `${isIncome ? '+' : '-'}${currencySymbol}${formattedAmount}`;

  const hasSyncDot =
    transaction.sync_state === 'pending' || transaction.sync_state === 'conflict';
  const syncLabel =
    transaction.sync_state === 'pending'
      ? 'pending sync'
      : transaction.sync_state === 'conflict'
      ? 'sync conflict'
      : '';

  // Single accessibility label per requirement 8:
  // e.g. "Food, note, 4.50 expense, November 24, pending sync"
  const accessibilityParts: string[] = [transaction.category_name];
  if (transaction.note?.trim()) {
    accessibilityParts.push(transaction.note.trim());
  }
  accessibilityParts.push(`${formattedAmount} ${transaction.type}`);
  accessibilityParts.push(formatDateForVoice(transaction.date));
  if (syncLabel) {
    accessibilityParts.push(syncLabel);
  }
  const accessibilityLabel = accessibilityParts.join(', ');

  const handleRowPress = useCallback(() => {
    onEdit(transaction.id);
  }, [onEdit, transaction.id]);

  const handleDeletePress = useCallback(() => {
    swipeableRef.current?.close();
    onDelete(transaction);
  }, [onDelete, transaction]);

  const handleAccessibilityAction = useCallback(
    (event: { nativeEvent: { actionName: string } }) => {
      if (event.nativeEvent.actionName === 'edit') {
        onEdit(transaction.id);
      } else if (event.nativeEvent.actionName === 'delete') {
        onDelete(transaction);
      }
    },
    [onEdit, onDelete, transaction]
  );

  const renderRightActions = useCallback(() => {
    return (
      <Pressable
        style={styles.deletePanel}
        accessibilityRole="button"
        accessibilityLabel="Delete transaction"
        onPress={handleDeletePress}
      >
        <TrashIcon size={18} color={colors.white} strokeWidth={2.2} />
        <Text style={styles.deletePanelText}>DELETE</Text>
      </Pressable>
    );
  }, [handleDeletePress]);

  return (
    <ReanimatedSwipeable
      ref={swipeableRef}
      renderRightActions={renderRightActions}
      overshootRight={false}
      containerStyle={!isLast ? styles.rowDivider : undefined}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityActions={[
          { name: 'edit', label: 'Edit' },
          { name: 'delete', label: 'Delete' },
        ]}
        onAccessibilityAction={handleAccessibilityAction}
        onPress={handleRowPress}
        style={[styles.rowSurface, isStacked && styles.rowSurfaceStacked]}
      >
        <View style={[styles.rowTopContent, isStacked && styles.rowTopContentStacked]}>
          {/* Category Icon */}
          <CategoryIconBox
            iconName={transaction.category_icon}
            color={transaction.category_color}
            categoryName={transaction.category_name}
            strokeWidth={2.2}
          />

          {/* Text column: Title (note or category) & Subtitle (category if note exists) */}
          <View style={styles.detailsColumn}>
            <View style={styles.titleRow}>
              <Text style={styles.rowTitle}>
                {title}
              </Text>
              {hasSyncDot ? (
                <View
                  style={[
                    styles.syncDot,
                    transaction.sync_state === 'conflict'
                      ? styles.syncDotConflict
                      : styles.syncDotPending,
                  ]}
                  accessibilityLabel={syncLabel}
                />
              ) : null}
            </View>

            {subtitle ? (
              <Text style={styles.rowSubtitle}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        </View>

        {/* Amount */}
        <View style={[styles.amountContainer, isStacked && styles.amountContainerStacked]}>
          <Text
            style={[
              styles.amountText,
              isIncome ? styles.amountIncome : styles.amountExpense,
            ]}
          >
            {amountStr}
          </Text>
        </View>
      </Pressable>
    </ReanimatedSwipeable>
  );
};

export const TransactionRowItem = React.memo(TransactionRowItemComponent);

const styles = StyleSheet.create({
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: '#EAEAEA',
  },
  rowSurface: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    minHeight: 56,
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    gap: spacing.sm + 2,
  },
  rowSurfaceStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  rowTopContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    minWidth: 0,
  },
  rowTopContentStacked: {
    flex: 0,
    width: '100%',
    alignItems: 'flex-start',
  },
  detailsColumn: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  rowTitle: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  rowSubtitle: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs, // 12px min text requirement
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    marginTop: 2,
    flexShrink: 1,
  },
  syncDot: {
    width: 6,
    height: 6,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  syncDotPending: {
    backgroundColor: colors.accent,
  },
  syncDotConflict: {
    backgroundColor: colors.negative,
  },
  amountContainer: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingLeft: spacing.xs,
    flexShrink: 0,
  },
  amountContainerStacked: {
    alignItems: 'flex-start',
    paddingLeft: 40 + spacing.sm + 2,
  },
  amountText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    flexShrink: 1,
  },
  amountIncome: {
    color: colors.positive,
  },
  amountExpense: {
    color: colors.negative,
  },
  deletePanel: {
    width: 84,
    backgroundColor: colors.negative,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  deletePanelText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    color: colors.white,
    letterSpacing: 0.5,
  },
});
