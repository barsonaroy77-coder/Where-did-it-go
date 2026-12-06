import { useWindowDimensions } from 'react-native';

export type LayoutMode = 'normal' | 'large' | 'xlarge';

/**
 * Returns the layout mode corresponding to the current system font scale:
 * - 'normal': below 1.3
 * - 'large': 1.3 to below 1.7
 * - 'xlarge': 1.7 and above
 */
export function getLayoutMode(fontScale: number): LayoutMode {
  if (typeof fontScale !== 'number' || isNaN(fontScale)) {
    return 'normal';
  }
  if (fontScale >= 1.7) {
    return 'xlarge';
  }
  if (fontScale >= 1.3) {
    return 'large';
  }
  return 'normal';
}

/**
 * Hook returning the active layout mode based on window dimensions fontScale.
 */
export function useLayoutMode(): LayoutMode {
  const { fontScale } = useWindowDimensions();
  return getLayoutMode(fontScale);
}
