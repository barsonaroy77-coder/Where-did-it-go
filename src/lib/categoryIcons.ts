/**
 * Canonical category icon metadata and validation helpers.
 * Covers every icon name stored by supabase/migrations/0004_seed_categories.sql
 * plus additional category icons for user customization.
 */

export interface CategoryIconOption {
  readonly name: string;
  readonly label: string;
}

/**
 * 16 icons displayed in the Category Form icon picker grid.
 * Includes all 12 seeded default icon names plus 4 extra common icons.
 */
export const CATEGORY_PICKER_ICONS: readonly CategoryIconOption[] = [
  { name: 'utensils', label: 'Utensils' },
  { name: 'car', label: 'Car' },
  { name: 'home', label: 'Home' },
  { name: 'receipt', label: 'Receipt' },
  { name: 'shopping-bag', label: 'Shopping bag' },
  { name: 'heart', label: 'Heart' },
  { name: 'film', label: 'Film' },
  { name: 'more-horizontal', label: 'Other' },
  { name: 'briefcase', label: 'Briefcase' },
  { name: 'laptop', label: 'Laptop' },
  { name: 'gift', label: 'Gift' },
  { name: 'arrow-down-circle', label: 'Income' },
  { name: 'coffee', label: 'Coffee' },
  { name: 'bolt', label: 'Bolt' },
  { name: 'wallet', label: 'Wallet' },
  { name: 'star', label: 'Star' },
] as const;

export const DEFAULT_CATEGORY_ICON = 'utensils';

/**
 * Additional supported icon names and aliases beyond the 16-item picker grid.
 */
const EXTRA_KNOWN_ICON_NAMES: readonly string[] = [
  'plane',
  'book',
  'paw',
  'tag',
  'bag',
  'cart',
  'cup',
  'basket',
  'repeat',
  'lock',
  'dumbbell',
  'tv',
  'wifi',
  'palette',
  'food',
  'restaurant',
  'cafe',
  'transport',
  'transit',
  'rent',
  'housing',
  'bills',
  'shopping',
  'health',
  'medical',
  'entertainment',
  'movie',
  'salary',
  'freelance',
  'work',
  'other',
];

export const KNOWN_CATEGORY_ICON_NAMES: ReadonlySet<string> = new Set([
  ...CATEGORY_PICKER_ICONS.map((item) => item.name),
  ...EXTRA_KNOWN_ICON_NAMES,
]);

/**
 * Returns true if iconName is a known category icon identifier.
 */
export function isKnownCategoryIcon(iconName: unknown): boolean {
  if (typeof iconName !== 'string') {
    return false;
  }
  const normalized = iconName.trim().toLowerCase();
  return normalized.length > 0 && KNOWN_CATEGORY_ICON_NAMES.has(normalized);
}
