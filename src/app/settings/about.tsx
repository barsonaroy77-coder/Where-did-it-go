import React from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Href, Stack, router } from 'expo-router';
import { ScreenHeader } from '@/components';
import { getAboutInfo } from '@/lib/settingsUtils';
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

export default function AboutRoute() {
  const { name, version } = getAboutInfo();

  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/settings' as Href);
    }
  };

  return (
    <>
      <Stack.Screen
        options={{
          headerShown: false,
          title: 'About',
        }}
      />
      <View style={styles.screen}>
        <ScreenHeader title="About" onBack={handleBack} />

        <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
          <View style={styles.cardWrapper}>
            <View pointerEvents="none" style={styles.cardShadow} />
            <View style={styles.cardFace}>
              <Text style={styles.appName}>{name}</Text>
              <Text style={styles.versionText}>Version {version}</Text>
              <Text style={styles.noteText}>
                Version history and licenses will be added at launch.
              </Text>
            </View>
          </View>
        </ScrollView>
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
    padding: spacing.lg,
    gap: spacing.sm,
  },
  appName: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xl,
    lineHeight: lineHeights.xl,
    color: colors.text,
    flexShrink: 1,
  },
  versionText: {
    fontFamily: fonts.medium,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.textSecondary,
    flexShrink: 1,
  },
  noteText: {
    fontFamily: fonts.regular,
    fontSize: fontSizes.sm,
    lineHeight: lineHeights.sm,
    color: colors.textSecondary,
    marginTop: spacing.xs,
    flexShrink: 1,
  },
});
