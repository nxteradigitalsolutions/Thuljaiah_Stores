import 'server-only';

import { AppError } from '@/lib/errors';
import { createRazorpayOrder } from '@/modules/checkout/razorpay-client';
import type {
  RazorpayPaymentEntity,
  RazorpayRefundEntity,
} from '@/modules/payments/types';

export { createRazorpayOrder };

function getRazorpayBasicAuthHeader(): string {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new AppError(
      'PAYMENT_GATEWAY_NOT_CONFIGURED',
      'Razorpay API credentials are not configured on the server.',
      503,
    );
  }

  return `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64')}`;
}

export async function fetchRazorpayPayment(
  paymentId: string,
): Promise<RazorpayPaymentEntity> {
  const authHeader = getRazorpayBasicAuthHeader();
  const response = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`,
    {
      method: 'GET',
      headers: { Authorization: authHeader },
      cache: 'no-store',
    },
  );

  if (!response.ok) {
    throw new AppError(
      'PAYMENT_GATEWAY_ERROR',
      `Failed to verify payment with Razorpay (${response.status}).`,
      502,
    );
  }

  return (await response.json()) as RazorpayPaymentEntity;
}

export async function createRazorpayRefund(params: {
  razorpayPaymentId: string;
  amountPaise: number;
  reason: string;
}): Promise<RazorpayRefundEntity> {
  const authHeader = getRazorpayBasicAuthHeader();
  const response = await fetch(
    `https://api.razorpay.com/v1/payments/${encodeURIComponent(params.razorpayPaymentId)}/refund`,
    {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: params.amountPaise,
        notes: { reason: params.reason },
      }),
      cache: 'no-store',
    },
  );

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new AppError(
      'PAYMENT_GATEWAY_ERROR',
      `Razorpay refund failed (${response.status}): ${errText.slice(0, 160)}`,
      502,
    );
  }

  return (await response.json()) as RazorpayRefundEntity;
}
