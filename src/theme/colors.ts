/**
 * Theme color tokens for neobrutalist wallet-app style.
 * Light mode only.
 */
export const colors = {
  // Background & surface
  background: '#FAF7EE', // Warm cream background
  surface: '#FFFFFF', // White surface / card background

  // Text & borders
  text: '#000000', // Pure black text
  textSecondary: '#4A4A4A',
  textMuted: '#71717A',
  border: '#000000', // Pure black borders

  // Accent & status
  accent: '#FFE600', // Neobrutalist yellow accent
  positive: '#16A34A', // Green for saved / positive
  saved: '#16A34A', // Alias for positive savings
  negative: '#DC2626', // Red for overspent / deficits
  overspent: '#DC2626', // Alias for overspent amounts

  // Base utilities
  white: '#FFFFFF',
  black: '#000000',
  transparent: 'transparent',
} as const;

export interface CategoryPaletteColor {
  readonly name: string;
  readonly label: string;
  readonly hex: string;
}

/**
 * Flat, bright neobrutalist palette for category icons and badges.
 * Every color reaches >= 3:1 contrast ratio with pure black (#000000) icons.
 */
export const categoryPalette: readonly CategoryPaletteColor[] = [
  { name: 'yellow', label: 'Yellow', hex: '#FFE600' },
  { name: 'green', label: 'Green', hex: '#4ADE80' },
  { name: 'coral', label: 'Coral', hex: '#FF6B6B' },
  { name: 'orange', label: 'Orange', hex: '#FB923C' },
  { name: 'sky', label: 'Sky blue', hex: '#38BDF8' },
  { name: 'lavender', label: 'Purple', hex: '#C084FC' },
  { name: 'pink', label: 'Pink', hex: '#F472B6' },
  { name: 'teal', label: 'Teal', hex: '#2DD4BF' },
] as const;

export const CATEGORY_PALETTE_HEXES: readonly string[] = categoryPalette.map((c) => c.hex);

export type Colors = typeof colors;
export type ColorKey = keyof Colors;
