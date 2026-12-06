import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { getCurrency } from '@/lib/currencies';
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

export interface CurrencyInfoSheetProps {
  visible: boolean;
  currencyCode: string;
  decimals: number;
  onClose: () => void;
}

/**
 * Read-only Currency Info Sheet for Settings.
 */
export const CurrencyInfoSheet: React.FC<CurrencyInfoSheetProps> = ({
  visible,
  currencyCode,
  decimals,
  onClose,
}) => {
  const currency = getCurrency(currencyCode);
  const currencyName = currency?.name ?? currencyCode;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={styles.backdropPressable}
          accessibilityRole="button"
          accessibilityLabel="Close currency info"
          onPress={onClose}
        />

        <View style={styles.sheetWrapper}>
          <View pointerEvents="none" style={styles.sheetShadow} />
          <View style={styles.sheetFace}>
            <ScrollView
              style={styles.scrollArea}
              contentContainerStyle={styles.scrollContent}
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.title} accessibilityRole="header">
                Account currency
              </Text>

              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Currency</Text>
                <Text style={styles.detailValue}>
                  {currencyName} ({currencyCode})
                </Text>
              </View>

              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Decimals</Text>
                <Text style={styles.detailValue}>{decimals}</Text>
              </View>

              <Text style={styles.notice}>
                Currency applies to the whole account and is chosen once. Changing it is not available yet.
              </Text>
            </ScrollView>

            <Button
              variant="primary"
              size="md"
              fullWidth
              title="Close"
              accessibilityLabel="Close currency info"
              onPress={onClose}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.md,
  },
  backdropPressable: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  sheetWrapper: {
    width: '100%',
    maxWidth: 400,
    position: 'relative',
    marginRight: shadowOffsets.default.width,
    marginBottom: shadowOffsets.default.height,
  },
  sheetShadow: {
    position: 'absolute',
    top: shadowOffsets.default.height,
    left: shadowOffsets.default.width,
    width: '100%',
    height: '100%',
    backgroundColor: colors.border,
    borderRadius: radii.lg,
  },
  sheetFace: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.lg,
    padding: spacing.lg,
    gap: spacing.md,
    maxHeight: '85%',
  },
  scrollArea: {
    maxHeight: 340,
  },
  scrollContent: {
    gap: spacing.sm,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.lg,
    lineHeight: lineHeights.lg,
    color: colors.text,
    flexShrink: 1,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: '#EAEAEA',
  },
  detailLabel: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  detailValue: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  notice: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    flexShrink: 1,
  },
});

export default CurrencyInfoSheet;
