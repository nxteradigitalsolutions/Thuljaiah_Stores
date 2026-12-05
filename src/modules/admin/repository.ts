import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  AdminCoupon,
  AdminCustomerSummary,
  AdminDashboardOverview,
  AdminLowStockItem,
  AdminOrderDetail,
  AdminOrderSummary,
  AdminPaginatedResult,
  AdminReportsData,
  AdminStoreSettings,
  DailySalesPoint,
  MonthlySalesPoint,
} from '@/modules/admin/types';

function sanitizeSearchTerm(raw?: string): string | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[%_,()]/g, '').trim();
  return cleaned.length > 0 ? cleaned : null;
}

function toIstDateKey(iso: string): string {
  const dt = new Date(iso);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt);
}

function toIstMonthKey(iso: string): string {
  return toIstDateKey(iso).slice(0, 7);
}

function buildRecentDayKeys(days: number): Array<{ date: string; label: string }> {
  const result: Array<{ date: string; label: string }> = [];
  const now = new Date();
  for (let i = days - 1; i >= 0; i -= 1) {
    const dt = new Date(now.getTime() - i * 86_400_000);
    const date = toIstDateKey(dt.toISOString());
    const label = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
    }).format(dt);
    result.push({ date, label });
  }
  return result;
}

function buildRecentMonthKeys(
  months: number,
): Array<{ month: string; label: string }> {
  const result: Array<{ month: string; label: string }> = [];
  const now = new Date();
  for (let i = months - 1; i >= 0; i -= 1) {
    const dt = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 15));
    const month = toIstMonthKey(dt.toISOString());
    const label = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      month: 'short',
      year: '2-digit',
    }).format(dt);
    result.push({ month, label });
  }
  return result;
}

const EXCLUDED_REVENUE_STATUSES = new Set(['cancelled', 'expired', 'refunded']);
const PENDING_ORDER_STATUSES = new Set([
  'pending_payment',
  'confirmed',
  'packed',
  'shipped',
]);

export async function fetchAdminDashboardOverview(
  supabase: SupabaseClient,
): Promise<AdminDashboardOverview> {
  const [
    ordersRes,
    recentOrdersRes,
    inventoryRes,
    productsCountRes,
    couponsCountRes,
  ] = await Promise.all([
    supabase
      .from('orders')
      .select('id, status, payment_status, total_paise, created_at'),
    supabase
      .from('orders')
      .select(
        'id, order_number, status, payment_method, payment_status, total_paise, shipping_address_snapshot, created_at',
      )
      .order('created_at', { ascending: false })
      .limit(8),
    supabase
      .from('inventory')
      .select(
        `
        stock_qty, reserved_qty, available_qty, low_stock_threshold,
        variant:product_variants (
          id, product_id, sku, title, is_active,
          product:products (id, name, is_active)
        )
      `,
      ),
    supabase.from('products').select('id', { count: 'exact', head: true }),
    supabase
      .from('coupons')
      .select('id', { count: 'exact', head: true })
      .eq('is_active', true),
  ]);

  const allOrders = ordersRes.data ?? [];
  let totalRevenuePaise = 0;
  let pendingOrders = 0;
  let completedOrders = 0;
  let cancelledOrExpiredOrders = 0;

  const dayKeys = buildRecentDayKeys(14);
  const dailyMap = new Map<string, DailySalesPoint>(
    dayKeys.map((d) => [
      d.date,
      { date: d.date, label: d.label, orderCount: 0, revenuePaise: 0 },
    ]),
  );

  for (const row of allOrders) {
    const status = String(row.status);
    const total = Number(row.total_paise ?? 0);

    if (!EXCLUDED_REVENUE_STATUSES.has(status)) {
      totalRevenuePaise += total;
    }

    if (status === 'delivered') {
      completedOrders += 1;
    } else if (PENDING_ORDER_STATUSES.has(status)) {
      pendingOrders += 1;
    } else {
      cancelledOrExpiredOrders += 1;
    }

    if (row.created_at) {
      const dateKey = toIstDateKey(String(row.created_at));
      const bucket = dailyMap.get(dateKey);
      if (bucket && !EXCLUDED_REVENUE_STATUSES.has(status)) {
        bucket.orderCount += 1;
        bucket.revenuePaise += total;
      }
    }
  }

  const lowStockItems: AdminLowStockItem[] = [];
  for (const inv of inventoryRes.data ?? []) {
    const variantObj = Array.isArray(inv.variant) ? inv.variant[0] : inv.variant;
    if (!variantObj || !variantObj.is_active) continue;
    const productObj = Array.isArray(variantObj.product)
      ? variantObj.product[0]
      : variantObj.product;
    if (productObj && productObj.is_active === false) continue;

    const available = Number(inv.available_qty ?? 0);
    const threshold = Number(inv.low_stock_threshold ?? 5);
    if (available <= threshold) {
      lowStockItems.push({
        variantId: variantObj.id,
        productId: variantObj.product_id,
        productName: productObj?.name ?? 'Product',
        variantTitle: variantObj.title,
        sku: variantObj.sku,
        stockQty: Number(inv.stock_qty ?? 0),
        reservedQty: Number(inv.reserved_qty ?? 0),
        availableQty: available,
        threshold,
      });
    }
  }

  lowStockItems.sort((a, b) => a.availableQty - b.availableQty);

  const recentOrders = (recentOrdersRes.data ?? []).map((row) => {
    const addr = (row.shipping_address_snapshot ?? {}) as Record<
      string,
      string | undefined
    >;
    return {
      id: row.id,
      orderNumber: row.order_number,
      customerLabel: addr.recipient_name ?? 'Customer',
      status: row.status,
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status,
      totalPaise: Number(row.total_paise ?? 0),
      createdAt: row.created_at,
    };
  });

  return {
    totalOrders: allOrders.length,
    totalRevenuePaise,
    pendingOrders,
    completedOrders,
    cancelledOrExpiredOrders,
    lowStockCount: lowStockItems.length,
    catalogProductCount: productsCountRes.count ?? 0,
    activeCouponCount: couponsCountRes.count ?? 0,
    lowStockItems: lowStockItems.slice(0, 6),
    recentOrders,
    dailyRevenueSeries: Array.from(dailyMap.values()),
  };
}

export async function fetchAdminOrders(
  supabase: SupabaseClient,
  params: {
    page: number;
    pageSize: number;
    status?: string;
    paymentStatus?: string;
    search?: string;
  },
): Promise<AdminPaginatedResult<AdminOrderSummary>> {
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = supabase
    .from('orders')
    .select(
      `
      id, order_number, status, payment_method, payment_status,
      total_paise, shipping_address_snapshot, created_at,
      order_items (quantity)
    `,
      { count: 'exact' },
    );

  if (params.status) {
    query = query.eq('status', params.status);
  }
  if (params.paymentStatus) {
    query = query.eq('payment_status', params.paymentStatus);
  }

  const cleanSearch = sanitizeSearchTerm(params.search);
  if (cleanSearch) {
    query = query.ilike('order_number', `%${cleanSearch}%`);
  }

  const { data, count, error } = await query
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    throw new Error(error.message);
  }

  const totalCount = count ?? 0;
  const items: AdminOrderSummary[] = (data ?? []).map((row) => {
    const addr = (row.shipping_address_snapshot ?? {}) as Record<
      string,
      string | undefined
    >;
    const rowItems = Array.isArray(row.order_items) ? row.order_items : [];
    const itemCount = rowItems.reduce(
      (sum, i) => sum + Number((i as { quantity?: number }).quantity ?? 0),
      0,
    );

    return {
      id: row.id,
      orderNumber: row.order_number,
      customerName: addr.recipient_name ?? 'Customer',
      status: row.status,
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status,
      totalPaise: Number(row.total_paise ?? 0),
      itemCount,
      createdAt: row.created_at,
    };
  });

  return {
    items,
    totalCount,
    page: params.page,
    pageSize: params.pageSize,
    totalPages: Math.max(1, Math.ceil(totalCount / params.pageSize)),
  };
}

export async function fetchAdminOrderDetail(
  supabase: SupabaseClient,
  orderId: string,
): Promise<AdminOrderDetail | null> {
  const { data: order, error } = await supabase
    .from('orders')
    .select(
      `
      id, order_number, user_id, status, payment_method, payment_status,
      subtotal_paise, discount_paise, shipping_paise, cod_fee_paise,
      tax_included_paise, total_paise, coupon_code, shipping_address_snapshot,
      customer_notes, tracking_carrier, tracking_number,
      reservation_expires_at, confirmed_at, shipped_at, delivered_at, cancelled_at, created_at,
      order_items (
        id, product_id, product_name, variant_title, sku, hsn_code,
        gst_rate_bps, image_url, quantity, unit_price_paise, line_total_paise
      ),
      payments (
        id, attempt_number, provider, status, amount_paise,
        razorpay_order_id, razorpay_payment_id, method_detail,
        failure_code, failure_reason, paid_at, created_at
      ),
      refunds (
        id, payment_id, amount_paise, status, razorpay_refund_id,
        reason, restock_items, processed_at, created_at
      ),
      shipments (
        id, carrier_name, tracking_number, tracking_url, status,
        dispatched_at, delivered_at
      ),
      order_status_history (
        id, from_status, to_status, note, created_at
      )
    `,
    )
    .eq('id', orderId)
    .maybeSingle();

  if (error || !order) {
    return null;
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, full_name, email, phone')
    .eq('id', order.user_id)
    .maybeSingle();

  const addr = (order.shipping_address_snapshot ?? {}) as Record<
    string,
    string | undefined
  >;

  const rawPayments = Array.isArray(order.payments) ? order.payments : [];
  const rawRefunds = Array.isArray(order.refunds) ? order.refunds : [];
  const rawShipments = Array.isArray(order.shipments) ? order.shipments : [];
  const rawTimeline = Array.isArray(order.order_status_history)
    ? order.order_status_history
    : [];
  const rawItems = Array.isArray(order.order_items) ? order.order_items : [];

  const firstShipment = rawShipments[0] as
    | {
        id: string;
        carrier_name: string | null;
        tracking_number: string | null;
        tracking_url: string | null;
        status: string;
        dispatched_at: string | null;
        delivered_at: string | null;
      }
    | undefined;

  return {
    id: order.id,
    orderNumber: order.order_number,
    status: order.status,
    paymentMethod: order.payment_method,
    paymentStatus: order.payment_status,
    subtotalPaise: Number(order.subtotal_paise),
    discountPaise: Number(order.discount_paise),
    shippingPaise: Number(order.shipping_paise),
    codFeePaise: Number(order.cod_fee_paise),
    taxIncludedPaise: Number(order.tax_included_paise),
    totalPaise: Number(order.total_paise),
    couponCode: order.coupon_code,
    customerNotes: order.customer_notes,
    trackingCarrier: order.tracking_carrier,
    trackingNumber: order.tracking_number,
    reservationExpiresAt: order.reservation_expires_at,
    confirmedAt: order.confirmed_at,
    shippedAt: order.shipped_at,
    deliveredAt: order.delivered_at,
    cancelledAt: order.cancelled_at,
    createdAt: order.created_at,
    customer: profile
      ? {
          id: profile.id,
          fullName: profile.full_name || 'Customer',
          email: profile.email,
          phone: profile.phone,
        }
      : null,
    shippingAddress: {
      recipientName: addr.recipient_name ?? 'Recipient',
      phone: addr.phone ?? '—',
      line1: addr.line1 ?? '—',
      line2: addr.line2,
      landmark: addr.landmark,
      city: addr.city ?? '',
      state: addr.state ?? '',
      postalCode: addr.postal_code ?? '',
    },
    items: rawItems.map((i) => ({
      id: i.id,
      productId: i.product_id,
      productName: i.product_name,
      variantTitle: i.variant_title,
      sku: i.sku,
      hsnCode: i.hsn_code,
      gstRateBps: Number(i.gst_rate_bps ?? 0),
      imageUrl: i.image_url,
      quantity: Number(i.quantity),
      unitPricePaise: Number(i.unit_price_paise),
      lineTotalPaise: Number(i.line_total_paise),
    })),
    payments: rawPayments
      .map((p) => ({
        id: p.id,
        attemptNumber: Number(p.attempt_number),
        provider: p.provider,
        status: p.status,
        amountPaise: Number(p.amount_paise),
        razorpayOrderId: p.razorpay_order_id,
        razorpayPaymentId: p.razorpay_payment_id,
        methodDetail: p.method_detail,
        failureCode: p.failure_code,
        failureReason: p.failure_reason,
        paidAt: p.paid_at,
        createdAt: p.created_at,
      }))
      .sort((a, b) => b.attemptNumber - a.attemptNumber),
    refunds: rawRefunds.map((r) => ({
      id: r.id,
      paymentId: r.payment_id,
      amountPaise: Number(r.amount_paise),
      status: r.status,
      razorpayRefundId: r.razorpay_refund_id,
      reason: r.reason,
      restockItems: Boolean(r.restock_items),
      processedAt: r.processed_at,
      createdAt: r.created_at,
    })),
    shipment: firstShipment
      ? {
          id: firstShipment.id,
          carrierName: firstShipment.carrier_name,
          trackingNumber: firstShipment.tracking_number,
          trackingUrl: firstShipment.tracking_url,
          status: firstShipment.status,
          dispatchedAt: firstShipment.dispatched_at,
          deliveredAt: firstShipment.delivered_at,
        }
      : null,
    timeline: rawTimeline
      .map((t) => ({
        id: t.id,
        fromStatus: t.from_status,
        toStatus: t.to_status,
        note: t.note,
        createdAt: t.created_at,
      }))
      .sort(
        (a, b) =>
          new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      ),
  };
}

export async function fetchAdminCustomers(
  supabase: SupabaseClient,
  params: { page: number; pageSize: number; search?: string },
): Promise<AdminPaginatedResult<AdminCustomerSummary>> {
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = supabase
    .from('profiles')
    .select('id, full_name, email, phone, created_at', { count: 'exact' });

  const cleanSearch = sanitizeSearchTerm(params.search);
  if (cleanSearch) {
    query = query.or(
      `full_name.ilike.%${cleanSearch}%,email.ilike.%${cleanSearch}%`,
    );
  }

  const { data: profiles, count, error } = await query
    .order('created_at', { ascending: false })
    .range(from, to);

  if (error) {
    throw new Error(error.message);
  }

  const profileIds = (profiles ?? []).map((p) => p.id);
  const statsByUser = new Map<
    string,
    { orderCount: number; totalSpentPaise: number; lastOrderAt: string | null }
  >();

  if (profileIds.length > 0) {
    const { data: orderAggs } = await supabase
      .from('orders')
      .select('user_id, status, total_paise, created_at')
      .in('user_id', profileIds);

    for (const o of orderAggs ?? []) {
      const current = statsByUser.get(o.user_id) ?? {
        orderCount: 0,
        totalSpentPaise: 0,
        lastOrderAt: null,
      };
      current.orderCount += 1;
      if (!EXCLUDED_REVENUE_STATUSES.has(String(o.status))) {
        current.totalSpentPaise += Number(o.total_paise ?? 0);
      }
      if (
        !current.lastOrderAt ||
        new Date(o.created_at).getTime() > new Date(current.lastOrderAt).getTime()
      ) {
        current.lastOrderAt = o.created_at;
      }
      statsByUser.set(o.user_id, current);
    }
  }

  const totalCount = count ?? 0;
  const items: AdminCustomerSummary[] = (profiles ?? []).map((p) => {
    const stats = statsByUser.get(p.id);
    return {
      id: p.id,
      fullName: p.full_name || 'Customer',
      email: p.email,
      phone: p.phone,
      orderCount: stats?.orderCount ?? 0,
      totalSpentPaise: stats?.totalSpentPaise ?? 0,
      lastOrderAt: stats?.lastOrderAt ?? null,
      createdAt: p.created_at,
    };
  });

  return {
    items,
    totalCount,
    page: params.page,
    pageSize: params.pageSize,
    totalPages: Math.max(1, Math.ceil(totalCount / params.pageSize)),
  };
}

export async function fetchAdminCoupons(
  supabase: SupabaseClient,
): Promise<AdminCoupon[]> {
  const { data, error } = await supabase
    .from('coupons')
    .select(
      'id, code, description, discount_type, discount_value, max_discount_paise, min_order_paise, usage_limit, usage_count, per_user_limit, starts_at, ends_at, is_active, created_at',
    )
    .order('created_at', { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((c) => ({
    id: c.id,
    code: c.code,
    description: c.description,
    discountType: c.discount_type as 'percentage' | 'flat_paise',
    discountValue: Number(c.discount_value),
    maxDiscountPaise: c.max_discount_paise ? Number(c.max_discount_paise) : null,
    minOrderPaise: Number(c.min_order_paise ?? 0),
    usageLimit: c.usage_limit ? Number(c.usage_limit) : null,
    usageCount: Number(c.usage_count ?? 0),
    perUserLimit: Number(c.per_user_limit ?? 1),
    startsAt: c.starts_at,
    endsAt: c.ends_at,
    isActive: Boolean(c.is_active),
    createdAt: c.created_at,
  }));
}

export async function fetchAdminStoreSettings(
  supabase: SupabaseClient,
): Promise<AdminStoreSettings> {
  const { data, error } = await supabase
    .from('store_settings')
    .select(
      'id, store_name, flat_shipping_paise, free_shipping_threshold_paise, cod_enabled, cod_fee_paise, cod_max_order_paise, reservation_ttl_minutes, updated_at',
    )
    .eq('singleton_key', 'default')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Store settings record missing.');
  }

  return {
    id: data.id,
    storeName: data.store_name,
    flatShippingPaise: Number(data.flat_shipping_paise),
    freeShippingThresholdPaise: Number(data.free_shipping_threshold_paise),
    codEnabled: Boolean(data.cod_enabled),
    codFeePaise: Number(data.cod_fee_paise),
    codMaxOrderPaise: Number(data.cod_max_order_paise),
    reservationTtlMinutes: Number(data.reservation_ttl_minutes),
    updatedAt: data.updated_at,
  };
}

export async function fetchAdminReportsData(
  supabase: SupabaseClient,
): Promise<AdminReportsData> {
  const [ordersRes, orderItemsRes, inventoryRes] = await Promise.all([
    supabase
      .from('orders')
      .select('id, status, payment_method, payment_status, total_paise, created_at'),
    supabase
      .from('order_items')
      .select(
        'product_id, product_name, sku, quantity, line_total_paise, order:orders!inner(status)',
      ),
    supabase
      .from('inventory')
      .select(
        'stock_qty, reserved_qty, available_qty, low_stock_threshold, variant:product_variants(price_paise, is_active)',
      ),
  ]);

  const dailyBuckets = new Map<string, DailySalesPoint>(
    buildRecentDayKeys(14).map((d) => [
      d.date,
      { date: d.date, label: d.label, orderCount: 0, revenuePaise: 0 },
    ]),
  );

  const monthlyBuckets = new Map<string, MonthlySalesPoint>(
    buildRecentMonthKeys(6).map((m) => [
      m.month,
      { month: m.month, label: m.label, orderCount: 0, revenuePaise: 0 },
    ]),
  );

  const statusMap = new Map<string, { status: string; count: number; valuePaise: number }>();
  const paymentMethodMap = new Map<
    string,
    { method: string; orderCount: number; revenuePaise: number }
  >();

  for (const order of ordersRes.data ?? []) {
    const status = String(order.status);
    const total = Number(order.total_paise ?? 0);
    const method = String(order.payment_method);

    const statusStat = statusMap.get(status) ?? {
      status,
      count: 0,
      valuePaise: 0,
    };
    statusStat.count += 1;
    statusStat.valuePaise += total;
    statusMap.set(status, statusStat);

    if (!EXCLUDED_REVENUE_STATUSES.has(status)) {
      const pm = paymentMethodMap.get(method) ?? {
        method,
        orderCount: 0,
        revenuePaise: 0,
      };
      pm.orderCount += 1;
      pm.revenuePaise += total;
      paymentMethodMap.set(method, pm);

      if (order.created_at) {
        const dayKey = toIstDateKey(String(order.created_at));
        const dBucket = dailyBuckets.get(dayKey);
        if (dBucket) {
          dBucket.orderCount += 1;
          dBucket.revenuePaise += total;
        }

        const monthKey = toIstMonthKey(String(order.created_at));
        const mBucket = monthlyBuckets.get(monthKey);
        if (mBucket) {
          mBucket.orderCount += 1;
          mBucket.revenuePaise += total;
        }
      }
    }
  }

  const productPerfMap = new Map<
    string,
    {
      productId: string | null;
      productName: string;
      sku: string;
      unitsSold: number;
      revenuePaise: number;
    }
  >();

  for (const item of orderItemsRes.data ?? []) {
    const orderObj = Array.isArray(item.order) ? item.order[0] : item.order;
    const orderStatus = String((orderObj as { status?: string } | null)?.status ?? '');
    if (EXCLUDED_REVENUE_STATUSES.has(orderStatus)) continue;

    const key = `${item.sku}:${item.product_name}`;
    const current = productPerfMap.get(key) ?? {
      productId: item.product_id,
      productName: item.product_name,
      sku: item.sku,
      unitsSold: 0,
      revenuePaise: 0,
    };
    current.unitsSold += Number(item.quantity ?? 0);
    current.revenuePaise += Number(item.line_total_paise ?? 0);
    productPerfMap.set(key, current);
  }

  const topProducts = Array.from(productPerfMap.values())
    .sort((a, b) => b.revenuePaise - a.revenuePaise)
    .slice(0, 10);

  let totalSkus = 0;
  let totalStockUnits = 0;
  let totalReservedUnits = 0;
  let totalAvailableUnits = 0;
  let lowStockSkus = 0;
  let outOfStockSkus = 0;
  let inventoryValuationPaise = 0;

  for (const inv of inventoryRes.data ?? []) {
    const variantObj = Array.isArray(inv.variant) ? inv.variant[0] : inv.variant;
    if (variantObj && variantObj.is_active === false) continue;

    totalSkus += 1;
    const stock = Number(inv.stock_qty ?? 0);
    const reserved = Number(inv.reserved_qty ?? 0);
    const available = Number(inv.available_qty ?? 0);
    const threshold = Number(inv.low_stock_threshold ?? 5);
    const price = Number((variantObj as { price_paise?: number } | null)?.price_paise ?? 0);

    totalStockUnits += stock;
    totalReservedUnits += reserved;
    totalAvailableUnits += available;
    inventoryValuationPaise += stock * price;

    if (available <= 0) {
      outOfStockSkus += 1;
    } else if (available <= threshold) {
      lowStockSkus += 1;
    }
  }

  return {
    dailySales: Array.from(dailyBuckets.values()),
    monthlySales: Array.from(monthlyBuckets.values()),
    orderStatsByStatus: Array.from(statusMap.values()).sort(
      (a, b) => b.count - a.count,
    ),
    paymentMethodBreakdown: Array.from(paymentMethodMap.values()),
    topProducts,
    inventorySummary: {
      totalSkus,
      totalStockUnits,
      totalReservedUnits,
      totalAvailableUnits,
      lowStockSkus,
      outOfStockSkus,
      inventoryValuationPaise,
    },
  };
}
