'use server';

import { AppError } from '@/lib/errors';
import type { ActionResult } from '@/modules/auth/types';
import {
  createCategory,
  toggleCategoryStatus,
  updateCategory,
} from '@/modules/categories/service';
import type { CategoryRecord } from '@/modules/categories/types';

function handleActionError(err: unknown): ActionResult<never> {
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
      message:
        err instanceof Error ? err.message : 'Unable to process category action.',
    },
  };
}

export async function createCategoryAction(
  input: unknown,
): Promise<ActionResult<CategoryRecord>> {
  try {
    const data = await createCategory(input);
    return { success: true, data, message: 'Category created.' };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function updateCategoryAction(
  id: string,
  input: unknown,
): Promise<ActionResult<CategoryRecord>> {
  try {
    const data = await updateCategory(id, input);
    return { success: true, data, message: 'Category updated.' };
  } catch (err) {
    return handleActionError(err);
  }
}

export async function toggleCategoryStatusAction(
  input: unknown,
): Promise<ActionResult<CategoryRecord>> {
  try {
    const data = await toggleCategoryStatus(input);
    return { success: true, data, message: 'Category status updated.' };
  } catch (err) {
    return handleActionError(err);
  }
}
