import type { SupabaseClient } from '@supabase/supabase-js';
import { revalidatePath } from 'next/cache';
import { CACHE_TAGS, revalidateCatalogTags } from '@/lib/cache';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '@/lib/errors';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { requireAdmin, requireAuth } from '@/modules/auth/service';
import {
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '@/modules/payments/crypto';
import {
  createRazorpayOrder,
  createRazorpayRefund,
  fetchRazorpayPayment,
} from '@/modules/payments/gateway';
import {
  initiateRefundSchema,
  recordPaymentFailureSchema,
  retryPaymentSchema,
  verifyRazorpayPaymentSchema,
} from '@/modules/payments/schema';
import type {
  RazorpayWebhookPayload,
  RefundResult,
  RetryPaymentResult,
  VerifyPaymentResult,
} from '@/modules/payments/types';

export interface PaymentServiceDeps {
  supabase?: SupabaseClient;
  adminSupabase?: SupabaseClient;
  fetchRazorpayPaymentFn?: typeof fetchRazorpayPayment;
  createRazorpayOrderFn?: typeof createRazorpayOrder;
  createRazorpayRefundFn?: typeof createRazorpayRefund;
  keySecret?: string;
  webhookSecret?: string;
  skipRevalidate?: boolean;
}

export async function verifyAndConfirmRazorpayPayment(
  rawInput: unknown,
  deps: PaymentServiceDeps = {},
): Promise<VerifyPaymentResult> {
  const parsed = verifyRazorpayPaymentSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid payment verification payload.',
    );
  }

  const supabase = deps.supabase ?? (await createClient());
  const adminSupabase = deps.adminSupabase ?? createAdminClient();
  const authUser = await requireAuth(supabase);

  const { data: order, error: orderError } = await supabase
    .from('orders')
    .select('id, user_id, total_paise, currency, payment_status')
    .eq('id', parsed.data.orderId)
    .maybeSingle();

  if (orderError || !order) {
    throw new NotFoundError('Order not found.');
  }

  if (order.user_id !== authUser.id) {
    throw new ForbiddenError('You are not authorized to verify this order.');
  }

  if (order.payment_status === 'paid') {
    return {
      orderId: order.id,
      status: 'confirmed',
      alreadyPaid: true,
      needsRefund: false,
    };
  }

  const keySecret = deps.keySecret ?? process.env.RAZORPAY_KEY_SECRET;
  if (!keySecret) {
    throw new ValidationError('Razorpay verification secret is not configured.');
  }

  const sigValid = verifyRazorpayPaymentSignature({
    razorpayOrderId: parsed.data.razorpayOrderId,
    razorpayPaymentId: parsed.data.razorpayPaymentId,
    razorpaySignature: parsed.data.razorpaySignature,
    keySecret,
  });

  if (!sigValid) {
    throw new UnauthorizedError('Invalid Razorpay payment signature.');
  }

  // Never trust client parameters alone: verify captured amount & status with Razorpay API
  const fetchPayment = deps.fetchRazorpayPaymentFn ?? fetchRazorpayPayment;
  const gatewayPayment = await fetchPayment(parsed.data.razorpayPaymentId);

  if (gatewayPayment.order_id !== parsed.data.razorpayOrderId) {
    throw new ValidationError('Payment does not match Razorpay order ID.');
  }
  if (gatewayPayment.amount !== Number(order.total_paise)) {
    throw new ValidationError('Captured payment amount does not match order total.');
  }
  if (gatewayPayment.currency !== order.currency) {
    throw new ValidationError('Captured payment currency mismatch.');
  }
  if (gatewayPayment.status !== 'captured') {
    throw new ConflictError(
      `Payment is currently in "${gatewayPayment.status}" state and not yet captured.`,
    );
  }

  const { data: rpcResult, error: rpcError } = await adminSupabase.rpc(
    'confirm_razorpay_payment',
    {
      p_order_id: order.id,
      p_razorpay_order_id: parsed.data.razorpayOrderId,
      p_razorpay_payment_id: parsed.data.razorpayPaymentId,
      p_razorpay_signature: parsed.data.razorpaySignature,
      p_method_detail: gatewayPayment.method ?? null,
      p_raw_metadata: gatewayPayment,
    },
  );

  if (rpcError || !rpcResult) {
    throw new ValidationError(
      rpcError?.message ?? 'Failed to confirm Razorpay payment.',
    );
  }

  const confirmed = rpcResult as {
    already_paid: boolean;
    needs_refund?: boolean;
    order_id: string;
    status: string;
  };

  if (!deps.skipRevalidate) {
    revalidateCatalogTags(
      [CACHE_TAGS.products],
      ['/cart', '/account/orders', `/account/orders/${order.id}`],
    );
  }

  return {
    orderId: confirmed.order_id,
    status: confirmed.status,
    alreadyPaid: Boolean(confirmed.already_paid),
    needsRefund: Boolean(confirmed.needs_refund),
  };
}

export async function createRetryPaymentAttempt(
  rawInput: unknown,
  deps: PaymentServiceDeps = {},
): Promise<RetryPaymentResult> {
  const parsed = retryPaymentSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError('Invalid order ID.');
  }

  const supabase = deps.supabase ?? (await createClient());
  const authUser = await requireAuth(supabase);

  const { data: order, error: orderError } = await supabase
    .from('orders')
    .select(
      'id, user_id, order_number, status, payment_method, total_paise, reservation_expires_at',
    )
    .eq('id', parsed.data.orderId)
    .maybeSingle();

  if (orderError || !order) {
    throw new NotFoundError('Order not found.');
  }

  if (order.user_id !== authUser.id) {
    throw new ForbiddenError('You cannot retry payment for another user order.');
  }

  if (order.status !== 'pending_payment' || order.payment_method !== 'razorpay') {
    throw new ConflictError('Order is no longer awaiting online payment.');
  }

  if (
    order.reservation_expires_at &&
    new Date(order.reservation_expires_at).getTime() <= Date.now()
  ) {
    throw new ConflictError(
      'Order reservation window expired. Please place a fresh order.',
    );
  }

  const orderCreator = deps.createRazorpayOrderFn ?? createRazorpayOrder;
  const { order: rzpOrder, keyId } = await orderCreator({
    amountPaise: Number(order.total_paise),
    receipt: order.order_number,
    notes: {
      order_id: order.id,
      order_number: order.order_number,
      retry: 'true',
    },
  });

  const { data: rpcData, error: rpcError } = await supabase.rpc(
    'create_payment_retry_attempt',
    {
      p_order_id: order.id,
      p_razorpay_order_id: rzpOrder.id,
    },
  );

  if (rpcError || !rpcData) {
    throw new ValidationError(
      rpcError?.message ?? 'Unable to record retry payment attempt.',
    );
  }

  const created = rpcData as {
    payment_id: string;
    attempt_number: number;
    razorpay_order_id: string;
  };

  return {
    paymentId: created.payment_id,
    attemptNumber: created.attempt_number,
    razorpayOrderId: created.razorpay_order_id,
    amountPaise: Number(order.total_paise),
    currency: 'INR',
    keyId,
  };
}

export async function recordCustomerPaymentFailure(
  rawInput: unknown,
  deps: PaymentServiceDeps = {},
): Promise<void> {
  const parsed = recordPaymentFailureSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError('Invalid payment failure payload.');
  }

  const supabase = deps.supabase ?? (await createClient());
  const adminSupabase = deps.adminSupabase ?? createAdminClient();
  const authUser = await requireAuth(supabase);

  const { data: order } = await supabase
    .from('orders')
    .select('id, user_id')
    .eq('id', parsed.data.orderId)
    .maybeSingle();

  if (!order || order.user_id !== authUser.id) {
    throw new ForbiddenError('Cannot update payment attempt for this order.');
  }

  await adminSupabase.rpc('mark_razorpay_payment_failed', {
    p_razorpay_order_id: parsed.data.razorpayOrderId,
    p_razorpay_payment_id: parsed.data.razorpayPaymentId ?? null,
    p_failure_code: parsed.data.failureCode ?? null,
    p_failure_reason: parsed.data.failureReason ?? 'Customer payment failed',
    p_raw_metadata: {},
  });
}

export async function processRazorpayWebhook(
  params: {
    rawBody: string;
    signatureHeader: string | null;
    eventIdHeader?: string | null;
  },
  deps: PaymentServiceDeps = {},
): Promise<{ duplicate: boolean; eventType: string; handled: boolean }> {
  const webhookSecret =
    deps.webhookSecret ?? process.env.RAZORPAY_WEBHOOK_SECRET ?? '';

  if (
    !verifyRazorpayWebhookSignature(
      params.rawBody,
      params.signatureHeader,
      webhookSecret,
    )
  ) {
    throw new UnauthorizedError('Invalid Razorpay webhook signature.');
  }

  let payload: RazorpayWebhookPayload;
  try {
    payload = JSON.parse(params.rawBody) as RazorpayWebhookPayload;
  } catch {
    throw new ValidationError('Malformed Razorpay webhook JSON.');
  }

  if (!payload?.event || !payload?.payload) {
    throw new ValidationError('Invalid Razorpay webhook structure.');
  }

  const adminSupabase = deps.adminSupabase ?? createAdminClient();
  const entityId =
    payload.payload.payment?.entity?.id ??
    payload.payload.refund?.entity?.id ??
    'unknown';
  const eventId =
    params.eventIdHeader?.trim() ||
    `${payload.event}:${entityId}:${payload.created_at ?? 0}`;

  // Insert webhook event idempotently
  const { data: insertedEvent, error: insertErr } = await adminSupabase
    .from('payment_webhook_events')
    .insert({
      provider: 'razorpay',
      event_id: eventId,
      event_type: payload.event,
      payload,
      processing_status: 'received',
    })
    .select('id')
    .maybeSingle();

  if (insertErr) {
    if (insertErr.code === '23505') {
      return { duplicate: true, eventType: payload.event, handled: false };
    }
    throw new ValidationError(insertErr.message);
  }

  if (!insertedEvent) {
    return { duplicate: true, eventType: payload.event, handled: false };
  }

  let handled = false;
  try {
    if (payload.event === 'payment.captured') {
      const entity = payload.payload.payment?.entity;
      if (entity?.order_id) {
        const { data: paymentRow } = await adminSupabase
          .from('payments')
          .select('order_id, order:orders(id, total_paise, currency)')
          .eq('razorpay_order_id', entity.order_id)
          .maybeSingle();

        const orderObj = Array.isArray(paymentRow?.order)
          ? paymentRow?.order[0]
          : paymentRow?.order;

        if (paymentRow && orderObj) {
          if (
            entity.amount !== Number(orderObj.total_paise) ||
            entity.currency !== orderObj.currency
          ) {
            throw new ValidationError(
              'Webhook captured amount/currency does not match order total.',
            );
          }

          const { error: confirmErr } = await adminSupabase.rpc(
            'confirm_razorpay_payment',
            {
              p_order_id: paymentRow.order_id,
              p_razorpay_order_id: entity.order_id,
              p_razorpay_payment_id: entity.id,
              p_razorpay_signature: null,
              p_method_detail: entity.method ?? null,
              p_raw_metadata: entity,
            },
          );
          if (confirmErr) {
            throw new ValidationError(confirmErr.message);
          }
          handled = true;
          if (!deps.skipRevalidate) {
            revalidateCatalogTags(
              [CACHE_TAGS.products],
              ['/account/orders', `/account/orders/${paymentRow.order_id}`],
            );
          }
        }
      }
    } else if (payload.event === 'payment.failed') {
      const entity = payload.payload.payment?.entity;
      if (entity?.order_id) {
        await adminSupabase.rpc('mark_razorpay_payment_failed', {
          p_razorpay_order_id: entity.order_id,
          p_razorpay_payment_id: entity.id,
          p_failure_code: entity.error_code ?? null,
          p_failure_reason: entity.error_description ?? 'Payment failed',
          p_raw_metadata: entity,
        });
        handled = true;
      }
    } else if (
      payload.event === 'refund.processed' ||
      payload.event === 'refund.failed'
    ) {
      const refundEntity = payload.payload.refund?.entity;
      if (refundEntity?.id) {
        const nextStatus =
          payload.event === 'refund.processed' ? 'processed' : 'failed';
        const { data: updatedRefund } = await adminSupabase
          .from('refunds')
          .update({
            status: nextStatus,
            processed_at:
              nextStatus === 'processed' ? new Date().toISOString() : null,
          })
          .eq('razorpay_refund_id', refundEntity.id)
          .select('order_id')
          .maybeSingle();

        if (updatedRefund?.order_id && nextStatus === 'processed') {
          await syncOrderRefundStatus(adminSupabase, updatedRefund.order_id);
        }
        handled = true;
      }
    }

    await adminSupabase
      .from('payment_webhook_events')
      .update({
        processing_status: handled ? 'processed' : 'ignored',
        processed_at: new Date().toISOString(),
      })
      .eq('id', insertedEvent.id);

    return { duplicate: false, eventType: payload.event, handled };
  } catch (err) {
    await adminSupabase
      .from('payment_webhook_events')
      .update({
        processing_status: 'failed',
        error_message: err instanceof Error ? err.message : 'Processing failed',
      })
      .eq('id', insertedEvent.id);
    throw err;
  }
}

async function syncOrderRefundStatus(
  adminSupabase: SupabaseClient,
  orderId: string,
) {
  const [{ data: order }, { data: refunds }] = await Promise.all([
    adminSupabase
      .from('orders')
      .select('id, status, total_paise')
      .eq('id', orderId)
      .single(),
    adminSupabase
      .from('refunds')
      .select('amount_paise, status')
      .eq('order_id', orderId)
      .in('status', ['pending', 'processed']),
  ]);

  if (!order) return;

  const totalRefunded = (refunds ?? []).reduce(
    (sum, r) => sum + Number(r.amount_paise),
    0,
  );
  const isFull = totalRefunded >= Number(order.total_paise);

  await adminSupabase
    .from('orders')
    .update({
      payment_status: isFull ? 'refunded' : 'partially_refunded',
      ...(isFull ? { status: 'refunded' } : {}),
    })
    .eq('id', orderId);
}

export async function initiateAdminRefund(
  rawInput: unknown,
  deps: PaymentServiceDeps = {},
): Promise<RefundResult> {
  const parsed = initiateRefundSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? 'Invalid refund request.',
    );
  }

  const supabase = deps.supabase ?? (await createClient());
  const adminSupabase = deps.adminSupabase ?? createAdminClient();
  const adminUser = await requireAdmin(supabase);

  const { data: order } = await adminSupabase
    .from('orders')
    .select('id, status, total_paise, payment_method, payment_status')
    .eq('id', parsed.data.orderId)
    .maybeSingle();

  if (!order) {
    throw new NotFoundError('Order not found.');
  }

  if (order.payment_method !== 'razorpay') {
    throw new ConflictError('Gateway refunds only apply to Razorpay orders.');
  }

  const { data: capturedPayment } = await adminSupabase
    .from('payments')
    .select('id, amount_paise, razorpay_payment_id')
    .eq('order_id', order.id)
    .eq('status', 'captured')
    .maybeSingle();

  if (!capturedPayment?.razorpay_payment_id) {
    throw new ConflictError('No captured Razorpay payment found for this order.');
  }

  const { data: existingRefunds } = await adminSupabase
    .from('refunds')
    .select('amount_paise, status')
    .eq('order_id', order.id)
    .in('status', ['pending', 'processed']);

  const alreadyRefunded = (existingRefunds ?? []).reduce(
    (sum, r) => sum + Number(r.amount_paise),
    0,
  );
  const refundableRemaining =
    Number(capturedPayment.amount_paise) - alreadyRefunded;

  if (parsed.data.amountPaise > refundableRemaining) {
    throw new ValidationError(
      `Refund amount exceeds refundable balance (${refundableRemaining} paise).`,
    );
  }

  const refundCreator = deps.createRazorpayRefundFn ?? createRazorpayRefund;
  const rzpRefund = await refundCreator({
    razorpayPaymentId: capturedPayment.razorpay_payment_id,
    amountPaise: parsed.data.amountPaise,
    reason: parsed.data.reason,
  });

  const mappedStatus =
    rzpRefund.status === 'processed'
      ? 'processed'
      : rzpRefund.status === 'failed'
        ? 'failed'
        : 'pending';

  const { data: refundRow, error: insertError } = await adminSupabase
    .from('refunds')
    .insert({
      order_id: order.id,
      payment_id: capturedPayment.id,
      amount_paise: parsed.data.amountPaise,
      status: mappedStatus,
      razorpay_refund_id: rzpRefund.id,
      reason: parsed.data.reason,
      restock_items: parsed.data.restockItems,
      initiated_by: adminUser.id,
      processed_at:
        mappedStatus === 'processed' ? new Date().toISOString() : null,
    })
    .select('id, razorpay_refund_id, amount_paise, status')
    .single();

  if (insertError || !refundRow) {
    throw new ValidationError(
      insertError?.message ?? 'Failed to record refund.',
    );
  }

  await syncOrderRefundStatus(adminSupabase, order.id);

  await adminSupabase.from('audit_logs').insert({
    actor_id: adminUser.id,
    actor_role: 'admin',
    action: 'refund.initiate',
    entity_type: 'refunds',
    entity_id: refundRow.id,
    new_values: {
      order_id: order.id,
      amount_paise: parsed.data.amountPaise,
      razorpay_refund_id: rzpRefund.id,
      status: mappedStatus,
    },
  });

  if (!deps.skipRevalidate) {
    revalidatePath(`/account/orders/${order.id}`);
    revalidatePath('/account/orders');
  }

  return {
    refundId: refundRow.id,
    razorpayRefundId: refundRow.razorpay_refund_id,
    amountPaise: Number(refundRow.amount_paise),
    status: refundRow.status,
  };
}
