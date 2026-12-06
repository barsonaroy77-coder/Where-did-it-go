import React, { useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  Animated,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import type { BottomTabHeaderProps } from 'expo-router/js-tabs';
import { colors, fonts, fontSizes, lineHeights, spacing, borderWidths, radii, shadowOffsets } from '@/theme';
import { useLayoutMode } from '@/lib/fontScale';
import { SyncStatusChip } from './SyncStatusChip';
import { PersonIcon } from './icons';

const PRESS_ANIM_DURATION = 60;

/**
 * Custom App Header matching the dashboard mockups and design notes.
 * - App title: "Where Did It Go?"
 * - Small caps tagline: "NOW YOU KNOW." (min text size 12)
 * - Sync status chip
 * - Profile circle button opening /settings
 */
export const AppHeader: React.FC<BottomTabHeaderProps> = () => {
  const insets = useSafeAreaInsets();
  const layoutMode = useLayoutMode();
  const isXLarge = layoutMode === 'xlarge';
  const [profilePressAnim] = useState(() => new Animated.Value(0));

  const handleProfilePressIn = () => {
    Animated.timing(profilePressAnim, {
      toValue: 1,
      duration: PRESS_ANIM_DURATION,
      useNativeDriver: true,
    }).start();
  };

  const handleProfilePressOut = () => {
    Animated.timing(profilePressAnim, {
      toValue: 0,
      duration: PRESS_ANIM_DURATION,
      useNativeDriver: true,
    }).start();
  };

  const translateX = profilePressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, shadowOffsets.sm.width],
  });

  const translateY = profilePressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, shadowOffsets.sm.height],
  });

  return (
    <View
      style={[
        styles.container,
        isXLarge && styles.containerStacked,
        {
          paddingTop: Math.max(insets.top, spacing.sm) + spacing.xs,
        },
      ]}
    >
      <View style={[styles.titleColumn, isXLarge && styles.titleColumnStacked]}>
        <Text
          style={styles.appName}
          numberOfLines={1}
          adjustsFontSizeToFit={true}
          minimumFontScale={0.7}
        >
          Where Did It Go?
        </Text>
        {!isXLarge && (
          <Text style={styles.tagline} maxFontSizeMultiplier={1.3}>
            NOW YOU KNOW.
          </Text>
        )}
      </View>

      <View style={[styles.rightActions, isXLarge && styles.rightActionsStacked]}>
        <SyncStatusChip />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open settings"
          onPress={() => router.push('/settings')}
          onPressIn={handleProfilePressIn}
          onPressOut={handleProfilePressOut}
          hitSlop={8}
          style={styles.profileWrapper}
        >
          <Animated.View
            style={[
              styles.profileCircle,
              {
                transform: [{ translateX }, { translateY }],
              },
            ]}
          >
            <PersonIcon size={18} color={colors.text} />
          </Animated.View>
        </Pressable>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.background,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 56,
  },
  containerStacked: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: spacing.xs,
  },
  titleColumn: {
    justifyContent: 'center',
    flexShrink: 1,
  },
  titleColumnStacked: {
    width: '100%',
  },
  appName: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xl, // 20px
    lineHeight: lineHeights.xl,
    color: colors.text,
  },
  tagline: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs, // 12px (minimum text size requirement)
    lineHeight: lineHeights.xs,
    color: colors.textSecondary,
    letterSpacing: 1.2,
    marginTop: 2,
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  rightActionsStacked: {
    width: '100%',
    justifyContent: 'flex-start',
    marginTop: 2,
  },
  profileWrapper: {
    position: 'relative',
    minWidth: 48,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileCircle: {
    width: 36,
    height: 36,
    borderRadius: radii.full,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
