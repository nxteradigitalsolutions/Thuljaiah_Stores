'use server';

import { AppError } from '@/lib/errors';
import type { ActionResult } from '@/modules/auth/types';
import {
  createRetryPaymentAttempt,
  initiateAdminRefund,
  recordCustomerPaymentFailure,
  verifyAndConfirmRazorpayPayment,
} from '@/modules/payments/service';
import type {
  RefundResult,
  RetryPaymentResult,
  VerifyPaymentResult,
} from '@/modules/payments/types';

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
      message: err instanceof Error ? err.message : 'Payment operation failed.',
    },
  };
}

export async function verifyRazorpayPaymentAction(
  input: unknown,
): Promise<ActionResult<VerifyPaymentResult>> {
  try {
    const data = await verifyAndConfirmRazorpayPayment(input);
    return { success: true, data };
  } catch (err) {
    return toActionError(err);
  }
}

export async function retryRazorpayPaymentAction(
  input: unknown,
): Promise<ActionResult<RetryPaymentResult>> {
  try {
    const data = await createRetryPaymentAttempt(input);
    return { success: true, data };
  } catch (err) {
    return toActionError(err);
  }
}

export async function recordPaymentFailureAction(
  input: unknown,
): Promise<ActionResult<void>> {
  try {
    await recordCustomerPaymentFailure(input);
    return { success: true, data: undefined };
  } catch (err) {
    return toActionError(err);
  }
}

export async function initiateRefundAction(
  input: unknown,
): Promise<ActionResult<RefundResult>> {
  try {
    const data = await initiateAdminRefund(input);
    return { success: true, data, message: 'Refund initiated.' };
  } catch (err) {
    return toActionError(err);
  }
}
