'use server';

import { revalidatePath } from 'next/cache';
import { AppError } from '@/lib/errors';
import type { ActionResult } from '@/modules/auth/types';
import {
  addToCart,
  applyCouponToCart,
  getCurrentCartSummary,
  removeCartItem,
  removeCouponFromCart,
  updateCartItemQuantity,
} from '@/modules/cart/service';
import type { CartSummary } from '@/modules/cart/types';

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
      message: err instanceof Error ? err.message : 'Cart update failed.',
    },
  };
}

export async function getCartAction(): Promise<ActionResult<CartSummary>> {
  try {
    const data = await getCurrentCartSummary();
    return { success: true, data };
  } catch (err) {
    return toActionError(err);
  }
}

export async function addToCartAction(
  input: unknown,
): Promise<ActionResult<CartSummary>> {
  try {
    const data = await addToCart(input);
    revalidatePath('/cart');
    revalidatePath('/checkout');
    return { success: true, data, message: 'Item added to cart.' };
  } catch (err) {
    return toActionError(err);
  }
}

export async function updateCartItemAction(
  input: unknown,
): Promise<ActionResult<CartSummary>> {
  try {
    const data = await updateCartItemQuantity(input);
    revalidatePath('/cart');
    revalidatePath('/checkout');
    return { success: true, data };
  } catch (err) {
    return toActionError(err);
  }
}

export async function removeCartItemAction(
  input: unknown,
): Promise<ActionResult<CartSummary>> {
  try {
    const data = await removeCartItem(input);
    revalidatePath('/cart');
    revalidatePath('/checkout');
    return { success: true, data };
  } catch (err) {
    return toActionError(err);
  }
}

export async function applyCouponAction(
  input: unknown,
): Promise<ActionResult<CartSummary>> {
  try {
    const data = await applyCouponToCart(input);
    revalidatePath('/cart');
    revalidatePath('/checkout');
    return { success: true, data, message: 'Coupon applied.' };
  } catch (err) {
    return toActionError(err);
  }
}

export async function removeCouponAction(): Promise<ActionResult<CartSummary>> {
  try {
    const data = await removeCouponFromCart();
    revalidatePath('/cart');
    revalidatePath('/checkout');
    return { success: true, data };
  } catch (err) {
    return toActionError(err);
  }
}
