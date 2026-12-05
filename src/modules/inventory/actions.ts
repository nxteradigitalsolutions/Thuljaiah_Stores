'use server';

import { AppError } from '@/lib/errors';
import type { ActionResult } from '@/modules/auth/types';
import {
  adjustInventoryStock,
  updateLowStockThreshold,
} from '@/modules/inventory/service';

function toErrorResult(err: unknown): ActionResult<never> {
  if (err instanceof AppError) {
    return {
      success: false,
      error: { code: err.code, message: err.message },
    };
  }
  return {
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: err instanceof Error ? err.message : 'Inventory update failed.',
    },
  };
}

export async function adjustInventoryAction(input: unknown): Promise<
  ActionResult<{
    variantId: string;
    stockQty: number;
    reservedQty: number;
    availableQty: number;
  }>
> {
  try {
    const data = await adjustInventoryStock(input);
    return { success: true, data, message: 'Stock updated.' };
  } catch (err) {
    return toErrorResult(err);
  }
}

export async function updateLowStockThresholdAction(
  input: unknown,
): Promise<ActionResult<void>> {
  try {
    await updateLowStockThreshold(input);
    return { success: true, data: undefined, message: 'Threshold updated.' };
  } catch (err) {
    return toErrorResult(err);
  }
}
