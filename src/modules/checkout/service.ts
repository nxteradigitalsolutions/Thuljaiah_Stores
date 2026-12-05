import type { SupabaseClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { CACHE_TAGS, revalidateCatalogTags } from '@/lib/cache';
import { ValidationError } from '@/lib/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { isSupabasePublicConfigured } from '@/lib/supabase/public';
import { createClient } from '@/lib/supabase/server';
import { fetchOwnAddresses } from '@/modules/auth/repository';
import { requireAuth } from '@/modules/auth/service';
import {
  getCurrentCartSummary,
  mergeGuestCartIfPresent,
} from '@/modules/cart/service';
import {
  createRazorpayOrder,
  type RazorpayOrderCreateParams,
} from '@/modules/checkout/razorpay-client';
import {
  attachRazorpayOrderIdToPayment,
  callCreateCheckoutOrderRpc,
  fetchExistingRazorpayOrderId,
  fetchStoreCheckoutSettings,
} from '@/modules/checkout/repository';
import { placeOrderSchema } from '@/modules/checkout/schema';
import type {
  CheckoutPreview,
  PlaceOrderResult,
} from '@/modules/checkout/types';

export async function getCheckoutPreview(): Promise<CheckoutPreview> {
  const supabase = await createClient();
  const authUser = await requireAuth(supabase);

  // Merge any guest cart before hydrating checkout totals
  await mergeGuestCartIfPresent();

  const [cart, addresses, settings] = await Promise.all([
    getCurrentCartSummary(),
    fetchOwnAddresses(supabase, authUser.id),
    fetchStoreCheckoutSettings(supabase),
  ]);

  const razorpayConfigured = Boolean(
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET,
  );

  return { cart, addresses, settings, razorpayConfigured };
}

export interface CheckoutServiceDeps {
  supabase?: SupabaseClient;
  adminSupabase?: SupabaseClient;
  createRazorpayOrderFn?: typeof createRazorpayOrder;
  skipRevalidate?: boolean;
}

export async function placeCheckoutOrder(
  rawInput: unknown,
  deps: CheckoutServiceDeps = {},
): Promise<PlaceOrderResult> {
  const parsed = placeOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid checkout submission.',
    );
  }

  if (!deps.supabase && !isSupabasePublicConfigured()) {
    throw new ValidationError(
      'Supabase database configuration is required to place orders.',
    );
  }

  const supabase = deps.supabase ?? (await createClient());
  await requireAuth(supabase);

  const input = parsed.data;
  const rpcResult = await callCreateCheckoutOrderRpc(supabase, {
    addressId: input.addressId,
    paymentMethod: input.paymentMethod,
    couponCode: input.couponCode || undefined,
    customerNotes: input.customerNotes || undefined,
    idempotencyKey: input.idempotencyKey,
  });

  const result: PlaceOrderResult = {
    idempotentReplay: rpcResult.idempotent_replay,
    orderId: rpcResult.order_id,
    orderNumber: rpcResult.order_number,
    status: rpcResult.status,
    paymentMethod: rpcResult.payment_method,
    paymentStatus: rpcResult.payment_status,
    totalPaise: Number(rpcResult.total_paise),
    reservationExpiresAt: rpcResult.reservation_expires_at,
  };

  if (result.paymentMethod === 'razorpay') {
    const adminSupabase = deps.adminSupabase ?? createAdminClient();

    if (result.idempotentReplay) {
      if (result.status === 'cancelled' || result.status === 'expired') {
        throw new ValidationError(
          'Previous checkout attempt was cancelled or expired. Please try placing your order again.',
        );
      }
      const existingRzpId = await fetchExistingRazorpayOrderId(
        adminSupabase,
        result.orderId,
      );
      if (existingRzpId && process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID) {
        result.razorpay = {
          orderId: existingRzpId,
          amountPaise: result.totalPaise,
          currency: 'INR',
          keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
        };
      }
      return result;
    }

    const rzpCreator: (
      params: RazorpayOrderCreateParams,
    ) => ReturnType<typeof createRazorpayOrder> =
      deps.createRazorpayOrderFn ?? createRazorpayOrder;

    try {
      const { order: rzpOrder, keyId } = await rzpCreator({
        amountPaise: result.totalPaise,
        receipt: result.orderNumber,
        notes: {
          order_id: result.orderId,
          order_number: result.orderNumber,
        },
      });

      await attachRazorpayOrderIdToPayment(
        adminSupabase,
        result.orderId,
        rzpOrder.id,
      );

      result.razorpay = {
        orderId: rzpOrder.id,
        amountPaise: rzpOrder.amount,
        currency: 'INR',
        keyId,
      };
    } catch (gatewayErr) {
      // Safe checkout rollback: immediately release the 15-minute stock reservation
      await supabase.rpc('cancel_order', {
        p_order_id: result.orderId,
        p_reason: 'Razorpay order initialization failed',
      });
      throw gatewayErr;
    }
  }

  if (!deps.skipRevalidate) {
    revalidateCatalogTags(
      [CACHE_TAGS.products],
      ['/cart', '/checkout', '/account/orders', '/products'],
    );
    revalidatePath(`/account/orders/${result.orderId}`);
  }

  return result;
}
