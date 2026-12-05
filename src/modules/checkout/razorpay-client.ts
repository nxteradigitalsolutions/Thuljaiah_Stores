import 'server-only';

import { AppError } from '@/lib/errors';

export interface RazorpayOrderCreateParams {
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}

export interface RazorpayOrderResponse {
  id: string;
  amount: number;
  currency: 'INR';
  receipt: string;
  status: string;
}

/**
 * Real Razorpay Orders API integration.
 * Never returns fake order IDs or simulates gateway success when unconfigured.
 */
export async function createRazorpayOrder(
  params: RazorpayOrderCreateParams,
): Promise<{ order: RazorpayOrderResponse; keyId: string }> {
  const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!keyId || !keySecret) {
    throw new AppError(
      'PAYMENT_GATEWAY_NOT_CONFIGURED',
      'Online payments require Razorpay API credentials (NEXT_PUBLIC_RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET).',
      503,
    );
  }

  const credentials = Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString(
    'base64',
  );

  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      amount: params.amountPaise,
      currency: 'INR',
      receipt: params.receipt,
      notes: params.notes ?? {},
    }),
    cache: 'no-store',
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => '');
    throw new AppError(
      'PAYMENT_GATEWAY_ERROR',
      `Unable to initialize Razorpay order (${response.status}): ${errorText.slice(0, 160)}`,
      502,
    );
  }

  const data = (await response.json()) as RazorpayOrderResponse;
  return { order: data, keyId };
}
