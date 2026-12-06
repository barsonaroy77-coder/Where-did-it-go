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
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import {
  colors,
  fonts,
  fontSizes,
  lineHeights,
  borderWidths,
  radii,
  spacing,
  shadowOffsets,
} from '@/theme';
import { useLayoutMode } from '@/lib/fontScale';
import {
  HomeIcon,
  ReceiptIcon,
  FlagIcon,
  ChartIcon,
  PlusIcon,
} from './icons';

const PRESS_DURATION = 60;

interface TabConfig {
  name: string;
  label: string;
  Icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
}

const TAB_CONFIGS: Record<string, TabConfig> = {
  index: {
    name: 'index',
    label: 'HOME',
    Icon: HomeIcon,
  },
  transactions: {
    name: 'transactions',
    label: 'TRANSACT',
    Icon: ReceiptIcon,
  },
  goals: {
    name: 'goals',
    label: 'GOALS',
    Icon: FlagIcon,
  },
  insights: {
    name: 'insights',
    label: 'INSIGHTS',
    Icon: ChartIcon,
  },
};

interface TabButtonProps {
  config: TabConfig;
  displayLabel: string;
  isFocused: boolean;
  onPress: () => void;
}

const TabButton: React.FC<TabButtonProps> = ({
  config,
  displayLabel,
  isFocused,
  onPress,
}) => {
  const [pressAnim] = useState(() => new Animated.Value(0));

  const handlePressIn = () => {
    Animated.timing(pressAnim, {
      toValue: 1,
      duration: PRESS_DURATION,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.timing(pressAnim, {
      toValue: 0,
      duration: PRESS_DURATION,
      useNativeDriver: true,
    }).start();
  };

  const translateY = pressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 2],
  });

  const { Icon } = config;
  const activeColor = colors.text;
  const inactiveColor = colors.textMuted;
  const tint = isFocused ? activeColor : inactiveColor;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityLabel={`${config.label} tab`}
      accessibilityState={{ selected: isFocused }}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={styles.tabButton}
    >
      <Animated.View
        style={[
          styles.tabContent,
          {
            transform: [{ translateY }],
          },
        ]}
      >
        <Icon size={22} color={tint} strokeWidth={isFocused ? 2.2 : 1.8} />
        <Text
          style={[styles.tabLabel, { color: tint }]}
          numberOfLines={1}
          adjustsFontSizeToFit={true}
          minimumFontScale={0.7}
          maxFontSizeMultiplier={1.2}
        >
          {displayLabel}
        </Text>
      </Animated.View>
    </Pressable>
  );
};

interface CenterAddButtonProps {
  onPress: () => void;
}

const CenterAddButton: React.FC<CenterAddButtonProps> = ({ onPress }) => {
  const [pressAnim] = useState(() => new Animated.Value(0));

  const handlePressIn = () => {
    Animated.timing(pressAnim, {
      toValue: 1,
      duration: PRESS_DURATION,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    Animated.timing(pressAnim, {
      toValue: 0,
      duration: PRESS_DURATION,
      useNativeDriver: true,
    }).start();
  };

  const translateX = pressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, shadowOffsets.sm.width],
  });

  const translateY = pressAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, shadowOffsets.sm.height],
  });

  return (
    <View style={styles.centerAddWrapper}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add transaction"
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        style={styles.centerAddTouchTarget}
      >
        {/* Hard shadow underlay */}
        <View style={styles.centerAddShadow} />

        {/* Button face */}
        <Animated.View
          style={[
            styles.centerAddFace,
            {
              transform: [{ translateX }, { translateY }],
            },
          ]}
        >
          <PlusIcon size={28} color={colors.text} strokeWidth={2.5} />
        </Animated.View>
      </Pressable>
    </View>
  );
};

export interface AppTabBarProps extends BottomTabBarProps {
  shortLabels?: Partial<Record<string, string>>;
}

/**
 * Custom Tab Bar for Where Did It Go?
 * Implements 4 tabs (Home, Transactions, Goals, Insights) with the
 * big yellow "+" Add button in the center.
 */
export const AppTabBar: React.FC<AppTabBarProps> = ({
  state,
  navigateToTab,
  emitter,
  shortLabels,
}) => {
  const insets = useSafeAreaInsets();
  const layoutMode = useLayoutMode();

  const handleAddPress = () => {
    router.push('/add');
  };

  // Divide the 4 tabs: 2 on the left, 2 on the right
  const leftRouteNames = ['index', 'transactions'];
  const rightRouteNames = ['goals', 'insights'];

  const renderTab = (routeName: string) => {
    const routeIndex = state.routes.findIndex((r: { name: string }) => r.name === routeName);
    if (routeIndex === -1) {
      return null;
    }

    const route = state.routes[routeIndex];
    const isFocused = state.index === routeIndex;
    const config = TAB_CONFIGS[routeName];
    if (!config) {
      return null;
    }

    const displayLabel =
      layoutMode === 'xlarge' && shortLabels?.[routeName]
        ? shortLabels[routeName]!
        : config.label;

    const onPress = () => {
      const event = emitter.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: true,
      });

      if (!isFocused && !event.defaultPrevented) {
        navigateToTab(route.key);
      }
    };

    return (
      <TabButton
        key={route.key}
        config={config}
        displayLabel={displayLabel}
        isFocused={isFocused}
        onPress={onPress}
      />
    );
  };

  return (
    <View
      style={[
        styles.barContainer,
        {
          paddingBottom: Math.max(insets.bottom, spacing.xs),
        },
      ]}
    >
      <View style={styles.tabsRow}>
        {leftRouteNames.map(renderTab)}
        <CenterAddButton onPress={handleAddPress} />
        {rightRouteNames.map(renderTab)}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  barContainer: {
    backgroundColor: colors.background,
    borderTopWidth: borderWidths.regular,
    borderTopColor: colors.border,
    paddingTop: spacing.xs,
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    minHeight: 56,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 48,
    minWidth: 48,
    paddingVertical: spacing.xs,
    paddingHorizontal: 2,
  },
  tabContent: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs, // 12px (minimum text size requirement)
    lineHeight: lineHeights.xs,
    letterSpacing: 0.3,
    marginTop: 3,
    textAlign: 'center',
    width: '100%',
  },
  centerAddWrapper: {
    width: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerAddTouchTarget: {
    position: 'relative',
    width: 52,
    height: 52,
  },
  centerAddShadow: {
    position: 'absolute',
    top: shadowOffsets.sm.height,
    left: shadowOffsets.sm.width,
    width: 52,
    height: 52,
    borderRadius: radii.full,
    backgroundColor: colors.border,
  },
  centerAddFace: {
    width: 52,
    height: 52,
    borderRadius: radii.full,
    backgroundColor: colors.accent,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
