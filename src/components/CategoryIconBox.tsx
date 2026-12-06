import React from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { borderWidths, colors, fonts, fontSizes, radii } from '@/theme';
import { CategoryIcon, getCategoryIconComponent } from './icons';

export interface CategoryIconBoxProps {
  iconName?: string;
  color?: string;
  categoryName: string;
  size?: number;
  iconSize?: number;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * Colored rounded-square category badge.
 * Renders the mapped 2px-stroke SVG icon, or falls back to the first letter
 * of categoryName when the icon name is unknown.
 */
export const CategoryIconBox: React.FC<CategoryIconBoxProps> = ({
  iconName,
  color,
  categoryName,
  size = 40,
  iconSize = 20,
  strokeWidth = 2,
  style,
}) => {
  const hasMappedIcon = getCategoryIconComponent(iconName) !== null;
  const fallbackChar = categoryName.trim().charAt(0).toUpperCase() || '?';
  const bgColor = color || colors.accent;

  return (
    <View
      style={[
        styles.box,
        {
          width: size,
          height: size,
          minWidth: size,
          minHeight: size,
          backgroundColor: bgColor,
        },
        style,
      ]}
      accessible={false}
    >
      {hasMappedIcon ? (
        <CategoryIcon
          iconName={iconName}
          size={iconSize}
          color={colors.text}
          strokeWidth={strokeWidth}
        />
      ) : (
        <Text style={styles.fallbackLetter} maxFontSizeMultiplier={1.3}>
          {fallbackChar}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  box: {
    borderRadius: radii.md,
    borderWidth: borderWidths.regular,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  fallbackLetter: {
    fontFamily: fonts.bold,
    fontSize: fontSizes.base,
    color: colors.text,
  },
});

export default CategoryIconBox;
