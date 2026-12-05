import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ConflictError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '@/lib/errors';
import type { StoreCheckoutSettings } from '@/modules/checkout/types';

export interface CreateCheckoutOrderRpcResult {
  idempotent_replay: boolean;
  order_id: string;
  order_number: string;
  status: string;
  payment_method: 'razorpay' | 'cod';
  payment_status: string;
  total_paise: number;
  reservation_expires_at: string | null;
}

export async function fetchStoreCheckoutSettings(
  supabase: SupabaseClient,
): Promise<StoreCheckoutSettings> {
  const { data } = await supabase
    .from('store_settings')
    .select(
      'flat_shipping_paise, free_shipping_threshold_paise, cod_enabled, cod_fee_paise, cod_max_order_paise, reservation_ttl_minutes',
    )
    .eq('singleton_key', 'default')
    .maybeSingle();

  return {
    flatShippingPaise: data?.flat_shipping_paise ?? 4900,
    freeShippingThresholdPaise: data?.free_shipping_threshold_paise ?? 49900,
    codEnabled: data?.cod_enabled ?? true,
    codFeePaise: data?.cod_fee_paise ?? 0,
    codMaxOrderPaise: data?.cod_max_order_paise ?? 500000,
    reservationTtlMinutes: data?.reservation_ttl_minutes ?? 15,
  };
}

export function mapCheckoutRpcError(message: string): Error {
  if (message.startsWith('UNAUTHORIZED:')) {
    return new UnauthorizedError('Please sign in to complete checkout.');
  }
  if (message.startsWith('NOT_FOUND:')) {
    return new NotFoundError(message.replace('NOT_FOUND:', '').trim());
  }
  if (message.startsWith('INSUFFICIENT_STOCK:')) {
    const [, sku = 'item', avail = '0'] = message.split(':');
    return new ConflictError(
      `Insufficient stock for ${sku}: only ${avail} unit(s) available.`,
    );
  }
  if (message.startsWith('PRODUCT_UNAVAILABLE:')) {
    return new ConflictError(
      message.replace('PRODUCT_UNAVAILABLE:', '').trim(),
    );
  }
  if (
    message.startsWith('COUPON_') ||
    message.startsWith('COD_LIMIT_EXCEEDED:') ||
    message.startsWith('VALIDATION_ERROR:')
  ) {
    const clean = message.includes(':')
      ? message.slice(message.indexOf(':') + 1).trim()
      : message;
    return new ValidationError(clean);
  }
  return new ValidationError(message);
}

export async function callCreateCheckoutOrderRpc(
  supabase: SupabaseClient,
  params: {
    addressId: string;
    paymentMethod: 'razorpay' | 'cod';
    couponCode?: string;
    customerNotes?: string;
    idempotencyKey: string;
  },
): Promise<CreateCheckoutOrderRpcResult> {
  const { data, error } = await supabase.rpc('create_checkout_order', {
    p_address_id: params.addressId,
    p_payment_method: params.paymentMethod,
    p_coupon_code: params.couponCode || null,
    p_customer_notes: params.customerNotes || null,
    p_idempotency_key: params.idempotencyKey,
  });

  if (error || !data) {
    throw mapCheckoutRpcError(
      error?.message ?? 'Unable to create checkout order.',
    );
  }

  return data as CreateCheckoutOrderRpcResult;
}

export async function attachRazorpayOrderIdToPayment(
  adminSupabase: SupabaseClient,
  orderId: string,
  razorpayOrderId: string,
): Promise<void> {
  const { error } = await adminSupabase
    .from('payments')
    .update({ razorpay_order_id: razorpayOrderId })
    .eq('order_id', orderId)
    .eq('attempt_number', 1);

  if (error) {
    throw new Error(`Failed to persist Razorpay order ID: ${error.message}`);
  }
}

export async function fetchExistingRazorpayOrderId(
  adminSupabase: SupabaseClient,
  orderId: string,
): Promise<string | null> {
  const { data } = await adminSupabase
    .from('payments')
    .select('razorpay_order_id')
    .eq('order_id', orderId)
    .order('attempt_number', { ascending: false })
    .limit(1)
    .maybeSingle();

  return data?.razorpay_order_id ?? null;
}
