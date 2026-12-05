'use server';

import { headers } from 'next/headers';
import { AppError } from '@/lib/errors';
import { checkRateLimit } from '@/lib/rate-limit';
import { requireAuth } from '@/modules/auth/service';
import type { ActionResult } from '@/modules/auth/types';
import { placeCheckoutOrder } from '@/modules/checkout/service';
import type { PlaceOrderResult } from '@/modules/checkout/types';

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
      message:
        err instanceof Error ? err.message : 'Unable to process checkout.',
    },
  };
}

export async function placeOrderAction(
  input: unknown,
): Promise<ActionResult<PlaceOrderResult>> {
  try {
    const authUser = await requireAuth();
    const headerList = await headers();
    const ip =
      headerList.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';

    const limit = await checkRateLimit(
      `checkout:place:${authUser.id}:${ip}`,
      10,
      60,
    );
    if (!limit.allowed) {
      return {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: `Too many checkout attempts. Please wait ${limit.retryAfterSeconds}s.`,
        },
      };
    }

    const data = await placeCheckoutOrder(input);
    return { success: true, data };
  } catch (err) {
    return toActionError(err);
  }
}
