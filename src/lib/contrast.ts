/**
 * WCAG 2.1 Color Contrast Utilities.
 * Computes relative luminance and contrast ratios for text readability checks.
 */

/**
 * Normalizes a hex color string (e.g. '#FFF' or '#FFFFFF') to RGB components [r, g, b] in 0..255.
 */
export function hexToRgb(hexColor: string): [number, number, number] {
  const clean = hexColor.replace('#', '').trim();
  let fullHex = clean;
  if (clean.length === 3) {
    fullHex = clean.split('').map((c) => c + c).join('');
  }
  if (fullHex.length !== 6) {
    throw new Error(`Invalid hex color: "${hexColor}"`);
  }
  const r = parseInt(fullHex.slice(0, 2), 16);
  const g = parseInt(fullHex.slice(2, 4), 16);
  const b = parseInt(fullHex.slice(4, 6), 16);
  return [r, g, b];
}

/**
 * Calculates the relative luminance of an sRGB color per WCAG 2.1.
 * Return value in 0..1.
 */
export function getRelativeLuminance(hexColor: string): number {
  const [r, g, b] = hexToRgb(hexColor);
  const channels = [r / 255, g / 255, b / 255].map((val) => {
    return val <= 0.04045 ? val / 12.92 : Math.pow((val + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/**
 * Calculates the contrast ratio between two colors per WCAG 2.1:
 * (L1 + 0.05) / (L2 + 0.05) where L1 is the lighter and L2 is the darker luminance.
 * Returns ratio e.g. 4.5.
 */
export function getContrastRatio(color1: string, color2: string): number {
  const lum1 = getRelativeLuminance(color1);
  const lum2 = getRelativeLuminance(color2);
  const lighter = Math.max(lum1, lum2);
  const darker = Math.min(lum1, lum2);
  const ratio = (lighter + 0.05) / (darker + 0.05);
  // Round to 2 decimal places for clean comparisons
  return Math.round(ratio * 100) / 100;
}

/**
 * Checks whether a foreground/background pair meets WCAG AA contrast standards.
 * - 'small' text: requires >= 4.5:1
 * - 'large' text (>= 18pt or >= 14pt bold): requires >= 3:1
 */
export function meetsContrast(
  fgHex: string,
  bgHex: string,
  level: 'small' | 'large' = 'small'
): boolean {
  const ratio = getContrastRatio(fgHex, bgHex);
  const threshold = level === 'small' ? 4.5 : 3.0;
  return ratio >= threshold;
}
