import type { SupabaseClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { ConflictError, NotFoundError, ValidationError } from '@/lib/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { requireAdmin } from '@/modules/auth/service';
import {
  fetchAdminCoupons,
  fetchAdminCustomers,
  fetchAdminDashboardOverview,
  fetchAdminOrderDetail,
  fetchAdminOrders,
  fetchAdminReportsData,
  fetchAdminStoreSettings,
} from '@/modules/admin/repository';
import {
  adminCustomersQuerySchema,
  adminOrdersQuerySchema,
  cancelAdminOrderSchema,
  couponUpsertSchema,
  markCodCollectedSchema,
  storeSettingsUpdateSchema,
  toggleCouponSchema,
  updateOrderStatusSchema,
} from '@/modules/admin/schema';
import type {
  AdminCoupon,
  AdminCustomerSummary,
  AdminDashboardOverview,
  AdminOrderDetail,
  AdminOrderSummary,
  AdminPaginatedResult,
  AdminReportsData,
  AdminStoreSettings,
} from '@/modules/admin/types';

export interface AdminServiceDeps {
  supabase?: SupabaseClient;
  adminSupabase?: SupabaseClient;
  skipRevalidate?: boolean;
}

function revalidatePathsSafe(paths: string[], skip?: boolean) {
  if (skip) return;
  for (const path of paths) {
    revalidatePath(path);
  }
}

export async function getAdminDashboardOverview(
  deps: AdminServiceDeps = {},
): Promise<AdminDashboardOverview> {
  const supabase = deps.supabase ?? (await createClient());
  await requireAdmin(supabase);
  return fetchAdminDashboardOverview(supabase);
}

export async function listAdminOrders(
  rawQuery: unknown,
  deps: AdminServiceDeps = {},
): Promise<AdminPaginatedResult<AdminOrderSummary>> {
  const parsed = adminOrdersQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid order query filters.',
    );
  }

  const supabase = deps.supabase ?? (await createClient());
  await requireAdmin(supabase);
  return fetchAdminOrders(supabase, parsed.data);
}

export async function getAdminOrderDetail(
  orderId: string,
  deps: AdminServiceDeps = {},
): Promise<AdminOrderDetail> {
  if (!/^[0-9a-f-]{36}$/i.test(orderId)) {
    throw new ValidationError('Invalid order ID.');
  }

  const supabase = deps.supabase ?? (await createClient());
  await requireAdmin(supabase);
  const order = await fetchAdminOrderDetail(supabase, orderId);
  if (!order) {
    throw new NotFoundError('Order not found.');
  }
  return order;
}

export async function updateAdminOrderStatus(
  rawInput: unknown,
  deps: AdminServiceDeps = {},
): Promise<{ orderId: string; status: string }> {
  const parsed = updateOrderStatusSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid order status update.',
    );
  }

  const supabase = deps.supabase ?? (await createClient());
  await requireAdmin(supabase);

  const { data, error } = await supabase.rpc('admin_update_order_status', {
    p_order_id: parsed.data.orderId,
    p_to_status: parsed.data.toStatus,
    p_carrier_name: parsed.data.carrierName || null,
    p_tracking_number: parsed.data.trackingNumber || null,
    p_tracking_url: parsed.data.trackingUrl || null,
    p_note: parsed.data.note || null,
  });

  if (error || !data) {
    const message = error?.message ?? 'Unable to update order status.';
    if (message.includes('CONFLICT')) {
      throw new ConflictError(message.replace(/^CONFLICT:\s*/i, ''));
    }
    throw new ValidationError(message);
  }

  revalidatePathsSafe(
    [
      '/admin',
      '/admin/orders',
      `/admin/orders/${parsed.data.orderId}`,
      '/account/orders',
      `/account/orders/${parsed.data.orderId}`,
    ],
    deps.skipRevalidate,
  );

  const result = data as { order_id: string; status: string };
  return { orderId: result.order_id, status: result.status };
}

export async function markCodPaymentCollected(
  rawInput: unknown,
  deps: AdminServiceDeps = {},
): Promise<void> {
  const parsed = markCodCollectedSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError('Invalid COD payment confirmation request.');
  }

  const supabase = deps.supabase ?? (await createClient());
  const adminSupabase = deps.adminSupabase ?? createAdminClient();
  const adminUser = await requireAdmin(supabase);

  const { data: order, error: orderErr } = await adminSupabase
    .from('orders')
    .select('id, status, payment_method, payment_status')
    .eq('id', parsed.data.orderId)
    .maybeSingle();

  if (orderErr || !order) {
    throw new NotFoundError('Order not found.');
  }
  if (order.payment_method !== 'cod') {
    throw new ConflictError('Only COD orders can be marked as COD collected.');
  }
  if (order.payment_status === 'paid') {
    return;
  }
  if (order.status === 'cancelled' || order.status === 'expired') {
    throw new ConflictError('Cannot collect payment for a cancelled or expired order.');
  }

  const nowIso = new Date().toISOString();

  const { error: orderUpdateErr } = await adminSupabase
    .from('orders')
    .update({ payment_status: 'paid' })
    .eq('id', order.id);

  if (orderUpdateErr) {
    throw new ValidationError(orderUpdateErr.message);
  }

  await adminSupabase
    .from('payments')
    .update({ status: 'cod_collected', paid_at: nowIso })
    .eq('order_id', order.id)
    .eq('provider', 'cod');

  await adminSupabase.from('order_status_history').insert({
    order_id: order.id,
    from_status: order.status,
    to_status: order.status,
    note: parsed.data.note || 'Cash on Delivery payment marked as collected by admin',
    changed_by: adminUser.id,
  });

  await adminSupabase.from('audit_logs').insert({
    actor_id: adminUser.id,
    actor_role: 'admin',
    action: 'order.cod_collected',
    entity_type: 'orders',
    entity_id: order.id,
    old_values: { payment_status: order.payment_status },
    new_values: { payment_status: 'paid', note: parsed.data.note ?? null },
  });

  revalidatePathsSafe(
    [
      '/admin',
      '/admin/orders',
      `/admin/orders/${order.id}`,
      `/account/orders/${order.id}`,
    ],
    deps.skipRevalidate,
  );
}

export async function cancelAdminOrder(
  rawInput: unknown,
  deps: AdminServiceDeps = {},
): Promise<{ orderId: string; status: string }> {
  const parsed = cancelAdminOrderSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid cancellation request.',
    );
  }

  const supabase = deps.supabase ?? (await createClient());
  await requireAdmin(supabase);

  const { data, error } = await supabase.rpc('cancel_order', {
    p_order_id: parsed.data.orderId,
    p_reason: parsed.data.reason,
  });

  if (error || !data) {
    const message = error?.message ?? 'Unable to cancel order.';
    if (message.includes('CONFLICT')) {
      throw new ConflictError(message.replace(/^CONFLICT:\s*/i, ''));
    }
    throw new ValidationError(message);
  }

  revalidatePathsSafe(
    [
      '/admin',
      '/admin/orders',
      `/admin/orders/${parsed.data.orderId}`,
      '/admin/inventory',
      '/account/orders',
      `/account/orders/${parsed.data.orderId}`,
    ],
    deps.skipRevalidate,
  );

  const result = data as { order_id: string; status: string };
  return { orderId: result.order_id, status: result.status };
}

export async function listAdminCustomers(
  rawQuery: unknown,
  deps: AdminServiceDeps = {},
): Promise<AdminPaginatedResult<AdminCustomerSummary>> {
  const parsed = adminCustomersQuerySchema.safeParse(rawQuery);
  if (!parsed.success) {
    throw new ValidationError('Invalid customer query.');
  }

  const supabase = deps.supabase ?? (await createClient());
  await requireAdmin(supabase);
  return fetchAdminCustomers(supabase, parsed.data);
}

export async function listAdminCoupons(
  deps: AdminServiceDeps = {},
): Promise<AdminCoupon[]> {
  const supabase = deps.supabase ?? (await createClient());
  await requireAdmin(supabase);
  return fetchAdminCoupons(supabase);
}

export async function upsertAdminCoupon(
  rawInput: unknown,
  deps: AdminServiceDeps = {},
): Promise<{ id: string; code: string }> {
  const parsed = couponUpsertSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid coupon details.',
    );
  }

  const supabase = deps.supabase ?? (await createClient());
  const adminSupabase = deps.adminSupabase ?? createAdminClient();
  const adminUser = await requireAdmin(supabase);

  const payload = {
    code: parsed.data.code,
    description: parsed.data.description || null,
    discount_type: parsed.data.discountType,
    discount_value: parsed.data.discountValue,
    max_discount_paise:
      parsed.data.discountType === 'percentage'
        ? (parsed.data.maxDiscountPaise ?? null)
        : null,
    min_order_paise: parsed.data.minOrderPaise,
    usage_limit: parsed.data.usageLimit ?? null,
    per_user_limit: parsed.data.perUserLimit,
    starts_at: new Date(parsed.data.startsAt).toISOString(),
    ends_at: parsed.data.endsAt
      ? new Date(parsed.data.endsAt).toISOString()
      : null,
    is_active: parsed.data.isActive,
  };

  let couponId: string;
  if (parsed.data.id) {
    const { data, error } = await supabase
      .from('coupons')
      .update(payload)
      .eq('id', parsed.data.id)
      .select('id, code')
      .maybeSingle();

    if (error || !data) {
      throw new ValidationError(error?.message ?? 'Coupon not found.');
    }
    couponId = data.id;
  } else {
    const { data, error } = await supabase
      .from('coupons')
      .insert(payload)
      .select('id, code')
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        throw new ConflictError(`Coupon code ${parsed.data.code} already exists.`);
      }
      throw new ValidationError(error?.message ?? 'Unable to create coupon.');
    }
    couponId = data.id;
  }

  await adminSupabase.from('audit_logs').insert({
    actor_id: adminUser.id,
    actor_role: 'admin',
    action: parsed.data.id ? 'coupon.update' : 'coupon.create',
    entity_type: 'coupons',
    entity_id: couponId,
    new_values: payload,
  });

  revalidatePathsSafe(
    ['/admin', '/admin/coupons', '/cart', '/checkout'],
    deps.skipRevalidate,
  );

  return { id: couponId, code: parsed.data.code };
}

export async function toggleAdminCoupon(
  rawInput: unknown,
  deps: AdminServiceDeps = {},
): Promise<void> {
  const parsed = toggleCouponSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError('Invalid coupon toggle request.');
  }

  const supabase = deps.supabase ?? (await createClient());
  const adminSupabase = deps.adminSupabase ?? createAdminClient();
  const adminUser = await requireAdmin(supabase);

  const { data, error } = await supabase
    .from('coupons')
    .update({ is_active: parsed.data.isActive })
    .eq('id', parsed.data.couponId)
    .select('id, code')
    .maybeSingle();

  if (error || !data) {
    throw new NotFoundError('Coupon not found.');
  }

  await adminSupabase.from('audit_logs').insert({
    actor_id: adminUser.id,
    actor_role: 'admin',
    action: 'coupon.toggle',
    entity_type: 'coupons',
    entity_id: data.id,
    new_values: { code: data.code, is_active: parsed.data.isActive },
  });

  revalidatePathsSafe(
    ['/admin', '/admin/coupons', '/cart', '/checkout'],
    deps.skipRevalidate,
  );
}

export async function getAdminStoreSettings(
  deps: AdminServiceDeps = {},
): Promise<AdminStoreSettings> {
  const supabase = deps.supabase ?? (await createClient());
  await requireAdmin(supabase);
  return fetchAdminStoreSettings(supabase);
}

export async function updateAdminStoreSettings(
  rawInput: unknown,
  deps: AdminServiceDeps = {},
): Promise<AdminStoreSettings> {
  const parsed = storeSettingsUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid store settings input.',
    );
  }

  const supabase = deps.supabase ?? (await createClient());
  const adminSupabase = deps.adminSupabase ?? createAdminClient();
  const adminUser = await requireAdmin(supabase);

  const { data: existing } = await supabase
    .from('store_settings')
    .select(
      'id, store_name, flat_shipping_paise, free_shipping_threshold_paise, cod_enabled, cod_fee_paise, cod_max_order_paise, reservation_ttl_minutes',
    )
    .eq('singleton_key', 'default')
    .single();

  const updatePayload = {
    store_name: parsed.data.storeName,
    flat_shipping_paise: parsed.data.flatShippingPaise,
    free_shipping_threshold_paise: parsed.data.freeShippingThresholdPaise,
    cod_enabled: parsed.data.codEnabled,
    cod_fee_paise: parsed.data.codFeePaise,
    cod_max_order_paise: parsed.data.codMaxOrderPaise,
    reservation_ttl_minutes: parsed.data.reservationTtlMinutes,
    updated_by: adminUser.id,
  };

  const { data: updated, error } = await supabase
    .from('store_settings')
    .update(updatePayload)
    .eq('singleton_key', 'default')
    .select(
      'id, store_name, flat_shipping_paise, free_shipping_threshold_paise, cod_enabled, cod_fee_paise, cod_max_order_paise, reservation_ttl_minutes, updated_at',
    )
    .single();

  if (error || !updated) {
    throw new ValidationError(error?.message ?? 'Failed to update settings.');
  }

  await adminSupabase.from('audit_logs').insert({
    actor_id: adminUser.id,
    actor_role: 'admin',
    action: 'settings.update',
    entity_type: 'store_settings',
    entity_id: updated.id,
    old_values: existing ?? null,
    new_values: updatePayload,
  });

  revalidatePathsSafe(
    ['/admin', '/admin/settings', '/cart', '/checkout'],
    deps.skipRevalidate,
  );

  return {
    id: updated.id,
    storeName: updated.store_name,
    flatShippingPaise: Number(updated.flat_shipping_paise),
    freeShippingThresholdPaise: Number(updated.free_shipping_threshold_paise),
    codEnabled: Boolean(updated.cod_enabled),
    codFeePaise: Number(updated.cod_fee_paise),
    codMaxOrderPaise: Number(updated.cod_max_order_paise),
    reservationTtlMinutes: Number(updated.reservation_ttl_minutes),
    updatedAt: updated.updated_at,
  };
}

export async function getAdminReportsData(
  deps: AdminServiceDeps = {},
): Promise<AdminReportsData> {
  const supabase = deps.supabase ?? (await createClient());
  await requireAdmin(supabase);
  return fetchAdminReportsData(supabase);
}
