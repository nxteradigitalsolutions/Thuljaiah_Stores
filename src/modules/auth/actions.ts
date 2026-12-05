'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AppError } from '@/lib/errors';
import { checkRateLimit } from '@/lib/rate-limit';
import { mergeGuestCartIfPresent } from '@/modules/cart/service';
import {
  removeCustomerAddress,
  requestPasswordReset,
  resendVerificationEmail,
  resetPassword,
  saveCustomerAddress,
  setDefaultCustomerAddress,
  signInCustomer,
  signOutUser,
  signUpCustomer,
  updateCustomerProfile,
} from '@/modules/auth/service';
import type { ActionResult } from '@/modules/auth/types';

async function getRequestContext() {
  const headerList = await headers();
  const forwarded = headerList.get('x-forwarded-for');
  const ip = forwarded?.split(',')[0]?.trim() || '127.0.0.1';
  const host = headerList.get('x-forwarded-host') || headerList.get('host');
  const proto = headerList.get('x-forwarded-proto') || 'http';
  const origin =
    process.env.NEXT_PUBLIC_APP_URL ||
    (host ? `${proto}://${host}` : 'http://localhost:3000');
  return { ip, origin };
}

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
      message: 'Something went wrong. Please try again.',
    },
  };
}

export async function signUpAction(
  input: unknown,
): Promise<ActionResult<{ email: string; needsVerification: boolean; nextPath: string }>> {
  let redirectTarget: string | null = null;
  let signupResult: { email: string; needsVerification: boolean; nextPath: string };

  try {
    const { ip, origin } = await getRequestContext();
    const limit = await checkRateLimit(`auth:signup:${ip}`, 8, 60);
    if (!limit.allowed) {
      return {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: `Too many signup attempts. Please wait ${limit.retryAfterSeconds}s.`,
        },
      };
    }

    signupResult = await signUpCustomer(input, origin);
    if (!signupResult.needsVerification) {
      redirectTarget = signupResult.nextPath;
    }
  } catch (err) {
    return toActionError(err);
  }

  if (redirectTarget) {
    revalidatePath('/', 'layout');
    redirect(redirectTarget);
  }

  return {
    success: true,
    data: signupResult,
    message: 'Verification email sent. Please check your inbox.',
  };
}

export async function signInAction(
  input: unknown,
): Promise<ActionResult<{ nextPath: string }>> {
  let redirectTarget: string | null = null;
  try {
    const { ip } = await getRequestContext();
    const limit = await checkRateLimit(`auth:signin:${ip}`, 10, 60);
    if (!limit.allowed) {
      return {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: `Too many login attempts. Please wait ${limit.retryAfterSeconds}s.`,
        },
      };
    }

    const result = await signInCustomer(input);
    await mergeGuestCartIfPresent();
    redirectTarget = result.nextPath;
  } catch (err) {
    return toActionError(err);
  }

  revalidatePath('/', 'layout');
  redirect(redirectTarget);
}

export async function resendVerificationAction(
  input: unknown,
): Promise<ActionResult<void>> {
  try {
    const { ip, origin } = await getRequestContext();
    const limit = await checkRateLimit(`auth:resend:${ip}`, 5, 60);
    if (!limit.allowed) {
      return {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: `Please wait ${limit.retryAfterSeconds}s before requesting another email.`,
        },
      };
    }

    await resendVerificationEmail(input, origin);
    return {
      success: true,
      data: undefined,
      message: 'Verification email resent if the account is pending confirmation.',
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function forgotPasswordAction(
  input: unknown,
): Promise<ActionResult<void>> {
  try {
    const { ip, origin } = await getRequestContext();
    const limit = await checkRateLimit(`auth:forgot:${ip}`, 5, 60);
    if (!limit.allowed) {
      return {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: `Too many reset requests. Please wait ${limit.retryAfterSeconds}s.`,
        },
      };
    }

    const res = await requestPasswordReset(input, origin);
    return {
      success: true,
      data: undefined,
      message: res.message,
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function resetPasswordAction(
  input: unknown,
): Promise<ActionResult<void>> {
  try {
    const { ip } = await getRequestContext();
    const limit = await checkRateLimit(`auth:reset:${ip}`, 5, 60);
    if (!limit.allowed) {
      return {
        success: false,
        error: {
          code: 'RATE_LIMITED',
          message: `Too many requests. Please wait ${limit.retryAfterSeconds}s.`,
        },
      };
    }

    await resetPassword(input);
    return {
      success: true,
      data: undefined,
      message: 'Password updated successfully.',
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function signOutAction() {
  await signOutUser();
  revalidatePath('/', 'layout');
  redirect('/');
}

export async function updateProfileAction(
  input: unknown,
): Promise<ActionResult<void>> {
  try {
    await updateCustomerProfile(input);
    revalidatePath('/account');
    return {
      success: true,
      data: undefined,
      message: 'Profile updated.',
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function upsertAddressAction(
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  try {
    const id = await saveCustomerAddress(input);
    revalidatePath('/account');
    revalidatePath('/checkout');
    return {
      success: true,
      data: { id },
      message: 'Address saved.',
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function deleteAddressAction(
  addressId: string,
): Promise<ActionResult<void>> {
  try {
    await removeCustomerAddress(addressId);
    revalidatePath('/account');
    revalidatePath('/checkout');
    return {
      success: true,
      data: undefined,
      message: 'Address removed.',
    };
  } catch (err) {
    return toActionError(err);
  }
}

export async function setDefaultAddressAction(
  addressId: string,
): Promise<ActionResult<void>> {
  try {
    await setDefaultCustomerAddress(addressId);
    revalidatePath('/account');
    revalidatePath('/checkout');
    return {
      success: true,
      data: undefined,
      message: 'Default address updated.',
    };
  } catch (err) {
    return toActionError(err);
  }
}
