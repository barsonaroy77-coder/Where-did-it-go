import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Href, Stack, router } from 'expo-router';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Button, Chip, ScreenHeader, useToast } from '@/components';
import { DatePickerSheet } from '@/components/transaction/DatePickerSheet';
import { useDatabase } from '@/db';
import { useLiveQuery } from '@/db/live';
import { DbLike } from '@/db/types';
import { getProfile } from '@/db/repositories/profile';
import { useAuth } from '@/hooks/useAuth';
import {
  ExportDateRange,
  ExportRangePreset,
  countExportTransactions,
  getCsvExportFileName,
  getExportPresetRange,
  writeCsvInChunks,
} from '@/lib/csvExport';
import { todayLocal } from '@/lib/dates';
import { useLayoutMode } from '@/lib/fontScale';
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

interface ExportMeta {
  rowCount: number;
  currencyCode: string;
  currencyDecimals: number;
}

const PRESET_OPTIONS: { key: Exclude<ExportRangePreset, 'custom'>; label: string }[] = [
  { key: 'this_month', label: 'This month' },
  { key: 'last_month', label: 'Last month' },
  { key: 'this_year', label: 'This year' },
  { key: 'all_time', label: 'All time' },
];

export default function ExportCsvRoute() {
  const { db, isReady } = useDatabase();
  const { profile: authProfile } = useAuth();
  const { showToast } = useToast();
  const layoutMode = useLayoutMode();

  const today = useMemo(() => todayLocal(), []);
  const [preset, setPreset] = useState<ExportRangePreset>('this_month');
  const [customRange, setCustomRange] = useState<ExportDateRange>(() =>
    getExportPresetRange('this_month', today)
  );
  const [pickerTarget, setPickerTarget] = useState<'from' | 'to' | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const activeRange: ExportDateRange = useMemo(() => {
    if (preset === 'custom') {
      return customRange;
    }
    return getExportPresetRange(preset, today);
  }, [preset, customRange, today]);

  const queryFn = useCallback(
    async (database: DbLike): Promise<ExportMeta> => {
      const [rowCount, localProfile] = await Promise.all([
        countExportTransactions(database, activeRange),
        getProfile(database),
      ]);
      return {
        rowCount,
        currencyCode: localProfile?.currency || authProfile?.currency || 'USD',
        currencyDecimals:
          localProfile?.currency_decimals ?? authProfile?.currency_decimals ?? 2,
      };
    },
    [activeRange, authProfile]
  );

  const { data, loading, error, refresh } = useLiveQuery<ExportMeta>(
    ['transactions', 'profiles'],
    queryFn,
    [activeRange.from, activeRange.to]
  );

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings' as Href);
    }
  };

  const handleSelectPreset = (nextPreset: Exclude<ExportRangePreset, 'custom'>) => {
    setPreset(nextPreset);
    setCustomRange(getExportPresetRange(nextPreset, today));
  };

  const handlePickDate = (picked: string) => {
    const baseFrom = activeRange.from ?? picked;
    const baseTo = activeRange.to ?? today;

    if (pickerTarget === 'from') {
      const nextTo = baseTo < picked ? picked : baseTo;
      setCustomRange({ from: picked, to: nextTo });
    } else if (pickerTarget === 'to') {
      const nextFrom = baseFrom > picked ? picked : baseFrom;
      setCustomRange({ from: nextFrom, to: picked });
    }
    setPreset('custom');
    setPickerTarget(null);
  };

  const rowCount = data?.rowCount ?? 0;
  const currencyCode = data?.currencyCode ?? authProfile?.currency ?? 'USD';
  const currencyDecimals =
    data?.currencyDecimals ?? authProfile?.currency_decimals ?? 2;

  const handleExport = async () => {
    if (!db || isExporting || rowCount === 0) return;
    setIsExporting(true);
    try {
      const fileName = getCsvExportFileName(today);
      const file = new File(Paths.cache, fileName);
      file.create({ overwrite: true });

      await writeCsvInChunks({
        db,
        range: activeRange,
        decimals: currencyDecimals,
        currency: currencyCode,
        writeChunk: async (chunk, isFirst) => {
          await file.write(chunk, { encoding: 'utf8', append: !isFirst });
        },
      });

      const available = await Sharing.isAvailableAsync();
      if (!available) {
        showToast({
          message: 'Sharing is not available on this device',
          variant: 'error',
        });
        return;
      }

      await Sharing.shareAsync(file.uri, {
        mimeType: 'text/csv',
        UTI: 'public.comma-separated-values-text',
        dialogTitle: 'Export transactions CSV',
      });
    } catch {
      showToast({ message: 'Failed to export CSV', variant: 'error' });
    } finally {
      setIsExporting(false);
    }
  };

  const fromLabel = activeRange.from ?? 'Beginning';
  const toLabel = activeRange.to ?? 'Latest';

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          title: 'Export CSV',
        }}
      />
      <View style={styles.screen}>
        <ScreenHeader title="Export CSV" onBack={handleBack} />

        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          {/* Quick range chips */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>DATE RANGE</Text>
            <View style={styles.chipsWrap}>
              {PRESET_OPTIONS.map((opt) => (
                <Chip
                  key={opt.key}
                  label={opt.label}
                  selected={preset === opt.key}
                  contentStyle={styles.chipFace}
                  accessibilityLabel={opt.label}
                  onPress={() => handleSelectPreset(opt.key)}
                />
              ))}
            </View>
          </View>

          {/* Custom From and To */}
          <View
            style={[
              styles.dateRow,
              layoutMode !== 'normal' && styles.dateRowStacked,
            ]}
          >
            <View style={styles.dateCol}>
              <Text style={styles.sectionLabel}>FROM</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`From date, ${fromLabel}`}
                onPress={() => setPickerTarget('from')}
                style={({ pressed }) => [
                  styles.dateBtn,
                  pressed && styles.dateBtnPressed,
                ]}
              >
                <Text style={styles.dateBtnText}>{fromLabel}</Text>
              </Pressable>
            </View>

            <View style={styles.dateCol}>
              <Text style={styles.sectionLabel}>TO</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`To date, ${toLabel}`}
                onPress={() => setPickerTarget('to')}
                style={({ pressed }) => [
                  styles.dateBtn,
                  pressed && styles.dateBtnPressed,
                ]}
              >
                <Text style={styles.dateBtnText}>{toLabel}</Text>
              </Pressable>
            </View>
          </View>

          {/* Summary Card */}
          <View style={styles.cardWrapper}>
            <View pointerEvents="none" style={styles.cardShadow} />
            <View style={styles.cardFace}>
              {error ? (
                <View style={styles.errorBlock}>
                  <Text style={styles.errorText}>Unable to count transactions.</Text>
                  <Button
                    variant="secondary"
                    size="sm"
                    title="Retry"
                    onPress={() => void refresh()}
                  />
                </View>
              ) : (loading || !isReady) && !data ? (
                <Text style={styles.countText}>Counting transactions...</Text>
              ) : rowCount === 0 ? (
                <Text style={styles.emptyText}>Nothing to export for this range.</Text>
              ) : (
                <>
                  <Text style={styles.countText}>
                    {rowCount === 1
                      ? '1 transaction will be exported'
                      : `${rowCount} transactions will be exported`}
                  </Text>
                  <Text style={styles.metaText}>
                    Columns: Date, Type, Category, Amount ({currencyCode}), Currency, Note
                  </Text>
                </>
              )}
            </View>
          </View>

          {/* Export Button */}
          <Button
            variant="primary"
            size="lg"
            fullWidth
            title={isExporting ? 'Exporting...' : 'Export CSV'}
            loading={isExporting}
            disabled={isExporting || rowCount === 0 || !isReady}
            accessibilityLabel={isExporting ? 'Exporting CSV' : 'Export CSV'}
            onPress={() => void handleExport()}
          />
        </ScrollView>

        <DatePickerSheet
          visible={pickerTarget !== null}
          selectedDate={
            pickerTarget === 'from'
              ? activeRange.from ?? today
              : activeRange.to ?? today
          }
          onSelectDate={handlePickDate}
          onClose={() => setPickerTarget(null)}
          today={today}
          minDate="2000-01-01"
          maxDate={today}
        />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: spacing.md,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  section: {
    gap: spacing.xs,
  },
  sectionLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    letterSpacing: 0.8,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  chipFace: {
    minHeight: 48,
  },
  dateRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  dateRowStacked: {
    flexDirection: 'column',
  },
  dateCol: {
    flex: 1,
    gap: spacing.xs,
  },
  dateBtn: {
    minHeight: 48,
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
  },
  dateBtnPressed: {
    backgroundColor: colors.background,
  },
  dateBtnText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  cardWrapper: {
    position: 'relative',
    marginRight: shadowOffsets.default.width,
    marginBottom: shadowOffsets.default.height,
  },
  cardShadow: {
    position: 'absolute',
    top: shadowOffsets.default.height,
    left: shadowOffsets.default.width,
    width: '100%',
    height: '100%',
    backgroundColor: colors.border,
    borderRadius: radii.md,
  },
  cardFace: {
    backgroundColor: colors.surface,
    borderWidth: borderWidths.thick,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  countText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
  },
  metaText: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  emptyText: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  errorBlock: {
    gap: spacing.sm,
    alignItems: 'flex-start',
  },
  errorText: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.negative,
  },
});
