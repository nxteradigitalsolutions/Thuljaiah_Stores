'use server';

import { AppError } from '@/lib/errors';
import type { ActionResult } from '@/modules/auth/types';
import {
  confirmCustomerListQuote,
  updateAdminListRequest,
} from '@/modules/list-orders/service';
import type { ListRequestDetail } from '@/modules/list-orders/types';

function toActionError(err: unknown): ActionResult<never> {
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
      message: err instanceof Error ? err.message : 'Unable to save list order.',
    },
  };
}

export async function adminSaveListRequestAction(
  input: unknown,
): Promise<ActionResult<ListRequestDetail>> {
  try {
    const data = await updateAdminListRequest(input);
    return { success: true, data };
  } catch (err) {
    return toActionError(err);
  }
}

export async function customerConfirmListQuoteAction(
  listRequestId: string,
): Promise<ActionResult<{ confirmed: true }>> {
  try {
    await confirmCustomerListQuote(listRequestId);
    return { success: true, data: { confirmed: true } };
  } catch (err) {
    return toActionError(err);
  }
}
