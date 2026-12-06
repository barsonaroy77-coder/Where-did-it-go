import { getContrastRatio, meetsContrast, getRelativeLuminance } from '../contrast';
import { categoryPalette, colors } from '@/theme';

describe('contrast.ts', () => {
  it('calculates relative luminance correctly', () => {
    expect(getRelativeLuminance('#FFFFFF')).toBeCloseTo(1.0, 2);
    expect(getRelativeLuminance('#000000')).toBeCloseTo(0.0, 2);
  });

  it('calculates contrast for black on yellow (#000000 on #FFE600)', () => {
    const ratio = getContrastRatio('#000000', '#FFE600');
    // Black on yellow is ~16.5:1, well above WCAG AAA 7:1 and AA 4.5:1
    expect(ratio).toBeGreaterThanOrEqual(15.0);
    expect(meetsContrast('#000000', '#FFE600', 'small')).toBe(true);
    expect(meetsContrast('#000000', '#FFE600', 'large')).toBe(true);
  });

  it('calculates contrast for red on yellow (#DC2626 on #FFE600)', () => {
    const ratio = getContrastRatio('#DC2626', '#FFE600');
    // Red on yellow is ~3.8:1: passes large text (>= 3:1) but fails small text (< 4.5:1)
    expect(ratio).toBeGreaterThanOrEqual(3.0);
    expect(ratio).toBeLessThan(4.5);
    expect(meetsContrast('#DC2626', '#FFE600', 'large')).toBe(true);
    expect(meetsContrast('#DC2626', '#FFE600', 'small')).toBe(false);
  });

  it('calculates contrast for red on white pill (#DC2626 on #FFFFFF)', () => {
    const ratio = getContrastRatio('#DC2626', '#FFFFFF');
    // Red on white reaches ~4.84:1, meeting the WCAG AA requirement for small text (>= 4.5:1)
    expect(ratio).toBeGreaterThanOrEqual(4.5);
    expect(meetsContrast('#DC2626', '#FFFFFF', 'small')).toBe(true);
    expect(meetsContrast('#DC2626', '#FFFFFF', 'large')).toBe(true);
  });

  it('ensures every categoryPalette color reaches at least 3:1 contrast with black icons', () => {
    expect(categoryPalette.length).toBe(8);
    for (const swatch of categoryPalette) {
      expect(swatch.hex).toMatch(/^#[0-9A-Fa-f]{6}$/);
      const ratio = getContrastRatio(colors.black, swatch.hex);
      expect(ratio).toBeGreaterThanOrEqual(3.0);
      expect(meetsContrast(colors.black, swatch.hex, 'large')).toBe(true);
    }
  });
});
