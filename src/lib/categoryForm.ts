/**
 * Pure form helpers and validation for Category List and Category Form screens.
 */

import { CategoryRow, TransactionType } from '@/db/types';
import { isKnownCategoryIcon } from './categoryIcons';
import { isValidHexColor, MAX_CATEGORY_NAME_LENGTH } from './validation';

export interface CategoryFormFields {
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
}

export interface CategoryFormErrors {
  name?: string;
  icon?: string;
  color?: string;
}

export interface CategoryFormValidationResult {
  isValid: boolean;
  errors: CategoryFormErrors;
}

/**
 * Validates Category Form fields and checks duplicate names within the same type
 * among non-deleted categories (case-insensitive; archived categories count).
 */
export function validateCategoryForm(
  fields: CategoryFormFields,
  existingCategories: readonly CategoryRow[],
  editingCategoryId?: string
): CategoryFormValidationResult {
  const errors: CategoryFormErrors = {};
  const trimmedName = fields.name.trim();

  if (trimmedName.length === 0) {
    errors.name = 'Name is required';
  } else if (trimmedName.length > MAX_CATEGORY_NAME_LENGTH) {
    errors.name = `Name must be ${MAX_CATEGORY_NAME_LENGTH} characters or less`;
  } else {
    const normalizedName = trimmedName.toLowerCase();
    const isDuplicate = existingCategories.some(
      (cat) =>
        cat.deleted_at === null &&
        cat.type === fields.type &&
        cat.id !== editingCategoryId &&
        cat.name.trim().toLowerCase() === normalizedName
    );
    if (isDuplicate) {
      errors.name = 'A category with this name already exists';
    }
  }

  if (!isKnownCategoryIcon(fields.icon)) {
    errors.icon = 'Pick a valid icon';
  }

  if (!isValidHexColor(fields.color)) {
    errors.color = 'Pick a valid color';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  };
}

export interface CategoryArchiveCounts {
  transactionCount: number;
  activeRecurringCount: number;
  budgetCount: number;
}

/**
 * Builds the confirmation Alert message shown before archiving a category.
 */
export function buildArchiveCategoryMessage(counts: CategoryArchiveCounts): string {
  const txWord = counts.transactionCount === 1 ? 'transaction uses' : 'transactions use';
  const parts: string[] = [
    `${counts.transactionCount} ${txWord} this category. They keep it. You will not be able to pick it for new entries.`,
  ];

  if (counts.activeRecurringCount > 0) {
    const recWord =
      counts.activeRecurringCount === 1 ? 'recurring rule uses' : 'recurring rules use';
    parts.push(
      `${counts.activeRecurringCount} ${recWord} it and will stop creating transactions until you change their category or restore this one.`
    );
  }

  if (counts.budgetCount > 0) {
    parts.push('Its budget stays but cannot be used for new entries.');
  }

  return parts.join('\n\n');
}

export interface PartitionedCategories {
  expense: CategoryRow[];
  income: CategoryRow[];
  archived: CategoryRow[];
}

function compareCategoryNames(a: CategoryRow, b: CategoryRow): number {
  const cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
  if (cmp !== 0) return cmp;
  return a.id.localeCompare(b.id);
}

/**
 * Splits non-deleted categories into active Expense, active Income, and Archived lists,
 * each sorted case-insensitively by name.
 */
export function partitionAndSortCategories(
  categories: readonly CategoryRow[]
): PartitionedCategories {
  const expense: CategoryRow[] = [];
  const income: CategoryRow[] = [];
  const archived: CategoryRow[] = [];

  for (const cat of categories) {
    if (cat.deleted_at !== null) {
      continue;
    }
    if (cat.archived_at !== null) {
      archived.push(cat);
    } else if (cat.type === 'expense') {
      expense.push(cat);
    } else if (cat.type === 'income') {
      income.push(cat);
    }
  }

  expense.sort(compareCategoryNames);
  income.sort(compareCategoryNames);
  archived.sort(compareCategoryNames);

  return { expense, income, archived };
}
