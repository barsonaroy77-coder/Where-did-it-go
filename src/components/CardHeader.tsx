import React from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native';
import { colors, fonts, fontSizes, lineHeights, spacing } from '@/theme';

export interface CardHeaderProps {
  title: string;
  linkLabel?: string;
  onLinkPress?: () => void;
  linkAccessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  titleStyle?: StyleProp<TextStyle>;
  linkTextStyle?: StyleProp<TextStyle>;
}

/**
 * Shared card header with a flexible title and optional wrapping right link.
 * Uses flexWrap so the link moves cleanly to its own left-aligned line below
 * the title whenever both do not fit on a single line, with a >= 48dp tap target.
 */
export const CardHeader: React.FC<CardHeaderProps> = ({
  title,
  linkLabel,
  onLinkPress,
  linkAccessibilityLabel,
  style,
  titleStyle,
  linkTextStyle,
}) => {
  return (
    <View style={[styles.row, style]}>
      <Text style={[styles.title, titleStyle]}>{title}</Text>
      {linkLabel && onLinkPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={linkAccessibilityLabel ?? linkLabel}
          onPress={onLinkPress}
          hitSlop={8}
          style={({ pressed }) => [styles.linkButton, pressed && styles.linkPressed]}
        >
          <Text style={[styles.linkText, linkTextStyle]}>{linkLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: spacing.sm,
    rowGap: spacing.xs,
    marginBottom: spacing.xs,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    lineHeight: lineHeights.base,
    color: colors.text,
    flexShrink: 1,
    maxWidth: '100%',
  },
  linkButton: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingVertical: spacing.xs,
    flexShrink: 0,
    maxWidth: '100%',
  },
  linkPressed: {
    opacity: 0.7,
  },
  linkText: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.xs,
    color: colors.text,
    letterSpacing: 0.5,
    flexShrink: 1,
  },
});

export default CardHeader;
