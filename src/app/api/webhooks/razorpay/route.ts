import { NextRequest, NextResponse } from 'next/server';
import { UnauthorizedError, ValidationError } from '@/lib/errors';
import { processRazorpayWebhook } from '@/modules/payments/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Razorpay Webhook Endpoint (`POST /api/webhooks/razorpay`).
 *
 * Security & Idempotency:
 * - Reads the exact raw request body text before any JSON parsing so HMAC-SHA256
 *   verification matches Razorpay's byte-for-byte signature.
 * - Rejects missing or invalid `X-Razorpay-Signature` with HTTP 401.
 * - Persists `X-Razorpay-Event-Id` in `payment_webhook_events` so duplicate webhook
 *   deliveries return HTTP 200 without double-confirming payments or inventory.
 */
export async function POST(request: NextRequest) {
  let rawBody = '';
  try {
    rawBody = await request.text();
  } catch {
    return NextResponse.json(
      { error: 'Unable to read request body' },
      { status: 400 },
    );
  }

  const signatureHeader = request.headers.get('x-razorpay-signature');
  const eventIdHeader = request.headers.get('x-razorpay-event-id');

  try {
    const result = await processRazorpayWebhook({
      rawBody,
      signatureHeader,
      eventIdHeader,
    });

    return NextResponse.json(
      {
        received: true,
        duplicate: result.duplicate,
        eventType: result.eventType,
        handled: result.handled,
      },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return NextResponse.json({ error: err.message }, { status: 401 });
    }
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }

    const message = err instanceof Error ? err.message : 'Webhook processing failed';
    console.error('[Razorpay Webhook Error]', message);
    return NextResponse.json(
      { error: 'Webhook processing failed' },
      { status: 500 },
    );
  }
}
