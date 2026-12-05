'use server';

import { AppError } from '@/lib/errors';
import type { ActionResult } from '@/modules/auth/types';
import {
  cancelAdminOrder,
  markCodPaymentCollected,
  toggleAdminCoupon,
  updateAdminOrderStatus,
  updateAdminStoreSettings,
  upsertAdminCoupon,
} from '@/modules/admin/service';
import type { AdminStoreSettings } from '@/modules/admin/types';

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
      message: err instanceof Error ? err.message : 'Admin operation failed.',
    },
  };
}

export async function updateAdminOrderStatusAction(
  input: unknown,
): Promise<ActionResult<{ orderId: string; status: string }>> {
  try {
    const data = await updateAdminOrderStatus(input);
    return { success: true, data, message: `Order moved to ${data.status}.` };
  } catch (err) {
    return toActionError(err);
  }
}

export async function markCodPaymentCollectedAction(
  input: unknown,
): Promise<ActionResult<void>> {
  try {
    await markCodPaymentCollected(input);
    return { success: true, data: undefined, message: 'COD payment recorded.' };
  } catch (err) {
    return toActionError(err);
  }
}

export async function cancelAdminOrderAction(
  input: unknown,
): Promise<ActionResult<{ orderId: string; status: string }>> {
  try {
    const data = await cancelAdminOrder(input);
    return { success: true, data, message: 'Order cancelled and stock updated.' };
  } catch (err) {
    return toActionError(err);
  }
}

export async function upsertAdminCouponAction(
  input: unknown,
): Promise<ActionResult<{ id: string; code: string }>> {
  try {
    const data = await upsertAdminCoupon(input);
    return { success: true, data, message: `Coupon ${data.code} saved.` };
  } catch (err) {
    return toActionError(err);
  }
}

export async function toggleAdminCouponAction(
  input: unknown,
): Promise<ActionResult<void>> {
  try {
    await toggleAdminCoupon(input);
    return { success: true, data: undefined };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateAdminStoreSettingsAction(
  input: unknown,
): Promise<ActionResult<AdminStoreSettings>> {
  try {
    const data = await updateAdminStoreSettings(input);
    return { success: true, data, message: 'Store settings updated.' };
  } catch (err) {
    return toActionError(err);
  }
}
