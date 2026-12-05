import fs from 'node:fs';
import path from 'node:path';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError, ConflictError, UnauthorizedError, ValidationError } from '@/lib/errors';
import {
  signGuestToken,
  verifySignedGuestToken,
} from '@/modules/cart/guest-cookie';
import { hydrateCartSummaryFromDb } from '@/modules/cart/repository';
import {
  addToCart,
  updateCartItemQuantity,
} from '@/modules/cart/service';
import {
  placeCheckoutOrder,
  type CheckoutServiceDeps,
} from '@/modules/checkout/service';

const { adminRpcMock, revalidateTagMock, revalidatePathMock } = vi.hoisted(() => ({
  adminRpcMock: vi.fn(),
  revalidateTagMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));

vi.mock('next/cache', () => ({
  revalidateTag: revalidateTagMock,
  revalidatePath: revalidatePathMock,
}));

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: vi.fn(() => ({
    rpc: adminRpcMock,
  })),
}));

import { POST as releaseCronPost } from '@/app/api/cron/release-reservations/route';

const ADDR_UUID = '11111111-1111-4111-8111-111111111101';
const VAR_UUID = '33333333-3333-4333-8333-333333333301';
const PROD_UUID = '22222222-2222-4222-8222-222222222201';
const CART_UUID = '55555555-5555-4555-8555-555555555501';

function createCartMockClient(opts: {
  availableQty: number;
  dbPricePaise: number;
  dbMrpPaise?: number;
  existingCartQty?: number;
  variantActive?: boolean;
  productActive?: boolean;
}) {
  let cartItemsState =
    opts.existingCartQty && opts.existingCartQty > 0
      ? [{ id: 'ci-1', variant_id: VAR_UUID, quantity: opts.existingCartQty }]
      : [];

  function from(table: string) {
    let op: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
    let payload: Record<string, unknown> = {};

    const chain = {
      select: () => chain,
      insert: (data: Record<string, unknown>) => {
        op = 'insert';
        payload = data;
        return chain;
      },
      update: (data: Record<string, unknown>) => {
        op = 'update';
        payload = data;
        if (table === 'cart_items' && typeof data.quantity === 'number') {
          cartItemsState = cartItemsState.map((i) => ({
            ...i,
            quantity: data.quantity as number,
          }));
        }
        return chain;
      },
      upsert: (data: Record<string, unknown>) => {
        op = 'upsert';
        payload = data;
        if (table === 'cart_items') {
          const idx = cartItemsState.findIndex(
            (i) => i.variant_id === data.variant_id,
          );
          if (idx >= 0) {
            cartItemsState[idx] = {
              id: 'ci-1',
              variant_id: String(data.variant_id),
              quantity: Number(data.quantity),
            };
          } else {
            cartItemsState.push({
              id: 'ci-1',
              variant_id: String(data.variant_id),
              quantity: Number(data.quantity),
            });
          }
        }
        return chain;
      },
      delete: () => {
        op = 'delete';
        if (table === 'cart_items') {
          cartItemsState = [];
        }
        return chain;
      },
      eq: () => chain,
      order: () => chain,
      maybeSingle: async () => {
        if (table === 'carts') {
          return { data: { id: CART_UUID, coupon_code: null }, error: null };
        }
        if (table === 'product_variants') {
          return {
            data: {
              id: VAR_UUID,
              price_paise: opts.dbPricePaise,
              is_active: opts.variantActive ?? true,
              product: { is_active: opts.productActive ?? true },
              inventory: { available_qty: opts.availableQty },
            },
            error: null,
          };
        }
        if (table === 'cart_items') {
          return { data: cartItemsState[0] ?? null, error: null };
        }
        if (table === 'store_settings') {
          return {
            data: {
              flat_shipping_paise: 4900,
              free_shipping_threshold_paise: 49900,
            },
            error: null,
          };
        }
        return { data: null, error: null };
      },
      single: async () => ({
        data: { id: CART_UUID, coupon_code: null, ...payload },
        error: null,
      }),
      then: (resolve: (val: { data: unknown; error: null }) => void) => {
        if (table === 'cart_items' && op === 'select') {
          const rows = cartItemsState.map((ci) => ({
            id: ci.id,
            variant_id: ci.variant_id,
            quantity: ci.quantity,
            variant: {
              id: VAR_UUID,
              sku: 'PUJA-CAM-100G',
              title: '100g Jar',
              mrp_paise: opts.dbMrpPaise ?? opts.dbPricePaise + 2000,
              price_paise: opts.dbPricePaise,
              is_active: opts.variantActive ?? true,
              product: {
                id: PROD_UUID,
                slug: 'pure-bhimseni-camphor',
                name: 'Pure Bhimseni Camphor',
                is_active: opts.productActive ?? true,
                product_images: [
                  {
                    url: '/images/products/bhimseni-camphor.svg',
                    is_primary: true,
                    sort_order: 0,
                  },
                ],
              },
              inventory: { available_qty: opts.availableQty },
            },
          }));
          return resolve({ data: rows, error: null });
        }
        return resolve({ data: [], error: null });
      },
    };

    return chain;
  }

  return {
    from,
  } as unknown as Parameters<typeof hydrateCartSummaryFromDb>[0];
}

describe('Cart & Transactional Checkout Security Suite', () => {
  beforeEach(() => {
    adminRpcMock.mockReset();
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key';
    process.env.CRON_SECRET = 'cron-secret-123456';
  });

  describe('1. Invalid quantities & stock limits', () => {
    it('rejects zero, negative, non-integer, and >99 quantities on add/update', async () => {
      const supabase = createCartMockClient({
        availableQty: 10,
        dbPricePaise: 16500,
      });

      for (const badQty of [0, -1, 1.5, 100]) {
        await expect(
          addToCart(
            { variantId: VAR_UUID, quantity: badQty },
            { supabase, userId: 'cust-1' },
          ),
        ).rejects.toBeInstanceOf(ValidationError);
      }

      await expect(
        updateCartItemQuantity(
          { variantId: VAR_UUID, quantity: 100 },
          { supabase, userId: 'cust-1' },
        ),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it('prevents adding or updating quantities beyond live available inventory', async () => {
      const supabase = createCartMockClient({
        availableQty: 3,
        dbPricePaise: 16500,
        existingCartQty: 2,
      });

      await expect(
        addToCart(
          { variantId: VAR_UUID, quantity: 2 },
          { supabase, userId: 'cust-1' },
        ),
      ).rejects.toBeInstanceOf(ConflictError);

      await expect(
        updateCartItemQuantity(
          { variantId: VAR_UUID, quantity: 4 },
          { supabase, userId: 'cust-1' },
        ),
      ).rejects.toBeInstanceOf(ConflictError);

      // Removing when quantity = 0 works cleanly
      const emptied = await updateCartItemQuantity(
        { variantId: VAR_UUID, quantity: 0 },
        { supabase, userId: 'cust-1' },
      );
      expect(emptied.items).toHaveLength(0);
    });
  });

  describe('2. Stale prices & client tampering rejection', () => {
    it('rejects client-submitted prices or totals on cart and checkout payloads', async () => {
      const supabase = createCartMockClient({
        availableQty: 10,
        dbPricePaise: 16500,
      });

      await expect(
        addToCart(
          { variantId: VAR_UUID, quantity: 1, unitPricePaise: 100 },
          { supabase, userId: 'cust-1' },
        ),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        placeCheckoutOrder({
          addressId: ADDR_UUID,
          paymentMethod: 'cod',
          idempotencyKey: 'idem-key-1234',
          totalPaise: 100,
        }),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it('re-hydrates cart totals using current DB prices rather than stale values', async () => {
      // Simulate price increased in DB from 16500 to 19500 while item sat in cart
      const supabase = createCartMockClient({
        availableQty: 10,
        dbPricePaise: 19500,
        dbMrpPaise: 22000,
        existingCartQty: 2,
      });

      const summary = await hydrateCartSummaryFromDb(
        supabase,
        null,
        { id: CART_UUID, coupon_code: null },
        'user',
        'cust-1',
      );

      expect(summary.items[0]?.unitPricePaise).toBe(19500);
      expect(summary.subtotalPaise).toBe(39000);
      expect(summary.shippingPaise).toBe(4900); // under 49900 threshold
    });
  });

  describe('3. Concurrent inventory purchases & overselling prevention', () => {
    it('allows only one parallel checkout to acquire the last available unit', async () => {
      // Simulate PostgreSQL FOR UPDATE row lock + idempotency + stock counter
      let remainingAvailable = 1;
      let orderSeq = 0;
      const seenKeys = new Map<string, Record<string, unknown>>();
      const cancelledOrders: string[] = [];

      function makeUserClient(userId: string) {
        return {
          auth: {
            getUser: async () => ({
              data: { user: { id: userId, email: `${userId}@example.in` } },
              error: null,
            }),
          },
          from: () => ({
            select: () => ({
              eq: () => ({
                then: (resolve: (v: { data: unknown; error: null }) => void) =>
                  resolve({ data: [{ role: 'customer' }], error: null }),
              }),
            }),
          }),
          rpc: async (fn: string, args: Record<string, unknown>) => {
            if (fn === 'create_checkout_order') {
              const key = `${userId}:${String(args.p_idempotency_key)}`;
              if (seenKeys.has(key)) {
                return {
                  data: { ...seenKeys.get(key)!, idempotent_replay: true },
                  error: null,
                };
              }
              if (remainingAvailable < 1) {
                return {
                  data: null,
                  error: {
                    message: `INSUFFICIENT_STOCK:PUJA-CAM-100G:${remainingAvailable}`,
                  },
                };
              }
              remainingAvailable -= 1;
              orderSeq += 1;
              const created = {
                idempotent_replay: false,
                order_id: `ord-${orderSeq}`,
                order_number: `TS-20261125-000${orderSeq}`,
                status: 'confirmed',
                payment_method: 'cod',
                payment_status: 'cod_pending',
                total_paise: 21400,
                reservation_expires_at: null,
              };
              seenKeys.set(key, created);
              return { data: created, error: null };
            }
            if (fn === 'cancel_order') {
              cancelledOrders.push(String(args.p_order_id));
              return { data: { status: 'cancelled' }, error: null };
            }
            return { data: null, error: null };
          },
        } as unknown as CheckoutServiceDeps['supabase'];
      }

      const [attempt1, attempt2] = await Promise.allSettled([
        placeCheckoutOrder(
          {
            addressId: ADDR_UUID,
            paymentMethod: 'cod',
            idempotencyKey: 'race-user-1',
          },
          { supabase: makeUserClient('user-1'), skipRevalidate: true },
        ),
        placeCheckoutOrder(
          {
            addressId: ADDR_UUID,
            paymentMethod: 'cod',
            idempotencyKey: 'race-user-2',
          },
          { supabase: makeUserClient('user-2'), skipRevalidate: true },
        ),
      ]);

      const fulfilled = [attempt1, attempt2].filter(
        (r) => r.status === 'fulfilled',
      );
      const rejected = [attempt1, attempt2].filter(
        (r) => r.status === 'rejected',
      );

      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect((rejected[0] as PromiseRejectedResult).reason).toBeInstanceOf(
        ConflictError,
      );
      expect(remainingAvailable).toBe(0);
    });
  });

  describe('4. Repeated checkout submissions (idempotency) & failed gateway rollback', () => {
    it('replays the original order on duplicate idempotencyKey without creating a second Razorpay order', async () => {
      const seen = new Map<string, Record<string, unknown>>();
      const rzpCreator = vi.fn(async () => ({
        order: {
          id: 'order_rzp_123',
          amount: 54900,
          currency: 'INR' as const,
          receipt: 'TS-20261125-0009',
          status: 'created',
        },
        keyId: 'rzp_test_key',
      }));
      process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID = 'rzp_test_key';

      const userClient = {
        auth: {
          getUser: async () => ({
            data: { user: { id: 'cust-1', email: 'c@example.in' } },
            error: null,
          }),
        },
        from: () => ({
          select: () => ({
            eq: () => ({
              then: (resolve: (v: { data: unknown; error: null }) => void) =>
                resolve({ data: [{ role: 'customer' }], error: null }),
            }),
          }),
        }),
        rpc: async (_fn: string, args: Record<string, unknown>) => {
          const key = String(args.p_idempotency_key);
          if (seen.has(key)) {
            return {
              data: { ...seen.get(key)!, idempotent_replay: true },
              error: null,
            };
          }
          const created = {
            idempotent_replay: false,
            order_id: 'ord-rzp-1',
            order_number: 'TS-20261125-0009',
            status: 'pending_payment',
            payment_method: 'razorpay',
            payment_status: 'pending',
            total_paise: 54900,
            reservation_expires_at: '2026-11-25T14:20:00Z',
          };
          seen.set(key, created);
          return { data: created, error: null };
        },
      } as unknown as CheckoutServiceDeps['supabase'];

      const adminMock = {
        from: () => ({
          update: () => ({
            eq: () => ({
              eq: async () => ({ error: null }),
            }),
          }),
          select: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: { razorpay_order_id: 'order_rzp_123' },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
      } as unknown as CheckoutServiceDeps['adminSupabase'];

      const first = await placeCheckoutOrder(
        {
          addressId: ADDR_UUID,
          paymentMethod: 'razorpay',
          idempotencyKey: 'double-click-key-1',
        },
        {
          supabase: userClient,
          adminSupabase: adminMock,
          createRazorpayOrderFn: rzpCreator,
          skipRevalidate: true,
        },
      );

      const second = await placeCheckoutOrder(
        {
          addressId: ADDR_UUID,
          paymentMethod: 'razorpay',
          idempotencyKey: 'double-click-key-1',
        },
        {
          supabase: userClient,
          adminSupabase: adminMock,
          createRazorpayOrderFn: rzpCreator,
          skipRevalidate: true,
        },
      );

      expect(first.idempotentReplay).toBe(false);
      expect(second.idempotentReplay).toBe(true);
      expect(second.orderId).toBe(first.orderId);
      expect(second.razorpay?.orderId).toBe('order_rzp_123');
      expect(rzpCreator).toHaveBeenCalledTimes(1);
    });

    it('immediately cancels reservation when Razorpay gateway fails or is unconfigured', async () => {
      const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
      const userClient = {
        auth: {
          getUser: async () => ({
            data: { user: { id: 'cust-1', email: 'c@example.in' } },
            error: null,
          }),
        },
        from: () => ({
          select: () => ({
            eq: () => ({
              then: (resolve: (v: { data: unknown; error: null }) => void) =>
                resolve({ data: [{ role: 'customer' }], error: null }),
            }),
          }),
        }),
        rpc: async (fn: string, args: Record<string, unknown>) => {
          rpcCalls.push({ fn, args });
          if (fn === 'create_checkout_order') {
            return {
              data: {
                idempotent_replay: false,
                order_id: 'ord-fail-1',
                order_number: 'TS-20261125-0010',
                status: 'pending_payment',
                payment_method: 'razorpay',
                payment_status: 'pending',
                total_paise: 54900,
                reservation_expires_at: '2026-11-25T14:20:00Z',
              },
              error: null,
            };
          }
          return { data: { status: 'cancelled' }, error: null };
        },
      } as unknown as CheckoutServiceDeps['supabase'];

      const adminMock = {} as unknown as CheckoutServiceDeps['adminSupabase'];

      await expect(
        placeCheckoutOrder(
          {
            addressId: ADDR_UUID,
            paymentMethod: 'razorpay',
            idempotencyKey: 'gateway-fail-key',
          },
          {
            supabase: userClient,
            adminSupabase: adminMock,
            createRazorpayOrderFn: async () => {
              throw new AppError(
                'PAYMENT_GATEWAY_NOT_CONFIGURED',
                'Razorpay keys missing',
                503,
              );
            },
            skipRevalidate: true,
          },
        ),
      ).rejects.toMatchObject({ code: 'PAYMENT_GATEWAY_NOT_CONFIGURED' });

      expect(rpcCalls.map((c) => c.fn)).toEqual([
        'create_checkout_order',
        'cancel_order',
      ]);
      expect(rpcCalls[1]?.args).toEqual({
        p_order_id: 'ord-fail-1',
        p_reason: 'Razorpay order initialization failed',
      });
    });

    it('rejects replaying a cancelled or expired order when an idempotencyKey is reused', async () => {
      const userClient = {
        auth: {
          getUser: async () => ({
            data: { user: { id: 'cust-1', email: 'c@example.in' } },
            error: null,
          }),
        },
        from: () => ({
          select: () => ({
            eq: () => ({
              then: (resolve: (v: { data: unknown; error: null }) => void) =>
                resolve({ data: [{ role: 'customer' }], error: null }),
            }),
          }),
        }),
        rpc: async () => ({
          data: {
            idempotent_replay: true,
            order_id: 'ord-cancelled-1',
            order_number: 'TS-20261125-0011',
            status: 'cancelled',
            payment_method: 'razorpay',
            payment_status: 'failed',
            total_paise: 54900,
            reservation_expires_at: null,
          },
          error: null,
        }),
      } as unknown as CheckoutServiceDeps['supabase'];

      await expect(
        placeCheckoutOrder(
          {
            addressId: ADDR_UUID,
            paymentMethod: 'cod',
            idempotencyKey: 'reused-cancelled-key',
          },
          { supabase: userClient, skipRevalidate: true },
        ),
      ).rejects.toBeInstanceOf(ValidationError);
    });

    it('requires authentication on checkout', async () => {
      const anonClient = {
        auth: {
          getUser: async () => ({ data: { user: null }, error: null }),
        },
      } as unknown as CheckoutServiceDeps['supabase'];

      await expect(
        placeCheckoutOrder(
          {
            addressId: ADDR_UUID,
            paymentMethod: 'cod',
            idempotencyKey: 'anon-attempt-1',
          },
          { supabase: anonClient, skipRevalidate: true },
        ),
      ).rejects.toBeInstanceOf(UnauthorizedError);
    });
  });

  describe('5. Guest cookie integrity, reservation expiry cron & SQL lock verification', () => {
    it('verifies signed guest cart tokens and rejects forged tokens', () => {
      const secret = 'super-secret-guest-cart-signing-key';
      const signed = signGuestToken('guest-uuid-1', secret);
      expect(verifySignedGuestToken(signed, secret)).toBe('guest-uuid-1');
      expect(verifySignedGuestToken('guest-uuid-1.forgedsig', secret)).toBeNull();
    });

    it('protects /api/cron/release-reservations with CRON_SECRET and releases expired holds', async () => {
      const unauthReq = new NextRequest(
        'http://localhost:3000/api/cron/release-reservations',
        { method: 'POST' },
      );
      const unauthRes = await releaseCronPost(unauthReq);
      expect(unauthRes.status).toBe(401);

      adminRpcMock.mockResolvedValue({ data: 3, error: null });
      const authReq = new NextRequest(
        'http://localhost:3000/api/cron/release-reservations',
        {
          method: 'POST',
          headers: { authorization: 'Bearer cron-secret-123456' },
        },
      );
      const authRes = await releaseCronPost(authReq);
      expect(authRes.status).toBe(200);
      expect(await authRes.json()).toEqual({ releasedCount: 3 });
      expect(adminRpcMock).toHaveBeenCalledWith('release_expired_reservations');
    });

    it('verifies PostgreSQL checkout RPC uses FOR UPDATE locks and server-authoritative pricing', () => {
      const rpcSql = fs.readFileSync(
        path.resolve(
          __dirname,
          '../../supabase/migrations/20261125000006_transactional_functions.sql',
        ),
        'utf8',
      );
      expect(rpcSql).toContain('ORDER BY ci.variant_id ASC');
      expect(rpcSql).toContain('FOR UPDATE OF inv');
      expect(rpcSql).toContain('FOR UPDATE SKIP LOCKED');
      expect(rpcSql).toContain("RAISE EXCEPTION 'INSUFFICIENT_STOCK:");
    });
  });
});
