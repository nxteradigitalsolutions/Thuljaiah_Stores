import type { SupabaseClient } from '@supabase/supabase-js';
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ConflictError,
  ForbiddenError,
  UnauthorizedError,
  ValidationError,
} from '@/lib/errors';
import {
  computeRazorpayPaymentSignature,
  computeRazorpayWebhookSignature,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '@/modules/payments/crypto';
import {
  createRetryPaymentAttempt,
  initiateAdminRefund,
  processRazorpayWebhook,
  verifyAndConfirmRazorpayPayment,
} from '@/modules/payments/service';

const hoistedMocks = vi.hoisted(() => ({
  adminSupabase: null as SupabaseClient | null,
}));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
}));

vi.mock('@/lib/cache', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/cache')>();
  return {
    ...actual,
    revalidateCatalogTags: vi.fn(),
  };
});

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: () => {
    if (!hoistedMocks.adminSupabase) {
      throw new Error('Test forgot to configure hoistedMocks.adminSupabase');
    }
    return hoistedMocks.adminSupabase;
  },
}));

const ORDER_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_USER_ID = '33333333-3333-4333-8333-333333333333';
const ADMIN_ID = '44444444-4444-4444-8444-444444444444';
const PAYMENT_ROW_ID = '55555555-5555-4555-8555-555555555555';
const REFUND_ROW_ID = '66666666-6666-4666-8666-666666666666';

const KEY_SECRET = 'rzp_test_secret_1234567890';
const WEBHOOK_SECRET = 'whsec_test_secret_1234567890';

interface MockSupabaseOptions {
  authUser?: { id: string; email?: string } | null;
  profileRole?: 'customer' | 'admin';
  orders?: Record<string, unknown> | null;
  payments?: Record<string, unknown> | null;
  refundsList?: Array<Record<string, unknown>>;
  webhookInsertResult?: {
    data: { id: string } | null;
    error: { code?: string; message: string } | null;
  };
  updatedRefundOrderId?: string | null;
}

function createMockSupabase(opts: MockSupabaseOptions = {}) {
  const rpcCalls: Array<{ fn: string; args: Record<string, unknown> }> = [];
  const updateCalls: Array<{ table: string; values: Record<string, unknown> }> =
    [];
  const insertCalls: Array<{ table: string; values: Record<string, unknown> }> =
    [];

  const client = {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: {
          user: opts.authUser
            ? {
                email: 'buyer@example.com',
                ...opts.authUser,
              }
            : null,
        },
        error: null,
      }),
    },
    rpc: vi.fn(async (fn: string, args: Record<string, unknown>) => {
      rpcCalls.push({ fn, args });
      if (fn === 'confirm_razorpay_payment') {
        return {
          data: {
            already_paid: false,
            needs_refund: false,
            order_id: args.p_order_id,
            status: 'confirmed',
          },
          error: null,
        };
      }
      if (fn === 'create_payment_retry_attempt') {
        return {
          data: {
            payment_id: PAYMENT_ROW_ID,
            attempt_number: 2,
            razorpay_order_id: args.p_razorpay_order_id,
          },
          error: null,
        };
      }
      return { data: { ok: true }, error: null };
    }),
    from: vi.fn((table: string) => {
      const builder = {
        select: vi.fn(() => builder),
        eq: vi.fn(() => {
          if (table === 'user_roles') {
            return Promise.resolve({
              data: [{ role: opts.profileRole ?? 'customer' }],
              error: null,
            });
          }
          return builder;
        }),
        in: vi.fn(() => {
          if (table === 'refunds') {
            return Promise.resolve({
              data: opts.refundsList ?? [],
              error: null,
            });
          }
          return builder;
        }),
        insert: vi.fn((values: Record<string, unknown>) => {
          insertCalls.push({ table, values });
          if (table === 'audit_logs') {
            return Promise.resolve({ data: null, error: null });
          }
          return {
            select: vi.fn(() => ({
              maybeSingle: vi.fn().mockResolvedValue(
                opts.webhookInsertResult ?? {
                  data: { id: 'evt-row-1' },
                  error: null,
                },
              ),
              single: vi.fn().mockResolvedValue({
                data: {
                  id: REFUND_ROW_ID,
                  razorpay_refund_id: values.razorpay_refund_id ?? 'rfnd_test_1',
                  amount_paise: values.amount_paise ?? 0,
                  status: values.status ?? 'pending',
                },
                error: null,
              }),
            })),
          };
        }),
        update: vi.fn((values: Record<string, unknown>) => {
          updateCalls.push({ table, values });
          const updateChain = {
            eq: vi.fn(() => {
              if (table === 'refunds') {
                return {
                  select: vi.fn(() => ({
                    maybeSingle: vi.fn().mockResolvedValue({
                      data: opts.updatedRefundOrderId
                        ? { order_id: opts.updatedRefundOrderId }
                        : null,
                      error: null,
                    }),
                  })),
                };
              }
              return Promise.resolve({ data: null, error: null });
            }),
          };
          return updateChain;
        }),
        maybeSingle: vi.fn(async () => {
          if (table === 'orders') {
            return { data: opts.orders ?? null, error: null };
          }
          if (table === 'payments') {
            return { data: opts.payments ?? null, error: null };
          }
          if (table === 'profiles') {
            return {
              data: { role: opts.profileRole ?? 'customer', is_active: true },
              error: null,
            };
          }
          return { data: null, error: null };
        }),
        single: vi.fn(async () => {
          if (table === 'orders') {
            return { data: opts.orders ?? null, error: null };
          }
          if (table === 'profiles') {
            return {
              data: { role: opts.profileRole ?? 'customer', is_active: true },
              error: null,
            };
          }
          return { data: null, error: null };
        }),
      };
      return builder;
    }),
  };

  return {
    client: client as unknown as SupabaseClient,
    rpcCalls,
    updateCalls,
    insertCalls,
  };
}

describe('Razorpay crypto & signature verification', () => {
  it('accepts valid payment and webhook HMAC signatures and rejects tampering', () => {
    const sig = computeRazorpayPaymentSignature(
      'order_Rzp123',
      'pay_Rzp456',
      KEY_SECRET,
    );
    expect(
      verifyRazorpayPaymentSignature({
        razorpayOrderId: 'order_Rzp123',
        razorpayPaymentId: 'pay_Rzp456',
        razorpaySignature: sig,
        keySecret: KEY_SECRET,
      }),
    ).toBe(true);

    expect(
      verifyRazorpayPaymentSignature({
        razorpayOrderId: 'order_Rzp123',
        razorpayPaymentId: 'pay_Tampered',
        razorpaySignature: sig,
        keySecret: KEY_SECRET,
      }),
    ).toBe(false);

    const rawBody = JSON.stringify({ event: 'payment.captured', amount: 45000 });
    const whSig = computeRazorpayWebhookSignature(rawBody, WEBHOOK_SECRET);
    expect(verifyRazorpayWebhookSignature(rawBody, whSig, WEBHOOK_SECRET)).toBe(
      true,
    );
    expect(
      verifyRazorpayWebhookSignature(
        rawBody.replace('45000', '100'),
        whSig,
        WEBHOOK_SECRET,
      ),
    ).toBe(false);
    expect(verifyRazorpayWebhookSignature(rawBody, null, WEBHOOK_SECRET)).toBe(
      false,
    );
  });
});

describe('Server-side Razorpay payment verification', () => {
  it('confirms a captured payment matching signature, order total, and currency', async () => {
    const supabaseMock = createMockSupabase({
      authUser: { id: USER_ID, email: 'buyer@example.com' },
      orders: {
        id: ORDER_ID,
        user_id: USER_ID,
        total_paise: 59900,
        currency: 'INR',
        payment_status: 'pending',
      },
    });
    const adminMock = createMockSupabase();

    const rzpOrderId = 'order_Test001';
    const rzpPaymentId = 'pay_Test001';
    const validSignature = computeRazorpayPaymentSignature(
      rzpOrderId,
      rzpPaymentId,
      KEY_SECRET,
    );

    const result = await verifyAndConfirmRazorpayPayment(
      {
        orderId: ORDER_ID,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpPaymentId,
        razorpaySignature: validSignature,
      },
      {
        supabase: supabaseMock.client,
        adminSupabase: adminMock.client,
        keySecret: KEY_SECRET,
        skipRevalidate: true,
        fetchRazorpayPaymentFn: vi.fn().mockResolvedValue({
          id: rzpPaymentId,
          entity: 'payment',
          amount: 59900,
          currency: 'INR',
          status: 'captured',
          order_id: rzpOrderId,
          method: 'upi',
        }),
      },
    );

    expect(result).toEqual({
      orderId: ORDER_ID,
      status: 'confirmed',
      alreadyPaid: false,
      needsRefund: false,
    });
    expect(adminMock.rpcCalls).toHaveLength(1);
    expect(adminMock.rpcCalls[0]?.fn).toBe('confirm_razorpay_payment');
    expect(adminMock.rpcCalls[0]?.args.p_razorpay_payment_id).toBe(rzpPaymentId);
  });

  it('rejects tampered signature before calling Razorpay API or RPC', async () => {
    const supabaseMock = createMockSupabase({
      authUser: { id: USER_ID },
      orders: {
        id: ORDER_ID,
        user_id: USER_ID,
        total_paise: 59900,
        currency: 'INR',
        payment_status: 'pending',
      },
    });
    const adminMock = createMockSupabase();
    const fetchSpy = vi.fn();

    await expect(
      verifyAndConfirmRazorpayPayment(
        {
          orderId: ORDER_ID,
          razorpayOrderId: 'order_Test001',
          razorpayPaymentId: 'pay_Test001',
          razorpaySignature: '0'.repeat(64),
        },
        {
          supabase: supabaseMock.client,
          adminSupabase: adminMock.client,
          keySecret: KEY_SECRET,
          skipRevalidate: true,
          fetchRazorpayPaymentFn: fetchSpy,
        },
      ),
    ).rejects.toThrow(UnauthorizedError);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(adminMock.rpcCalls).toHaveLength(0);
  });

  it('rejects captured amount mismatch and uncaptured gateway payments', async () => {
    const supabaseMock = createMockSupabase({
      authUser: { id: USER_ID },
      orders: {
        id: ORDER_ID,
        user_id: USER_ID,
        total_paise: 59900,
        currency: 'INR',
        payment_status: 'pending',
      },
    });
    const adminMock = createMockSupabase();
    const rzpOrderId = 'order_Test002';
    const rzpPaymentId = 'pay_Test002';
    const sig = computeRazorpayPaymentSignature(
      rzpOrderId,
      rzpPaymentId,
      KEY_SECRET,
    );

    await expect(
      verifyAndConfirmRazorpayPayment(
        {
          orderId: ORDER_ID,
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId: rzpPaymentId,
          razorpaySignature: sig,
        },
        {
          supabase: supabaseMock.client,
          adminSupabase: adminMock.client,
          keySecret: KEY_SECRET,
          skipRevalidate: true,
          fetchRazorpayPaymentFn: vi.fn().mockResolvedValue({
            id: rzpPaymentId,
            entity: 'payment',
            amount: 100, // tampered partial amount
            currency: 'INR',
            status: 'captured',
            order_id: rzpOrderId,
          }),
        },
      ),
    ).rejects.toThrow(ValidationError);

    await expect(
      verifyAndConfirmRazorpayPayment(
        {
          orderId: ORDER_ID,
          razorpayOrderId: rzpOrderId,
          razorpayPaymentId: rzpPaymentId,
          razorpaySignature: sig,
        },
        {
          supabase: supabaseMock.client,
          adminSupabase: adminMock.client,
          keySecret: KEY_SECRET,
          skipRevalidate: true,
          fetchRazorpayPaymentFn: vi.fn().mockResolvedValue({
            id: rzpPaymentId,
            entity: 'payment',
            amount: 59900,
            currency: 'INR',
            status: 'failed',
            order_id: rzpOrderId,
          }),
        },
      ),
    ).rejects.toThrow(ConflictError);

    expect(adminMock.rpcCalls).toHaveLength(0);
  });

  it('prevents one customer from verifying another customer order', async () => {
    const supabaseMock = createMockSupabase({
      authUser: { id: OTHER_USER_ID },
      orders: {
        id: ORDER_ID,
        user_id: USER_ID,
        total_paise: 59900,
        currency: 'INR',
        payment_status: 'pending',
      },
    });

    await expect(
      verifyAndConfirmRazorpayPayment(
        {
          orderId: ORDER_ID,
          razorpayOrderId: 'order_Test003',
          razorpayPaymentId: 'pay_Test003',
          razorpaySignature: '0'.repeat(64),
        },
        {
          supabase: supabaseMock.client,
          adminSupabase: createMockSupabase().client,
          keySecret: KEY_SECRET,
          skipRevalidate: true,
        },
      ),
    ).rejects.toThrow(ForbiddenError);
  });
});

describe('Multiple payment attempts (retry flow)', () => {
  it('creates a new Razorpay order using DB total_paise and increments attempt number', async () => {
    const futureExpiry = new Date(Date.now() + 10 * 60_000).toISOString();
    const supabaseMock = createMockSupabase({
      authUser: { id: USER_ID },
      orders: {
        id: ORDER_ID,
        user_id: USER_ID,
        order_number: 'TS-20261125-0042',
        status: 'pending_payment',
        payment_method: 'razorpay',
        total_paise: 84500,
        reservation_expires_at: futureExpiry,
      },
    });
    const createOrderSpy = vi.fn().mockResolvedValue({
      order: {
        id: 'order_RetryAttempt2',
        amount: 84500,
        currency: 'INR',
        receipt: 'TS-20261125-0042',
        status: 'created',
      },
      keyId: 'rzp_test_key_public',
    });

    const retry = await createRetryPaymentAttempt(
      { orderId: ORDER_ID },
      {
        supabase: supabaseMock.client,
        createRazorpayOrderFn: createOrderSpy,
      },
    );

    expect(createOrderSpy).toHaveBeenCalledWith(
      expect.objectContaining({ amountPaise: 84500 }),
    );
    expect(retry).toEqual({
      paymentId: PAYMENT_ROW_ID,
      attemptNumber: 2,
      razorpayOrderId: 'order_RetryAttempt2',
      amountPaise: 84500,
      currency: 'INR',
      keyId: 'rzp_test_key_public',
    });
    expect(supabaseMock.rpcCalls[0]).toEqual({
      fn: 'create_payment_retry_attempt',
      args: {
        p_order_id: ORDER_ID,
        p_razorpay_order_id: 'order_RetryAttempt2',
      },
    });
  });

  it('blocks retries once the stock reservation window has expired', async () => {
    const expired = new Date(Date.now() - 60_000).toISOString();
    const supabaseMock = createMockSupabase({
      authUser: { id: USER_ID },
      orders: {
        id: ORDER_ID,
        user_id: USER_ID,
        order_number: 'TS-20261125-0043',
        status: 'pending_payment',
        payment_method: 'razorpay',
        total_paise: 84500,
        reservation_expires_at: expired,
      },
    });

    await expect(
      createRetryPaymentAttempt(
        { orderId: ORDER_ID },
        { supabase: supabaseMock.client },
      ),
    ).rejects.toThrow(ConflictError);
  });
});

describe('POST /api/webhooks/razorpay route handler & idempotency', () => {
  beforeEach(() => {
    process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
  });

  it('returns 401 when X-Razorpay-Signature is invalid or missing', async () => {
    const { POST } = await import('@/app/api/webhooks/razorpay/route');
    hoistedMocks.adminSupabase = createMockSupabase().client;

    const rawBody = JSON.stringify({
      entity: 'event',
      event: 'payment.captured',
      payload: {},
    });

    const req = new NextRequest('http://localhost:3000/api/webhooks/razorpay', {
      method: 'POST',
      body: rawBody,
      headers: {
        'x-razorpay-signature': 'invalid_signature',
        'x-razorpay-event-id': 'evt_bad_sig',
      },
    });

    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it('processes payment.captured webhook and marks event processed', async () => {
    const { POST } = await import('@/app/api/webhooks/razorpay/route');
    const adminMock = createMockSupabase({
      payments: {
        order_id: ORDER_ID,
        order: { id: ORDER_ID, total_paise: 59900, currency: 'INR' },
      },
    });
    hoistedMocks.adminSupabase = adminMock.client;

    const rawBody = JSON.stringify({
      entity: 'event',
      event: 'payment.captured',
      created_at: 1732530000,
      payload: {
        payment: {
          entity: {
            id: 'pay_WhCaptured1',
            entity: 'payment',
            amount: 59900,
            currency: 'INR',
            status: 'captured',
            order_id: 'order_WhOrder1',
            method: 'card',
          },
        },
      },
    });
    const sig = computeRazorpayWebhookSignature(rawBody, WEBHOOK_SECRET);

    const req = new NextRequest('http://localhost:3000/api/webhooks/razorpay', {
      method: 'POST',
      body: rawBody,
      headers: {
        'x-razorpay-signature': sig,
        'x-razorpay-event-id': 'evt_capture_001',
      },
    });

    const res = await POST(req);
    const json = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(200);
    expect(json).toEqual({
      received: true,
      duplicate: false,
      eventType: 'payment.captured',
      handled: true,
    });
    expect(adminMock.rpcCalls[0]?.fn).toBe('confirm_razorpay_payment');
    expect(
      adminMock.updateCalls.some(
        (u) =>
          u.table === 'payment_webhook_events' &&
          u.values.processing_status === 'processed',
      ),
    ).toBe(true);
  });

  it('handles duplicate webhooks idempotently without re-confirming payment', async () => {
    const { POST } = await import('@/app/api/webhooks/razorpay/route');
    const adminMock = createMockSupabase({
      webhookInsertResult: {
        data: null,
        error: { code: '23505', message: 'duplicate key value violates unique constraint' },
      },
    });
    hoistedMocks.adminSupabase = adminMock.client;

    const rawBody = JSON.stringify({
      entity: 'event',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: 'pay_WhCaptured1',
            entity: 'payment',
            amount: 59900,
            currency: 'INR',
            status: 'captured',
            order_id: 'order_WhOrder1',
          },
        },
      },
    });
    const sig = computeRazorpayWebhookSignature(rawBody, WEBHOOK_SECRET);

    const req = new NextRequest('http://localhost:3000/api/webhooks/razorpay', {
      method: 'POST',
      body: rawBody,
      headers: {
        'x-razorpay-signature': sig,
        'x-razorpay-event-id': 'evt_capture_001',
      },
    });

    const res = await POST(req);
    const json = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(200);
    expect(json).toEqual({
      received: true,
      duplicate: true,
      eventType: 'payment.captured',
      handled: false,
    });
    expect(adminMock.rpcCalls).toHaveLength(0);
  });

  it('processes payment.failed and refund.processed webhooks accurately', async () => {
    const failedAdminMock = createMockSupabase();
    const failedBody = JSON.stringify({
      entity: 'event',
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: 'pay_Failed01',
            entity: 'payment',
            amount: 59900,
            currency: 'INR',
            status: 'failed',
            order_id: 'order_Failed01',
            error_code: 'BAD_REQUEST_ERROR',
            error_description: 'UPI collect timed out',
          },
        },
      },
    });

    const failedResult = await processRazorpayWebhook(
      {
        rawBody: failedBody,
        signatureHeader: computeRazorpayWebhookSignature(
          failedBody,
          WEBHOOK_SECRET,
        ),
        eventIdHeader: 'evt_failed_001',
      },
      {
        adminSupabase: failedAdminMock.client,
        webhookSecret: WEBHOOK_SECRET,
        skipRevalidate: true,
      },
    );

    expect(failedResult).toEqual({
      duplicate: false,
      eventType: 'payment.failed',
      handled: true,
    });
    expect(failedAdminMock.rpcCalls[0]?.fn).toBe('mark_razorpay_payment_failed');

    const refundAdminMock = createMockSupabase({
      updatedRefundOrderId: ORDER_ID,
      orders: { id: ORDER_ID, status: 'confirmed', total_paise: 59900 },
      refundsList: [{ amount_paise: 59900, status: 'processed' }],
    });
    const refundBody = JSON.stringify({
      entity: 'event',
      event: 'refund.processed',
      payload: {
        refund: {
          entity: {
            id: 'rfnd_Processed01',
            entity: 'refund',
            amount: 59900,
            currency: 'INR',
            payment_id: 'pay_WhCaptured1',
            status: 'processed',
          },
        },
      },
    });

    const refundResult = await processRazorpayWebhook(
      {
        rawBody: refundBody,
        signatureHeader: computeRazorpayWebhookSignature(
          refundBody,
          WEBHOOK_SECRET,
        ),
        eventIdHeader: 'evt_refund_001',
      },
      {
        adminSupabase: refundAdminMock.client,
        webhookSecret: WEBHOOK_SECRET,
        skipRevalidate: true,
      },
    );

    expect(refundResult).toEqual({
      duplicate: false,
      eventType: 'refund.processed',
      handled: true,
    });
    expect(
      refundAdminMock.updateCalls.some(
        (u) =>
          u.table === 'orders' &&
          u.values.payment_status === 'refunded' &&
          u.values.status === 'refunded',
      ),
    ).toBe(true);
  });
});

describe('Admin refunds & authorization', () => {
  it('blocks non-admin callers and prevents over-refunding beyond captured total', async () => {
    const customerSupabase = createMockSupabase({
      authUser: { id: USER_ID },
      profileRole: 'customer',
    });

    await expect(
      initiateAdminRefund(
        { orderId: ORDER_ID, amountPaise: 10000, reason: 'Customer request' },
        {
          supabase: customerSupabase.client,
          adminSupabase: createMockSupabase().client,
          skipRevalidate: true,
        },
      ),
    ).rejects.toThrow(ForbiddenError);

    const adminSupabase = createMockSupabase({
      authUser: { id: ADMIN_ID },
      profileRole: 'admin',
    });
    const adminDbMock = createMockSupabase({
      orders: {
        id: ORDER_ID,
        status: 'confirmed',
        total_paise: 50000,
        payment_method: 'razorpay',
        payment_status: 'paid',
      },
      payments: {
        id: PAYMENT_ROW_ID,
        amount_paise: 50000,
        razorpay_payment_id: 'pay_Captured500',
      },
      refundsList: [{ amount_paise: 30000, status: 'processed' }],
    });

    await expect(
      initiateAdminRefund(
        { orderId: ORDER_ID, amountPaise: 25000, reason: 'Partial refund' },
        {
          supabase: adminSupabase.client,
          adminSupabase: adminDbMock.client,
          skipRevalidate: true,
        },
      ),
    ).rejects.toThrow(ValidationError);

    const okRefund = await initiateAdminRefund(
      {
        orderId: ORDER_ID,
        amountPaise: 20000,
        reason: 'Final partial refund',
        restockItems: false,
      },
      {
        supabase: adminSupabase.client,
        adminSupabase: adminDbMock.client,
        skipRevalidate: true,
        createRazorpayRefundFn: vi.fn().mockResolvedValue({
          id: 'rfnd_Live200',
          entity: 'refund',
          amount: 20000,
          currency: 'INR',
          payment_id: 'pay_Captured500',
          status: 'processed',
        }),
      },
    );

    expect(okRefund).toEqual({
      refundId: REFUND_ROW_ID,
      razorpayRefundId: 'rfnd_Live200',
      amountPaise: 20000,
      status: 'processed',
    });
    expect(
      adminDbMock.insertCalls.some(
        (c) => c.table === 'audit_logs' && c.values.action === 'refund.initiate',
      ),
    ).toBe(true);
  });
});
