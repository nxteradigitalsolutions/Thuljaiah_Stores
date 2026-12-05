import type { SupabaseClient } from '@supabase/supabase-js';
import type { CartLineItem, CartSummary } from '@/modules/cart/types';

export const EMPTY_CART_SUMMARY: CartSummary = {
  cartId: null,
  ownerType: 'none',
  items: [],
  totalItems: 0,
  subtotalPaise: 0,
  mrpTotalPaise: 0,
  savingsPaise: 0,
  shippingPaise: 0,
  freeShippingThresholdPaise: 49900,
  freeShippingRemainingPaise: 49900,
  appliedCouponCode: null,
  estimatedDiscountPaise: 0,
  couponMessage: null,
  warnings: [],
};

interface JoinedCartItemRow {
  id: string;
  variant_id: string;
  quantity: number;
  variant:
    | {
        id: string;
        sku: string;
        title: string;
        mrp_paise: number;
        price_paise: number;
        is_active: boolean;
        product:
          | {
              id: string;
              slug: string;
              name: string;
              is_active: boolean;
              product_images: Array<{
                url: string;
                is_primary: boolean;
                sort_order: number;
              }>;
            }
          | Array<{
              id: string;
              slug: string;
              name: string;
              is_active: boolean;
              product_images: Array<{
                url: string;
                is_primary: boolean;
                sort_order: number;
              }>;
            }>;
        inventory:
          | { available_qty: number }
          | Array<{ available_qty: number }>
          | null;
      }
    | Array<{
        id: string;
        sku: string;
        title: string;
        mrp_paise: number;
        price_paise: number;
        is_active: boolean;
        product:
          | {
              id: string;
              slug: string;
              name: string;
              is_active: boolean;
              product_images: Array<{
                url: string;
                is_primary: boolean;
                sort_order: number;
              }>;
            }
          | Array<{
              id: string;
              slug: string;
              name: string;
              is_active: boolean;
              product_images: Array<{
                url: string;
                is_primary: boolean;
                sort_order: number;
              }>;
            }>;
        inventory:
          | { available_qty: number }
          | Array<{ available_qty: number }>
          | null;
      }>;
}

function unwrap<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

export async function getOrCreateUserCartRow(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ id: string; coupon_code: string | null }> {
  const { data: existing } = await supabase
    .from('carts')
    .select('id, coupon_code')
    .eq('user_id', userId)
    .maybeSingle();

  if (existing) {
    return existing;
  }

  const { data: inserted, error } = await supabase
    .from('carts')
    .insert({ user_id: userId })
    .select('id, coupon_code')
    .single();

  if (error || !inserted) {
    const { data: retry } = await supabase
      .from('carts')
      .select('id, coupon_code')
      .eq('user_id', userId)
      .single();
    if (!retry) {
      throw new Error(error?.message ?? 'Unable to initialize customer cart.');
    }
    return retry;
  }

  return inserted;
}

export async function getOrCreateGuestCartRow(
  adminSupabase: SupabaseClient,
  guestToken: string,
): Promise<{ id: string; coupon_code: string | null }> {
  const { data: existing } = await adminSupabase
    .from('carts')
    .select('id, coupon_code')
    .eq('guest_token', guestToken)
    .maybeSingle();

  if (existing) {
    return existing;
  }

  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data: inserted, error } = await adminSupabase
    .from('carts')
    .insert({ guest_token: guestToken, expires_at: expiresAt })
    .select('id, coupon_code')
    .single();

  if (error || !inserted) {
    throw new Error(error?.message ?? 'Unable to initialize guest cart.');
  }

  return inserted;
}

export async function fetchVariantStockAndStatus(
  supabase: SupabaseClient,
  variantId: string,
): Promise<{
  variantId: string;
  variantActive: boolean;
  productActive: boolean;
  availableQty: number;
  pricePaise: number;
} | null> {
  const { data, error } = await supabase
    .from('product_variants')
    .select(
      `
      id, price_paise, is_active,
      product:products(is_active),
      inventory(available_qty)
    `,
    )
    .eq('id', variantId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const product = unwrap(
    data.product as unknown as { is_active: boolean } | Array<{ is_active: boolean }>,
  );
  const inv = unwrap(
    data.inventory as unknown as { available_qty: number } | Array<{ available_qty: number }>,
  );

  return {
    variantId: data.id,
    variantActive: data.is_active,
    productActive: product?.is_active ?? false,
    availableQty: inv?.available_qty ?? 0,
    pricePaise: data.price_paise,
  };
}

export async function hydrateCartSummaryFromDb(
  supabase: SupabaseClient,
  adminSupabaseForCoupons: SupabaseClient | null,
  cartRow: { id: string; coupon_code: string | null },
  ownerType: 'user' | 'guest',
  userId?: string,
): Promise<CartSummary> {
  const [{ data: itemsData }, { data: settingsData }] = await Promise.all([
    supabase
      .from('cart_items')
      .select(
        `
        id, variant_id, quantity,
        variant:product_variants!inner(
          id, sku, title, mrp_paise, price_paise, is_active,
          product:products!inner(
            id, slug, name, is_active,
            product_images(url, is_primary, sort_order)
          ),
          inventory(available_qty)
        )
      `,
      )
      .eq('cart_id', cartRow.id)
      .order('created_at', { ascending: true }),
    supabase
      .from('store_settings')
      .select('flat_shipping_paise, free_shipping_threshold_paise')
      .eq('singleton_key', 'default')
      .maybeSingle(),
  ]);

  const flatShippingPaise = settingsData?.flat_shipping_paise ?? 4900;
  const freeThresholdPaise = settingsData?.free_shipping_threshold_paise ?? 49900;

  const warnings: string[] = [];
  const items: CartLineItem[] = [];

  for (const raw of (itemsData ?? []) as unknown as JoinedCartItemRow[]) {
    const variant = unwrap(raw.variant);
    if (!variant) continue;
    const product = unwrap(variant.product);
    if (!product) continue;
    const inv = unwrap(variant.inventory);
    const availableQty = inv?.available_qty ?? 0;
    const isAvailable = variant.is_active && product.is_active && availableQty > 0;

    if (!isAvailable) {
      warnings.push(`${product.name} (${variant.title}) is currently unavailable.`);
    } else if (raw.quantity > availableQty) {
      warnings.push(
        `Only ${availableQty} unit(s) of ${product.name} (${variant.title}) are available.`,
      );
    }

    const sortedImages = [...(product.product_images ?? [])].sort(
      (a, b) => Number(b.is_primary) - Number(a.is_primary) || a.sort_order - b.sort_order,
    );

    items.push({
      id: raw.id,
      variantId: variant.id,
      productId: product.id,
      productSlug: product.slug,
      productName: product.name,
      variantTitle: variant.title,
      sku: variant.sku,
      imageUrl: sortedImages[0]?.url ?? '/images/products/quality-seal.svg',
      unitMrpPaise: variant.mrp_paise,
      unitPricePaise: variant.price_paise,
      availableQty,
      quantity: raw.quantity,
      lineTotalPaise: variant.price_paise * raw.quantity,
      isAvailable,
    });
  }

  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalPaise = items.reduce((sum, item) => sum + item.lineTotalPaise, 0);
  const mrpTotalPaise = items.reduce(
    (sum, item) => sum + item.unitMrpPaise * item.quantity,
    0,
  );
  const savingsPaise = Math.max(0, mrpTotalPaise - subtotalPaise);
  const shippingPaise =
    subtotalPaise === 0 || subtotalPaise >= freeThresholdPaise
      ? 0
      : flatShippingPaise;
  const freeShippingRemainingPaise = Math.max(0, freeThresholdPaise - subtotalPaise);

  let estimatedDiscountPaise = 0;
  let couponMessage: string | null = null;
  let appliedCouponCode = cartRow.coupon_code;

  if (appliedCouponCode && subtotalPaise > 0 && adminSupabaseForCoupons) {
    const evalResult = await evaluateCouponOnServer(
      adminSupabaseForCoupons,
      appliedCouponCode,
      subtotalPaise,
      userId,
    );
    if (evalResult.valid) {
      estimatedDiscountPaise = evalResult.discountPaise;
      couponMessage = evalResult.message;
    } else {
      couponMessage = evalResult.message;
      appliedCouponCode = null;
    }
  }

  return {
    cartId: cartRow.id,
    ownerType,
    items,
    totalItems,
    subtotalPaise,
    mrpTotalPaise,
    savingsPaise,
    shippingPaise,
    freeShippingThresholdPaise: freeThresholdPaise,
    freeShippingRemainingPaise,
    appliedCouponCode,
    estimatedDiscountPaise,
    couponMessage,
    warnings,
  };
}

export async function evaluateCouponOnServer(
  adminSupabase: SupabaseClient,
  rawCode: string,
  subtotalPaise: number,
  userId?: string,
): Promise<{ valid: boolean; discountPaise: number; message: string; couponId?: string }> {
  const code = rawCode.trim().toUpperCase();
  const { data: coupon, error } = await adminSupabase
    .from('coupons')
    .select('*')
    .eq('code', code)
    .maybeSingle();

  if (error || !coupon || !coupon.is_active) {
    return { valid: false, discountPaise: 0, message: 'Coupon code is invalid or inactive.' };
  }

  const now = Date.now();
  if (
    now < new Date(coupon.starts_at).getTime() ||
    (coupon.ends_at && now > new Date(coupon.ends_at).getTime())
  ) {
    return { valid: false, discountPaise: 0, message: 'Coupon is outside its validity window.' };
  }

  if (subtotalPaise < coupon.min_order_paise) {
    return {
      valid: false,
      discountPaise: 0,
      message: `Minimum subtotal of ₹${(coupon.min_order_paise / 100).toFixed(0)} required for ${code}.`,
    };
  }

  if (coupon.usage_limit !== null && coupon.usage_count >= coupon.usage_limit) {
    return { valid: false, discountPaise: 0, message: 'Coupon usage limit reached.' };
  }

  if (userId) {
    const { count } = await adminSupabase
      .from('orders')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('coupon_id', coupon.id)
      .not('status', 'in', '("cancelled","expired")');

    if ((count ?? 0) >= coupon.per_user_limit) {
      return {
        valid: false,
        discountPaise: 0,
        message: 'You have already reached the usage limit for this coupon.',
      };
    }
  }

  let discountPaise = 0;
  if (coupon.discount_type === 'flat_paise') {
    discountPaise = Math.min(subtotalPaise, coupon.discount_value);
  } else {
    discountPaise = Math.floor((subtotalPaise * coupon.discount_value) / 10000);
    if (coupon.max_discount_paise !== null) {
      discountPaise = Math.min(discountPaise, coupon.max_discount_paise);
    }
    discountPaise = Math.min(discountPaise, subtotalPaise);
  }

  return {
    valid: true,
    discountPaise,
    couponId: coupon.id,
    message: `Coupon ${code} applied.`,
  };
}
