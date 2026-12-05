import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import {
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from '@/lib/errors';
import {
  cancelAdminOrder,
  getAdminDashboardOverview,
  getAdminOrderDetail,
  getAdminReportsData,
  listAdminCustomers,
  listAdminOrders,
  markCodPaymentCollected,
  updateAdminOrderStatus,
  updateAdminStoreSettings,
  upsertAdminCoupon,
} from '@/modules/admin/service';

const ADMIN_ID = '11111111-1111-4111-8111-111111111111';
const CUSTOMER_ID = '22222222-2222-4222-8222-222222222222';
const ORDER_ID = '33333333-3333-4333-8333-333333333333';
const COUPON_ID = '44444444-4444-4444-8444-444444444444';
const SETTINGS_ID = '55555555-5555-4555-8555-555555555555';

interface MockDbData {
  authUser?: { id: string; email: string } | null;
  role?: 'admin' | 'customer';
  orders?: Array<Record<string, unknown>>;
  singleOrder?: Record<string, unknown> | null;
  inventory?: Array<Record<string, unknown>>;
  orderItems?: Array<Record<string, unknown>>;
  profiles?: Array<Record<string, unknown>>;
  singleProfile?: Record<string, unknown> | null;
  couponsCount?: number;
  productsCount?: number;
  settings?: Record<string, unknown>;
  rpcHandler?: (
    fn: string,
    args: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
}

function createAdminMockSupabase(opts: MockDbData = {}) {
  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const auditInserts: Array<Record<string, unknown>> = [];
  const rangeCalls: Array<[number, number]> = [];
  const selectCalls: Array<{ table: string; columns: string }> = [];

  const client = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: opts.authUser ?? null },
        error: null,
      }),
    },
    rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      if (opts.rpcHandler) {
        return opts.rpcHandler(fn, args);
      }
      return { data: { order_id: ORDER_ID, status: 'shipped' }, error: null };
    }),
    from: vi.fn((table: string) => {
      let currentAction: 'select' | 'insert' | 'update' = 'select';
      let isHead = false;
      let eqFilter: Record<string, unknown> = {};

      const resolveList = () => {
        if (table === 'user_roles') {
          return {
            data: [{ role: opts.role ?? 'customer' }],
            error: null,
          };
        }
        if (table === 'orders') {
          const rows = opts.orders ?? [];
          return { data: rows, count: rows.length, error: null };
        }
        if (table === 'inventory') {
          return { data: opts.inventory ?? [], error: null };
        }
        if (table === 'order_items') {
          return { data: opts.orderItems ?? [], error: null };
        }
        if (table === 'profiles') {
          const rows = opts.profiles ?? [];
          return { data: rows, count: rows.length, error: null };
        }
        if (table === 'products' && isHead) {
          return { data: null, count: opts.productsCount ?? 0, error: null };
        }
        if (table === 'coupons' && isHead) {
          return { data: null, count: opts.couponsCount ?? 0, error: null };
        }
        return { data: [], count: 0, error: null };
      };

      const chain: Record<string, unknown> = {
        select: vi.fn((columns: string, selectOpts?: { head?: boolean }) => {
          selectCalls.push({ table, columns });
          isHead = Boolean(selectOpts?.head);
          return chain;
        }),
        eq: vi.fn((col: string, val: unknown) => {
          eqFilter = { ...eqFilter, [col]: val };
          if (table === 'user_roles') {
            return Promise.resolve({
              data: [{ role: opts.role ?? 'customer' }],
              error: null,
            });
          }
          if (table === 'coupons' && isHead) {
            return Promise.resolve({
              data: null,
              count: opts.couponsCount ?? 0,
              error: null,
            });
          }
          if (table === 'payments' && currentAction === 'update') {
            return chain;
          }
          return chain;
        }),
        in: vi.fn(() => Promise.resolve(resolveList())),
        or: vi.fn(() => chain),
        ilike: vi.fn(() => chain),
        order: vi.fn(() => chain),
        limit: vi.fn(() => Promise.resolve(resolveList())),
        range: vi.fn((from: number, to: number) => {
          rangeCalls.push([from, to]);
          return Promise.resolve(resolveList());
        }),
        maybeSingle: vi.fn(async () => {
          if (table === 'orders') {
            return { data: opts.singleOrder ?? null, error: null };
          }
          if (table === 'profiles') {
            return { data: opts.singleProfile ?? null, error: null };
          }
          return { data: null, error: null };
        }),
        single: vi.fn(async () => {
          if (table === 'coupons' && currentAction === 'insert') {
            return {
              data: { id: COUPON_ID, code: 'FESTIVE10' },
              error: null,
            };
          }
          if (table === 'store_settings') {
            return {
              data: opts.settings ?? {
                id: SETTINGS_ID,
                store_name: 'Thuljaiah Stores',
                flat_shipping_paise: 4900,
                free_shipping_threshold_paise: 49900,
                cod_enabled: true,
                cod_fee_paise: 0,
                cod_max_order_paise: 500000,
                reservation_ttl_minutes: 15,
                updated_at: '2026-11-25T10:00:00Z',
              },
              error: null,
            };
          }
          return { data: null, error: null };
        }),
        insert: vi.fn((values: Record<string, unknown>) => {
          currentAction = 'insert';
          if (table === 'audit_logs') {
            auditInserts.push(values);
            return Promise.resolve({ data: null, error: null });
          }
          if (table === 'order_status_history') {
            return Promise.resolve({ data: null, error: null });
          }
          return chain;
        }),
        update: vi.fn(() => {
          currentAction = 'update';
          return chain;
        }),
        then: (resolve: (value: unknown) => void) => resolve(resolveList()),
      };

      return chain;
    }),
  };

  return {
    client: client as unknown as SupabaseClient,
    rpcCalls,
    auditInserts,
    rangeCalls,
    selectCalls,
  };
}

describe('Admin server-side authorization enforcement', () => {
  it('blocks unauthenticated and customer callers on every admin operation', async () => {
    const anon = createAdminMockSupabase({ authUser: null });
    const customer = createAdminMockSupabase({
      authUser: { id: CUSTOMER_ID, email: 'customer@example.com' },
      role: 'customer',
    });

    await expect(
      getAdminDashboardOverview({ supabase: anon.client }),
    ).rejects.toThrow(UnauthorizedError);

    await expect(
      getAdminDashboardOverview({ supabase: customer.client }),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      listAdminOrders({ page: 1 }, { supabase: customer.client }),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      getAdminOrderDetail(ORDER_ID, { supabase: customer.client }),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      updateAdminOrderStatus(
        { orderId: ORDER_ID, toStatus: 'packed' },
        { supabase: customer.client, skipRevalidate: true },
      ),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      markCodPaymentCollected(
        { orderId: ORDER_ID },
        {
          supabase: customer.client,
          adminSupabase: anon.client,
          skipRevalidate: true,
        },
      ),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      cancelAdminOrder(
        { orderId: ORDER_ID, reason: 'No stock available' },
        { supabase: customer.client, skipRevalidate: true },
      ),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      listAdminCustomers({ page: 1 }, { supabase: customer.client }),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      upsertAdminCoupon(
        {
          code: 'HACK50',
          discountType: 'percentage',
          discountValue: 5000,
          minOrderPaise: 0,
          perUserLimit: 1,
          startsAt: '2026-11-25T00:00:00Z',
        },
        {
          supabase: customer.client,
          adminSupabase: anon.client,
          skipRevalidate: true,
        },
      ),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      updateAdminStoreSettings(
        {
          storeName: 'Hacked',
          flatShippingPaise: 0,
          freeShippingThresholdPaise: 0,
          codEnabled: true,
          codFeePaise: 0,
          codMaxOrderPaise: 100000,
          reservationTtlMinutes: 15,
        },
        {
          supabase: customer.client,
          adminSupabase: anon.client,
          skipRevalidate: true,
        },
      ),
    ).rejects.toThrow(ForbiddenError);

    await expect(
      getAdminReportsData({ supabase: customer.client }),
    ).rejects.toThrow(ForbiddenError);
  });
});

describe('Admin dashboard overview & reports calculations', () => {
  it('computes KPI totals, low-stock ordering, and 14-day revenue trend from database records', async () => {
    const todayIso = new Date().toISOString();
    const mock = createAdminMockSupabase({
      authUser: { id: ADMIN_ID, email: 'admin@thuljaiah.com' },
      role: 'admin',
      productsCount: 42,
      couponsCount: 3,
      orders: [
        {
          id: 'o1',
          order_number: 'TS-001',
          status: 'delivered',
          payment_method: 'razorpay',
          payment_status: 'paid',
          total_paise: 125000,
          shipping_address_snapshot: { recipient_name: 'Ramesh' },
          created_at: todayIso,
        },
        {
          id: 'o2',
          order_number: 'TS-002',
          status: 'confirmed',
          payment_method: 'cod',
          payment_status: 'cod_pending',
          total_paise: 55000,
          shipping_address_snapshot: { recipient_name: 'Lakshmi' },
          created_at: todayIso,
        },
        {
          id: 'o3',
          order_number: 'TS-003',
          status: 'cancelled',
          payment_method: 'razorpay',
          payment_status: 'refunded',
          total_paise: 99000,
          shipping_address_snapshot: { recipient_name: 'Suresh' },
          created_at: todayIso,
        },
      ],
      inventory: [
        {
          stock_qty: 3,
          reserved_qty: 1,
          available_qty: 2,
          low_stock_threshold: 5,
          variant: {
            id: 'v1',
            product_id: 'p1',
            sku: 'PUJA-01',
            title: '250g',
            is_active: true,
            product: { id: 'p1', name: 'Bhimseni Camphor', is_active: true },
          },
        },
        {
          stock_qty: 20,
          reserved_qty: 0,
          available_qty: 20,
          low_stock_threshold: 5,
          variant: {
            id: 'v2',
            product_id: 'p2',
            sku: 'KIR-01',
            title: '1kg',
            is_active: true,
            product: { id: 'p2', name: 'Toor Dal', is_active: true },
          },
        },
      ],
    });

    const overview = await getAdminDashboardOverview({ supabase: mock.client });

    expect(overview.totalOrders).toBe(3);
    expect(overview.totalRevenuePaise).toBe(180000); // 125000 + 55000, excluding cancelled 99000
    expect(overview.completedOrders).toBe(1);
    expect(overview.pendingOrders).toBe(1);
    expect(overview.cancelledOrExpiredOrders).toBe(1);
    expect(overview.lowStockCount).toBe(1);
    expect(overview.lowStockItems[0]?.sku).toBe('PUJA-01');
    expect(overview.catalogProductCount).toBe(42);
    expect(overview.activeCouponCount).toBe(3);
    expect(overview.dailyRevenueSeries).toHaveLength(14);
    expect(overview.dailyRevenueSeries.at(-1)?.revenuePaise).toBe(180000);
  });

  it('aggregates product performance and active inventory valuation in reports', async () => {
    const nowIso = new Date().toISOString();
    const mock = createAdminMockSupabase({
      authUser: { id: ADMIN_ID, email: 'admin@thuljaiah.com' },
      role: 'admin',
      orders: [
        {
          id: 'o1',
          status: 'delivered',
          payment_method: 'razorpay',
          payment_status: 'paid',
          total_paise: 80000,
          created_at: nowIso,
        },
        {
          id: 'o2',
          status: 'cancelled',
          payment_method: 'cod',
          payment_status: 'cod_pending',
          total_paise: 40000,
          created_at: nowIso,
        },
      ],
      orderItems: [
        {
          product_id: 'p1',
          product_name: 'Ashwagandha Churna',
          sku: 'AYU-100',
          quantity: 4,
          line_total_paise: 80000,
          order: { status: 'delivered' },
        },
        {
          product_id: 'p2',
          product_name: 'Cancelled Item',
          sku: 'CAN-01',
          quantity: 2,
          line_total_paise: 40000,
          order: { status: 'cancelled' },
        },
      ],
      inventory: [
        {
          stock_qty: 10,
          reserved_qty: 2,
          available_qty: 8,
          low_stock_threshold: 5,
          variant: { price_paise: 20000, is_active: true },
        },
        {
          stock_qty: 0,
          reserved_qty: 0,
          available_qty: 0,
          low_stock_threshold: 5,
          variant: { price_paise: 15000, is_active: true },
        },
      ],
    });

    const reports = await getAdminReportsData({ supabase: mock.client });

    expect(reports.topProducts).toHaveLength(1);
    expect(reports.topProducts[0]).toMatchObject({
      sku: 'AYU-100',
      unitsSold: 4,
      revenuePaise: 80000,
    });
    expect(reports.inventorySummary).toEqual({
      totalSkus: 2,
      totalStockUnits: 10,
      totalReservedUnits: 2,
      totalAvailableUnits: 8,
      lowStockSkus: 0,
      outOfStockSkus: 1,
      inventoryValuationPaise: 200000,
    });
    expect(reports.monthlySales).toHaveLength(6);
  });
});

describe('Admin orders, customers, coupons, and settings operations', () => {
  it('paginates orders and projects minimal privacy-safe customer fields', async () => {
    const mock = createAdminMockSupabase({
      authUser: { id: ADMIN_ID, email: 'admin@thuljaiah.com' },
      role: 'admin',
      orders: [
        {
          id: ORDER_ID,
          user_id: CUSTOMER_ID,
          order_number: 'TS-20261125-0009',
          status: 'confirmed',
          payment_method: 'razorpay',
          payment_status: 'paid',
          total_paise: 49900,
          shipping_address_snapshot: { recipient_name: 'Ananya Rao' },
          created_at: '2026-11-25T10:00:00Z',
          order_items: [{ quantity: 2 }, { quantity: 1 }],
        },
      ],
      profiles: [
        {
          id: CUSTOMER_ID,
          full_name: 'Ananya Rao',
          email: 'ananya@example.com',
          phone: '9876543210',
          created_at: '2026-11-01T10:00:00Z',
        },
      ],
    });

    const ordersPage = await listAdminOrders(
      { page: 2, pageSize: 20, status: 'confirmed' },
      { supabase: mock.client },
    );
    expect(mock.rangeCalls[0]).toEqual([20, 39]);
    expect(ordersPage.items[0]?.itemCount).toBe(3);

    const customersPage = await listAdminCustomers(
      { page: 1, pageSize: 20 },
      { supabase: mock.client },
    );
    expect(customersPage.items[0]).toMatchObject({
      fullName: 'Ananya Rao',
      orderCount: 1,
      totalSpentPaise: 49900,
    });
    const profileSelect = mock.selectCalls.find((s) => s.table === 'profiles');
    expect(profileSelect?.columns).toBe('id, full_name, email, phone, created_at');
  });

  it('validates order status transitions, COD settlement, and order cancellation', async () => {
    const mock = createAdminMockSupabase({
      authUser: { id: ADMIN_ID, email: 'admin@thuljaiah.com' },
      role: 'admin',
      singleOrder: {
        id: ORDER_ID,
        status: 'confirmed',
        payment_method: 'cod',
        payment_status: 'cod_pending',
      },
    });
    const adminMock = createAdminMockSupabase({
      singleOrder: {
        id: ORDER_ID,
        status: 'confirmed',
        payment_method: 'cod',
        payment_status: 'cod_pending',
      },
    });

    await expect(
      updateAdminOrderStatus(
        {
          orderId: ORDER_ID,
          toStatus: 'shipped',
          trackingUrl: 'javascript:alert(1)',
        },
        { supabase: mock.client, skipRevalidate: true },
      ),
    ).rejects.toThrow(ValidationError);

    const updated = await updateAdminOrderStatus(
      {
        orderId: ORDER_ID,
        toStatus: 'shipped',
        carrierName: 'Delhivery',
        trackingNumber: 'DLV123456',
      },
      { supabase: mock.client, skipRevalidate: true },
    );
    expect(updated.status).toBe('shipped');
    expect(mock.rpcCalls[0]?.fn).toBe('admin_update_order_status');

    await markCodPaymentCollected(
      { orderId: ORDER_ID, note: 'Collected at doorstep' },
      {
        supabase: mock.client,
        adminSupabase: adminMock.client,
        skipRevalidate: true,
      },
    );
    expect(adminMock.auditInserts[0]?.action).toBe('order.cod_collected');

    const razorpayOrderMock = createAdminMockSupabase({
      singleOrder: {
        id: ORDER_ID,
        status: 'confirmed',
        payment_method: 'razorpay',
        payment_status: 'paid',
      },
    });
    await expect(
      markCodPaymentCollected(
        { orderId: ORDER_ID },
        {
          supabase: mock.client,
          adminSupabase: razorpayOrderMock.client,
          skipRevalidate: true,
        },
      ),
    ).rejects.toThrow(ConflictError);

    await cancelAdminOrder(
      { orderId: ORDER_ID, reason: 'Out of stock in local warehouse' },
      { supabase: mock.client, skipRevalidate: true },
    );
    expect(mock.rpcCalls[1]?.fn).toBe('cancel_order');
  });

  it('validates and audit-logs coupon creation and store settings updates', async () => {
    const mock = createAdminMockSupabase({
      authUser: { id: ADMIN_ID, email: 'admin@thuljaiah.com' },
      role: 'admin',
    });
    const adminMock = createAdminMockSupabase();

    await expect(
      upsertAdminCoupon(
        {
          code: 'BAD150',
          discountType: 'percentage',
          discountValue: 15000,
          minOrderPaise: 0,
          perUserLimit: 1,
          startsAt: '2026-11-25T00:00:00Z',
        },
        {
          supabase: mock.client,
          adminSupabase: adminMock.client,
          skipRevalidate: true,
        },
      ),
    ).rejects.toThrow(ValidationError);

    const savedCoupon = await upsertAdminCoupon(
      {
        code: 'festive10',
        description: '10% Diwali Discount',
        discountType: 'percentage',
        discountValue: 1000,
        maxDiscountPaise: 15000,
        minOrderPaise: 49900,
        perUserLimit: 1,
        startsAt: '2026-11-25T00:00:00Z',
        isActive: true,
      },
      {
        supabase: mock.client,
        adminSupabase: adminMock.client,
        skipRevalidate: true,
      },
    );
    expect(savedCoupon.code).toBe('FESTIVE10');
    expect(adminMock.auditInserts[0]?.action).toBe('coupon.create');

    await expect(
      updateAdminStoreSettings(
        {
          storeName: 'Thuljaiah Stores',
          flatShippingPaise: 4900,
          freeShippingThresholdPaise: 49900,
          codEnabled: true,
          codFeePaise: 2500,
          codMaxOrderPaise: 300000,
          reservationTtlMinutes: 2, // invalid < 5
        },
        {
          supabase: mock.client,
          adminSupabase: adminMock.client,
          skipRevalidate: true,
        },
      ),
    ).rejects.toThrow(ValidationError);

    const savedSettings = await updateAdminStoreSettings(
      {
        storeName: 'Thuljaiah Stores',
        flatShippingPaise: 4900,
        freeShippingThresholdPaise: 49900,
        codEnabled: true,
        codFeePaise: 2500,
        codMaxOrderPaise: 300000,
        reservationTtlMinutes: 15,
      },
      {
        supabase: mock.client,
        adminSupabase: adminMock.client,
        skipRevalidate: true,
      },
    );
    expect(savedSettings.storeName).toBe('Thuljaiah Stores');
    expect(adminMock.auditInserts[1]?.action).toBe('settings.update');
  });
});
