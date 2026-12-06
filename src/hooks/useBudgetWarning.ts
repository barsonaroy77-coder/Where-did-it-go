import { useCallback } from 'react';
import { TransactionType } from '@/db/types';
import { useDatabase } from '@/db';
import { useToast } from '@/components/Toast';
import { useAuth } from '@/hooks/useAuth';
import {
  CategoryBudgetSnapshot,
  checkBudgetWarningAfterSave,
  getCategoryBudgetSnapshot,
} from '@/lib/budgetWarnings';

export interface BudgetWarningCheckParams {
  type: TransactionType;
  categoryId: string;
  date: string;
}

/**
 * Small hook called around a transaction save to show a budget warning Toast
 * when an expense increases a category's budget warning tier (80% or 100%+).
 */
export function useBudgetWarning() {
  const { db } = useDatabase();
  const { profile } = useAuth();
  const toast = useToast();

  const currencyCode = profile?.currency ?? 'USD';
  const currencyDecimals = profile?.currency_decimals ?? 2;

  const captureBeforeSave = useCallback(
    async (params: BudgetWarningCheckParams): Promise<CategoryBudgetSnapshot | null> => {
      if (!db || params.type !== 'expense' || !params.categoryId) {
        return null;
      }
      try {
        return await getCategoryBudgetSnapshot(db, params.categoryId, params.date);
      } catch {
        return null;
      }
    },
    [db]
  );

  const checkAfterSave = useCallback(
    async (
      beforeSnapshot: CategoryBudgetSnapshot | null,
      params: BudgetWarningCheckParams
    ): Promise<boolean> => {
      if (!db || params.type !== 'expense' || !params.categoryId) {
        return false;
      }
      try {
        const warning = await checkBudgetWarningAfterSave(db, {
          type: params.type,
          categoryId: params.categoryId,
          date: params.date,
          beforeSnapshot,
          currencyCode,
          currencyDecimals,
        });
        if (warning) {
          toast.showToast({
            message: warning.message,
            variant: warning.variant,
          });
          return true;
        }
        return false;
      } catch {
        return false;
      }
    },
    [db, currencyCode, currencyDecimals, toast]
  );

  return {
    captureBeforeSave,
    checkAfterSave,
  };
}
