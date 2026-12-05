import type { SupabaseClient } from '@supabase/supabase-js';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSupabasePublicConfigured } from '@/lib/supabase/public';
import { createClient } from '@/lib/supabase/server';
import { getCurrentAuthContext } from '@/modules/auth/service';
import {
  clearGuestTokenCookie,
  getOrCreateGuestTokenCookie,
  readVerifiedGuestToken,
} from '@/modules/cart/guest-cookie';
import {
  EMPTY_CART_SUMMARY,
  evaluateCouponOnServer,
  fetchVariantStockAndStatus,
  getOrCreateGuestCartRow,
  getOrCreateUserCartRow,
  hydrateCartSummaryFromDb,
} from '@/modules/cart/repository';
import {
  addToCartSchema,
  applyCouponSchema,
  removeCartItemSchema,
  updateCartItemSchema,
} from '@/modules/cart/schema';
import type { CartSummary } from '@/modules/cart/types';

function tryCreateAdminClient(): SupabaseClient | null {
  try {
    return createAdminClient();
  } catch {
    return null;
  }
}

async function resolveActiveCartTarget(createIfMissing: boolean): Promise<{
  supabase: SupabaseClient;
  adminSupabase: SupabaseClient | null;
  cartRow: { id: string; coupon_code: string | null } | null;
  ownerType: 'user' | 'guest' | 'none';
  userId?: string;
}> {
  const supabase = await createClient();
  const adminSupabase = tryCreateAdminClient();
  const authUser = await getCurrentAuthContext();

  if (authUser) {
    if (!createIfMissing) {
      const { data: existing } = await supabase
        .from('carts')
        .select('id, coupon_code')
        .eq('user_id', authUser.id)
        .maybeSingle();
      return {
        supabase,
        adminSupabase,
        cartRow: existing ?? null,
        ownerType: 'user',
        userId: authUser.id,
      };
    }

    const cartRow = await getOrCreateUserCartRow(supabase, authUser.id);
    return {
      supabase,
      adminSupabase,
      cartRow,
      ownerType: 'user',
      userId: authUser.id,
    };
  }

  if (!adminSupabase) {
    return { supabase, adminSupabase: null, cartRow: null, ownerType: 'none' };
  }

  const guestToken = createIfMissing
    ? await getOrCreateGuestTokenCookie()
    : await readVerifiedGuestToken();

  if (!guestToken) {
    return { supabase: adminSupabase, adminSupabase, cartRow: null, ownerType: 'none' };
  }

  if (!createIfMissing) {
    const { data: existing } = await adminSupabase
      .from('carts')
      .select('id, coupon_code')
      .eq('guest_token', guestToken)
      .maybeSingle();
    return {
      supabase: adminSupabase,
      adminSupabase,
      cartRow: existing ?? null,
      ownerType: 'guest',
    };
  }

  const cartRow = await getOrCreateGuestCartRow(adminSupabase, guestToken);
  return {
    supabase: adminSupabase,
    adminSupabase,
    cartRow,
    ownerType: 'guest',
  };
}

export async function getCurrentCartSummary(): Promise<CartSummary> {
  if (!isSupabasePublicConfigured()) {
    return EMPTY_CART_SUMMARY;
  }

  try {
    const target = await resolveActiveCartTarget(false);
    if (!target.cartRow || target.ownerType === 'none') {
      return EMPTY_CART_SUMMARY;
    }

    return hydrateCartSummaryFromDb(
      target.supabase,
      target.adminSupabase,
      target.cartRow,
      target.ownerType,
      target.userId,
    );
  } catch {
    return EMPTY_CART_SUMMARY;
  }
}

export async function addToCart(
  rawInput: unknown,
  overrideDeps?: {
    supabase: SupabaseClient;
    adminSupabase?: SupabaseClient;
    userId: string;
  },
): Promise<CartSummary> {
  const parsed = addToCartSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid cart quantity.',
    );
  }

  const target = overrideDeps
    ? {
        supabase: overrideDeps.supabase,
        adminSupabase: overrideDeps.adminSupabase ?? overrideDeps.supabase,
        cartRow: await getOrCreateUserCartRow(overrideDeps.supabase, overrideDeps.userId),
        ownerType: 'user' as const,
        userId: overrideDeps.userId,
      }
    : await resolveActiveCartTarget(true);

  if (!target.cartRow || target.ownerType === 'none') {
    throw new ValidationError('Cart session is unavailable.');
  }

  const variantInfo = await fetchVariantStockAndStatus(
    target.supabase,
    parsed.data.variantId,
  );
  if (!variantInfo || !variantInfo.variantActive || !variantInfo.productActive) {
    throw new NotFoundError('This product variant is unavailable.');
  }

  const { data: existingItem } = await target.supabase
    .from('cart_items')
    .select('id, quantity')
    .eq('cart_id', target.cartRow.id)
    .eq('variant_id', parsed.data.variantId)
    .maybeSingle();

  const nextQty = (existingItem?.quantity ?? 0) + parsed.data.quantity;
  if (nextQty > 99) {
    throw new ValidationError('Maximum quantity per item in cart is 99.');
  }
  if (nextQty > variantInfo.availableQty) {
    throw new ConflictError(
      variantInfo.availableQty <= 0
        ? 'This item is currently out of stock.'
        : `Only ${variantInfo.availableQty} unit(s) available in stock.`,
    );
  }

  const { error } = await target.supabase.from('cart_items').upsert(
    {
      cart_id: target.cartRow.id,
      variant_id: parsed.data.variantId,
      quantity: nextQty,
    },
    { onConflict: 'cart_id,variant_id' },
  );

  if (error) {
    throw new ValidationError(error.message);
  }

  return hydrateCartSummaryFromDb(
    target.supabase,
    target.adminSupabase,
    target.cartRow,
    target.ownerType,
    target.userId,
  );
}

export async function updateCartItemQuantity(
  rawInput: unknown,
  overrideDeps?: {
    supabase: SupabaseClient;
    adminSupabase?: SupabaseClient;
    userId: string;
  },
): Promise<CartSummary> {
  const parsed = updateCartItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid cart quantity.',
    );
  }

  const target = overrideDeps
    ? {
        supabase: overrideDeps.supabase,
        adminSupabase: overrideDeps.adminSupabase ?? overrideDeps.supabase,
        cartRow: await getOrCreateUserCartRow(overrideDeps.supabase, overrideDeps.userId),
        ownerType: 'user' as const,
        userId: overrideDeps.userId,
      }
    : await resolveActiveCartTarget(true);

  if (!target.cartRow || target.ownerType === 'none') {
    throw new ValidationError('Cart session is unavailable.');
  }

  if (parsed.data.quantity === 0) {
    await target.supabase
      .from('cart_items')
      .delete()
      .eq('cart_id', target.cartRow.id)
      .eq('variant_id', parsed.data.variantId);
  } else {
    const variantInfo = await fetchVariantStockAndStatus(
      target.supabase,
      parsed.data.variantId,
    );
    if (!variantInfo || !variantInfo.variantActive || !variantInfo.productActive) {
      throw new NotFoundError('This product variant is unavailable.');
    }

    if (parsed.data.quantity > variantInfo.availableQty) {
      throw new ConflictError(
        variantInfo.availableQty <= 0
          ? 'This item is currently out of stock.'
          : `Only ${variantInfo.availableQty} unit(s) available in stock.`,
      );
    }

    const { error } = await target.supabase
      .from('cart_items')
      .update({ quantity: parsed.data.quantity })
      .eq('cart_id', target.cartRow.id)
      .eq('variant_id', parsed.data.variantId);

    if (error) {
      throw new ValidationError(error.message);
    }
  }

  return hydrateCartSummaryFromDb(
    target.supabase,
    target.adminSupabase,
    target.cartRow,
    target.ownerType,
    target.userId,
  );
}

export async function removeCartItem(
  rawInput: unknown,
  overrideDeps?: {
    supabase: SupabaseClient;
    adminSupabase?: SupabaseClient;
    userId: string;
  },
): Promise<CartSummary> {
  const parsed = removeCartItemSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError('Invalid cart item.');
  }

  return updateCartItemQuantity(
    { variantId: parsed.data.variantId, quantity: 0 },
    overrideDeps,
  );
}

export async function applyCouponToCart(
  rawInput: unknown,
  overrideDeps?: {
    supabase: SupabaseClient;
    adminSupabase?: SupabaseClient;
    userId: string;
  },
): Promise<CartSummary> {
  const parsed = applyCouponSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Enter a valid coupon code.',
    );
  }

  const target = overrideDeps
    ? {
        supabase: overrideDeps.supabase,
        adminSupabase: overrideDeps.adminSupabase ?? overrideDeps.supabase,
        cartRow: await getOrCreateUserCartRow(overrideDeps.supabase, overrideDeps.userId),
        ownerType: 'user' as const,
        userId: overrideDeps.userId,
      }
    : await resolveActiveCartTarget(true);

  if (!target.cartRow || target.ownerType === 'none' || !target.adminSupabase) {
    throw new ValidationError('Coupon validation requires an active cart.');
  }

  const summary = await hydrateCartSummaryFromDb(
    target.supabase,
    target.adminSupabase,
    { ...target.cartRow, coupon_code: null },
    target.ownerType,
    target.userId,
  );

  if (summary.subtotalPaise <= 0) {
    throw new ValidationError('Add items to your cart before applying a coupon.');
  }

  const evalRes = await evaluateCouponOnServer(
    target.adminSupabase,
    parsed.data.code,
    summary.subtotalPaise,
    target.userId,
  );

  if (!evalRes.valid) {
    throw new ValidationError(evalRes.message);
  }

  const { error: updateErr } = await target.supabase
    .from('carts')
    .update({ coupon_code: parsed.data.code })
    .eq('id', target.cartRow.id);

  if (updateErr) {
    throw new ValidationError(updateErr.message);
  }

  return hydrateCartSummaryFromDb(
    target.supabase,
    target.adminSupabase,
    { id: target.cartRow.id, coupon_code: parsed.data.code },
    target.ownerType,
    target.userId,
  );
}

export async function removeCouponFromCart(): Promise<CartSummary> {
  const target = await resolveActiveCartTarget(false);
  if (!target.cartRow || target.ownerType === 'none') {
    return EMPTY_CART_SUMMARY;
  }

  const { error: updateErr } = await target.supabase
    .from('carts')
    .update({ coupon_code: null })
    .eq('id', target.cartRow.id);

  if (updateErr) {
    throw new ValidationError(updateErr.message);
  }

  return hydrateCartSummaryFromDb(
    target.supabase,
    target.adminSupabase,
    { id: target.cartRow.id, coupon_code: null },
    target.ownerType,
    target.userId,
  );
}

export async function mergeGuestCartIfPresent(): Promise<void> {
  try {
    const guestToken = await readVerifiedGuestToken();
    if (!guestToken) return;

    const supabase = await createClient();
    const authUser = await getCurrentAuthContext(supabase);
    if (!authUser) return;

    await supabase.rpc('merge_guest_cart', { p_guest_token: guestToken });
    await clearGuestTokenCookie();
  } catch {
    // Non-fatal: avoid blocking login if guest cart already expired or env missing
  }
}
